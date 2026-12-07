package com.dolvocab.app.service;

import com.dolvocab.app.security.RequestRateLimiter;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;

/**
 * Service upload & xóa ảnh qua Cloudinary CDN REST API (signed upload, không cần SDK ngoài).
 * Ảnh đại diện tự động crop khuôn mặt 400x400, nén WebP/AVIF (f_auto, q_auto) và ghi đè theo public_id user_{id}.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class CloudinaryService {

    private static final long MAX_AVATAR_BYTES = 10L * 1024L * 1024L; // 10MB (giới hạn Cloudinary Free)
    private static final Set<String> ALLOWED_CONTENT_TYPES = Set.of(
            "image/jpeg",
            "image/jpg",
            "image/png",
            "image/webp",
            "image/gif"
    );

    private final ObjectMapper objectMapper;
    private final RequestRateLimiter rateLimiter;

    // [INPUT] Giới hạn số lần tải ảnh để không bị gọi liên tục làm cạn quota Cloudinary (zdocument/input.md mục 2.4)
    private static final int PASSAGE_IMAGE_MAX_PER_HOUR = 30;
    private static final int AVATAR_MAX_PER_DAY = 10;
    private static final Duration HOUR = Duration.ofHours(1);
    private static final Duration DAY = Duration.ofDays(1);

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();

    @Value("${app.cloudinary.cloud-name:}")
    private String cloudName;

    @Value("${app.cloudinary.api-key:}")
    private String apiKey;

    @Value("${app.cloudinary.api-secret:}")
    private String apiSecret;

    @Value("${app.cloudinary.folder:lexicon-vocab}")
    private String baseFolder;

    public boolean isConfigured() {
        return !isBlank(cloudName) && !isBlank(apiKey) && !isBlank(apiSecret);
    }

    /**
     * Upload ảnh bài đọc (TOEIC vé/hóa đơn/ảnh chụp màn hình) lên Cloudinary CDN và trả về secure_url (HTTPS).
     * Ảnh đã được trình duyệt nén sang WebP (max 1600px) trước khi gửi -> không truyền transformation để tiết kiệm 0 credit biến đổi.
     */
    public String uploadPassageImage(String userId, MultipartFile file) {
        ensureConfigured();
        String limitKey = "upload:passage-image:" + userId;
        rateLimiter.check(limitKey, PASSAGE_IMAGE_MAX_PER_HOUR, HOUR, "Bạn đã tải quá nhiều ảnh bài đọc.");
        validateImageFile(file);
        rateLimiter.record(limitKey, HOUR);

        String sanitizedUserId = sanitizeId(userId);
        String folder = normalizeFolder(baseFolder) + "/passages";
        String shortUid = UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        String timestamp = String.valueOf(Instant.now().getEpochSecond());
        String publicId = "p_" + sanitizedUserId + "_" + timestamp + "_" + shortUid;

        Map<String, String> signedParams = new TreeMap<>();
        signedParams.put("folder", folder);
        signedParams.put("public_id", publicId);
        signedParams.put("timestamp", timestamp);

        return executeSignedUpload("passage-image:" + userId, signedParams, file);
    }

    /**
     * Upload ảnh đại diện lên Cloudinary CDN và trả về secure_url (HTTPS).
     */
    public String uploadAvatar(String userId, MultipartFile file) {
        ensureConfigured();
        String limitKey = "upload:avatar:" + userId;
        rateLimiter.check(limitKey, AVATAR_MAX_PER_DAY, DAY, "Bạn đã đổi ảnh đại diện quá nhiều lần trong hôm nay.");
        validateImageFile(file);
        rateLimiter.record(limitKey, DAY);

        String sanitizedUserId = sanitizeId(userId);
        String folder = normalizeFolder(baseFolder) + "/avatars";
        String publicId = "user_" + sanitizedUserId;
        String timestamp = String.valueOf(Instant.now().getEpochSecond());
        // Ảnh đã được người dùng căn chỉnh vùng cắt 1:1 trên trình duyệt -> giữ nguyên đúng bố cục đã chọn, chỉ chuẩn hóa 400x400 & tối ưu WebP/AVIF
        String transformation = "c_fill,w_400,h_400,q_auto,f_auto";

        Map<String, String> signedParams = new TreeMap<>();
        signedParams.put("folder", folder);
        signedParams.put("invalidate", "true");
        signedParams.put("overwrite", "true");
        signedParams.put("public_id", publicId);
        signedParams.put("timestamp", timestamp);
        signedParams.put("transformation", transformation);

        return executeSignedUpload("avatar:" + userId, signedParams, file);
    }

    private String executeSignedUpload(String logLabel, Map<String, String> signedParams, MultipartFile file) {
        String signature = signParams(signedParams);

        try {
            String boundary = "----LexiconVocabBoundary" + UUID.randomUUID().toString().replace("-", "");
            byte[] body = buildMultipartBody(
                    boundary,
                    signedParams,
                    apiKey,
                    signature,
                    file
            );

            String uploadUrl = "https://api.cloudinary.com/v1_1/"
                    + URLEncoder.encode(cloudName.trim(), StandardCharsets.UTF_8)
                    + "/image/upload";

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(uploadUrl))
                    .timeout(Duration.ofSeconds(25))
                    .header("Content-Type", "multipart/form-data; boundary=" + boundary)
                    .POST(HttpRequest.BodyPublishers.ofByteArray(body))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            String rawBody = response.body() != null ? response.body() : "";
            JsonNode root = null;
            try {
                if (!rawBody.isBlank()) {
                    root = objectMapper.readTree(rawBody);
                }
            } catch (Exception parseEx) {
                log.warn("Cloudinary trả về nội dung không phải JSON (status={}): {}", response.statusCode(), rawBody);
            }

            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                String apiError = (root != null)
                        ? root.path("error").path("message").asText("")
                        : "";
                if (apiError.isBlank()) {
                    apiError = "HTTP " + response.statusCode() + " (kiểm tra lại CLOUDINARY_CLOUD_NAME / API_KEY / API_SECRET)";
                }
                log.warn("Cloudinary upload failed (status={}): {}", response.statusCode(), apiError);
                throw new IllegalStateException("Lỗi tải ảnh lên Cloudinary CDN: " + apiError);
            }

            String secureUrl = root != null ? root.path("secure_url").asText("") : "";
            if (secureUrl.isBlank()) {
                throw new IllegalStateException("Cloudinary không trả về đường dẫn ảnh hợp lệ.");
            }
            return secureUrl;
        } catch (IllegalArgumentException | IllegalStateException e) {
            throw e;
        } catch (Exception e) {
            Throwable rootCause = e;
            while (rootCause.getCause() != null && rootCause.getCause() != rootCause) {
                rootCause = rootCause.getCause();
            }
            log.error("Lỗi kết nối Cloudinary khi upload ({}): {} - {}",
                    logLabel, rootCause.getClass().getSimpleName(), rootCause.getMessage(), e);
            throw new IllegalStateException(
                    "Không thể kết nối Cloudinary CDN (" + rootCause.getClass().getSimpleName() + ": "
                            + (rootCause.getMessage() != null ? rootCause.getMessage() : "unknown") + ")"
            );
        }
    }

    /**
     * Xóa ảnh đại diện trên Cloudinary CDN (best-effort, không chặn thao tác xóa trong DB nếu ảnh không tồn tại).
     */
    public void deleteAvatar(String userId) {
        if (!isConfigured() || isBlank(userId)) {
            return;
        }
        String sanitizedUserId = sanitizeId(userId);
        String fullPublicId = normalizeFolder(baseFolder) + "/avatars/user_" + sanitizedUserId;
        String timestamp = String.valueOf(Instant.now().getEpochSecond());

        Map<String, String> signedParams = new TreeMap<>();
        signedParams.put("invalidate", "true");
        signedParams.put("public_id", fullPublicId);
        signedParams.put("timestamp", timestamp);

        String signature = signParams(signedParams);

        try {
            String form = "public_id=" + urlEncode(fullPublicId)
                    + "&invalidate=true"
                    + "&timestamp=" + urlEncode(timestamp)
                    + "&api_key=" + urlEncode(apiKey.trim())
                    + "&signature=" + urlEncode(signature);

            String destroyUrl = "https://api.cloudinary.com/v1_1/"
                    + URLEncoder.encode(cloudName.trim(), StandardCharsets.UTF_8)
                    + "/image/destroy";

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(destroyUrl))
                    .timeout(Duration.ofSeconds(15))
                    .header("Content-Type", "application/x-www-form-urlencoded")
                    .POST(HttpRequest.BodyPublishers.ofString(form, StandardCharsets.UTF_8))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.warn("Cloudinary destroy avatar trả về status {}: {}", response.statusCode(), response.body());
            }
        } catch (Exception e) {
            log.warn("Không thể xóa ảnh cũ trên Cloudinary cho user {}: {}", userId, e.getMessage());
        }
    }

    private void ensureConfigured() {
        if (!isConfigured()) {
            throw new IllegalStateException(
                    "Máy chủ chưa cấu hình Cloudinary CDN (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET)."
            );
        }
    }

    private void validateImageFile(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Vui lòng chọn tệp ảnh hợp lệ.");
        }
        if (file.getSize() > MAX_AVATAR_BYTES) {
            throw new IllegalArgumentException("Dung lượng ảnh tối đa là 10MB.");
        }
        String contentType = file.getContentType() != null ? file.getContentType().toLowerCase() : "";
        if (!ALLOWED_CONTENT_TYPES.contains(contentType)) {
            throw new IllegalArgumentException("Chỉ hỗ trợ định dạng ảnh JPG, PNG, WebP hoặc GIF.");
        }
        // [INPUT] Content-Type do client khai nên kiểm tra thêm chữ ký đầu tệp (zdocument/input.md mục 3.1)
        byte[] head = new byte[12];
        int read;
        try (var in = file.getInputStream()) {
            read = in.readNBytes(head, 0, head.length);
        } catch (IOException e) {
            throw new IllegalArgumentException("Không đọc được tệp ảnh.");
        }
        if (!isImageSignature(head, read)) {
            throw new IllegalArgumentException("Tệp không phải ảnh JPG, PNG, WebP hoặc GIF hợp lệ.");
        }
    }

    /** Nhận diện ảnh theo vài byte đầu: JPEG FF D8 FF, PNG 89 50 4E 47, GIF "GIF8", WebP "RIFF....WEBP" */
    static boolean isImageSignature(byte[] h, int n) {
        if (n >= 3 && (h[0] & 0xFF) == 0xFF && (h[1] & 0xFF) == 0xD8 && (h[2] & 0xFF) == 0xFF) return true;
        if (n >= 4 && (h[0] & 0xFF) == 0x89 && h[1] == 'P' && h[2] == 'N' && h[3] == 'G') return true;
        if (n >= 4 && h[0] == 'G' && h[1] == 'I' && h[2] == 'F' && h[3] == '8') return true;
        return n >= 12 && h[0] == 'R' && h[1] == 'I' && h[2] == 'F' && h[3] == 'F'
                && h[8] == 'W' && h[9] == 'E' && h[10] == 'B' && h[11] == 'P';
    }

    private String signParams(Map<String, String> sortedParams) {
        StringBuilder toSign = new StringBuilder();
        for (Map.Entry<String, String> entry : sortedParams.entrySet()) {
            if (toSign.length() > 0) {
                toSign.append('&');
            }
            toSign.append(entry.getKey()).append('=').append(entry.getValue());
        }
        toSign.append(apiSecret.trim());
        return sha1Hex(toSign.toString());
    }

    private byte[] buildMultipartBody(
            String boundary,
            Map<String, String> params,
            String key,
            String signature,
            MultipartFile file
    ) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        for (Map.Entry<String, String> entry : params.entrySet()) {
            writeFormField(out, boundary, entry.getKey(), entry.getValue());
        }
        writeFormField(out, boundary, "api_key", key.trim());
        writeFormField(out, boundary, "signature", signature);

        String originalName = file.getOriginalFilename();
        String safeFileName = (originalName == null || originalName.isBlank())
                ? "avatar.png"
                : originalName.replaceAll("[^a-zA-Z0-9._-]", "_");
        String contentType = file.getContentType() != null ? file.getContentType() : "application/octet-stream";

        out.write(("--" + boundary + "\r\n").getBytes(StandardCharsets.UTF_8));
        out.write(("Content-Disposition: form-data; name=\"file\"; filename=\"" + safeFileName + "\"\r\n")
                .getBytes(StandardCharsets.UTF_8));
        out.write(("Content-Type: " + contentType + "\r\n\r\n").getBytes(StandardCharsets.UTF_8));
        out.write(file.getBytes());
        out.write("\r\n".getBytes(StandardCharsets.UTF_8));

        out.write(("--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
        return out.toByteArray();
    }

    private void writeFormField(ByteArrayOutputStream out, String boundary, String name, String value) throws IOException {
        out.write(("--" + boundary + "\r\n").getBytes(StandardCharsets.UTF_8));
        out.write(("Content-Disposition: form-data; name=\"" + name + "\"\r\n\r\n").getBytes(StandardCharsets.UTF_8));
        out.write(value.getBytes(StandardCharsets.UTF_8));
        out.write("\r\n".getBytes(StandardCharsets.UTF_8));
    }

    private static String sha1Hex(String input) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-1");
            byte[] hash = digest.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(hash.length * 2);
            for (byte b : hash) {
                hex.append(String.format("%02x", b));
            }
            return hex.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-1 không khả dụng", e);
        }
    }

    private static String sanitizeId(String id) {
        String clean = (id == null ? "" : id).replaceAll("[^a-zA-Z0-9_-]", "");
        return clean.isEmpty() ? UUID.randomUUID().toString().replace("-", "") : clean;
    }

    private static String normalizeFolder(String folder) {
        String clean = (folder == null ? "lexicon-vocab" : folder).trim().replaceAll("^/+|/+$", "");
        return clean.isEmpty() ? "lexicon-vocab" : clean;
    }

    private static String urlEncode(String val) {
        return URLEncoder.encode(val, StandardCharsets.UTF_8);
    }

    private static boolean isBlank(String val) {
        return val == null || val.trim().isEmpty();
    }
}
