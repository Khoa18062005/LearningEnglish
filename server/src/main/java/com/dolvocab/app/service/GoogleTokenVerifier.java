package com.dolvocab.app.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.time.Instant;
import java.util.Map;
import java.util.Set;

/**
 * Xác minh Google ID token (từ nút "Đăng nhập bằng Google") qua endpoint tokeninfo của Google.
 * Kiểm tra: đúng Client ID của ứng dụng, do Google phát hành, email đã xác minh, chưa hết hạn.
 */
@Slf4j
@Component
public class GoogleTokenVerifier {

    private static final Set<String> VALID_ISSUERS = Set.of("accounts.google.com", "https://accounts.google.com");

    private final String clientId;
    private final RestClient restClient;

    public GoogleTokenVerifier(@Value("${app.google.client-id:}") String clientId) {
        this.clientId = clientId == null ? "" : clientId.trim();
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(5000);
        factory.setReadTimeout(5000);
        this.restClient = RestClient.builder()
                .baseUrl("https://oauth2.googleapis.com")
                .requestFactory(factory)
                .build();
    }

    public boolean isEnabled() {
        return !clientId.isEmpty();
    }

    public String getClientId() {
        return clientId;
    }

    public record GoogleUser(String email, String name) {}

    @SuppressWarnings("unchecked")
    public GoogleUser verify(String idToken) {
        if (!isEnabled()) {
            throw new IllegalArgumentException("Đăng nhập Google chưa được cấu hình trên server (thiếu GOOGLE_CLIENT_ID).");
        }
        if (idToken == null || idToken.isBlank()) {
            throw new BadCredentialsException("Thiếu thông tin đăng nhập Google.");
        }

        Map<String, Object> info;
        try {
            info = restClient.get()
                    .uri(uri -> uri.path("/tokeninfo").queryParam("id_token", idToken.trim()).build())
                    .retrieve()
                    .body(Map.class);
        } catch (Exception e) {
            log.warn("Xác minh Google ID token thất bại: {}", e.getMessage());
            throw new BadCredentialsException("Đăng nhập Google không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.");
        }

        if (info == null
                || !clientId.equals(String.valueOf(info.get("aud")))
                || !VALID_ISSUERS.contains(String.valueOf(info.get("iss")))
                || !"true".equalsIgnoreCase(String.valueOf(info.get("email_verified")))
                || info.get("email") == null) {
            throw new BadCredentialsException("Đăng nhập Google không hợp lệ. Vui lòng thử lại.");
        }

        try {
            long exp = Long.parseLong(String.valueOf(info.get("exp")));
            if (Instant.ofEpochSecond(exp).isBefore(Instant.now())) {
                throw new BadCredentialsException("Phiên đăng nhập Google đã hết hạn. Vui lòng thử lại.");
            }
        } catch (NumberFormatException e) {
            throw new BadCredentialsException("Đăng nhập Google không hợp lệ. Vui lòng thử lại.");
        }

        String email = String.valueOf(info.get("email")).trim().toLowerCase();
        Object name = info.get("name");
        return new GoogleUser(email, name != null ? String.valueOf(name).trim() : null);
    }
}
