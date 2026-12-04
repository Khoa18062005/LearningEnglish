package com.dolvocab.app.service;

import com.dolvocab.app.entity.RefreshToken;
import com.dolvocab.app.repository.RefreshTokenRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.HexFormat;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class RefreshTokenService {

    public record ConsumedToken(String userId, String familyId) {}

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    /**
     * Token vừa được xoay vòng trong khoảng này mà bị gửi lại thường là do nhiều tab cùng làm mới,
     * không phải bị đánh cắp: chỉ từ chối, không thu hồi cả chuỗi phiên.
     */
    private static final long REUSE_GRACE_SECONDS = 30;

    private final RefreshTokenRepository refreshTokenRepository;
    private final MongoTemplate mongoTemplate;

    @Value("${app.jwt.refresh-expiration-days:30}")
    private long refreshExpirationDays;

    /** Cấp refresh token mới trong một phiên (familyId mới) */
    public String issue(String userId) {
        return issueInFamily(userId, UUID.randomUUID().toString());
    }

    /** Cấp refresh token kế tiếp trong cùng chuỗi phiên (familyId) khi xoay vòng */
    public String issueInFamily(String userId, String familyId) {
        byte[] bytes = new byte[48];
        SECURE_RANDOM.nextBytes(bytes);
        String rawToken = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        String resolvedFamilyId = (familyId != null && !familyId.isBlank()) ? familyId : UUID.randomUUID().toString();

        refreshTokenRepository.save(RefreshToken.builder()
                .userId(userId)
                .familyId(resolvedFamilyId)
                .tokenHash(hash(rawToken))
                .usedAt(null)
                .expiresAt(LocalDateTime.now().plusDays(refreshExpirationDays))
                .build());
        return rawToken;
    }

    /** Giữ tương thích ngược cho các caller chỉ cần userId */
    public String consume(String rawToken) {
        return consumeAndTrackFamily(rawToken).userId();
    }

    /**
     * Dùng refresh token có phát hiện tái sử dụng (Reuse Detection):
     * - Đánh dấu nguyên tử usedAt = now khi token chưa dùng và còn hạn.
     * - Nếu token đã từng bị tiêu thụ trước đó (dấu hiệu bị đánh cắp & dùng lại) -> thu hồi toàn bộ familyId và trả 401.
     */
    public ConsumedToken consumeAndTrackFamily(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            throw new BadCredentialsException("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
        }

        String tokenHash = hash(rawToken.trim());
        LocalDateTime now = LocalDateTime.now();

        // Đánh dấu nguyên tử token chưa dùng thành đã dùng để chống race condition
        Query unusedQuery = Query.query(Criteria.where("tokenHash").is(tokenHash)
                .and("usedAt").is(null));
        RefreshToken consumed = mongoTemplate.findAndModify(
                unusedQuery,
                new Update().set("usedAt", now),
                FindAndModifyOptions.options().returnNew(true),
                RefreshToken.class
        );

        if (consumed != null) {
            if (consumed.getExpiresAt() == null || consumed.getExpiresAt().isBefore(now)) {
                refreshTokenRepository.deleteById(consumed.getId());
                throw new BadCredentialsException("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
            }
            String familyId = consumed.getFamilyId() != null ? consumed.getFamilyId() : UUID.randomUUID().toString();
            return new ConsumedToken(consumed.getUserId(), familyId);
        }

        // Token không ở trạng thái chưa dùng: kiểm tra xem có phải token cũ đã dùng bị gửi lại (Reuse Attack)
        refreshTokenRepository.findByTokenHash(tokenHash).ifPresent(reused -> {
            boolean withinGrace = reused.getUsedAt() != null
                    && reused.getUsedAt().isAfter(now.minusSeconds(REUSE_GRACE_SECONDS));
            if (withinGrace) {
                log.debug("Refresh token vừa xoay vòng bị gửi lại trong {} giây (nhiều tab) - bỏ qua thu hồi.", REUSE_GRACE_SECONDS);
                return;
            }
            if (reused.getFamilyId() != null && !reused.getFamilyId().isBlank()) {
                log.warn("Phát hiện tái sử dụng refresh token đã xoay vòng (familyId={}) — thu hồi toàn bộ chuỗi phiên.",
                        reused.getFamilyId());
                refreshTokenRepository.deleteByFamilyId(reused.getFamilyId());
            } else {
                refreshTokenRepository.deleteById(reused.getId());
            }
        });

        throw new BadCredentialsException("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
    }

    public void revoke(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) return;
        String tokenHash = hash(rawToken.trim());
        refreshTokenRepository.findByTokenHash(tokenHash).ifPresentOrElse(
                token -> {
                    if (token.getFamilyId() != null && !token.getFamilyId().isBlank()) {
                        refreshTokenRepository.deleteByFamilyId(token.getFamilyId());
                    } else {
                        refreshTokenRepository.deleteById(token.getId());
                    }
                },
                () -> refreshTokenRepository.deleteByTokenHash(tokenHash)
        );
    }

    /** Thu hồi mọi phiên của user (đổi mật khẩu) */
    public void revokeAll(String userId) {
        refreshTokenRepository.deleteByUserId(userId);
    }

    private static String hash(String rawToken) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(rawToken.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 không khả dụng", e);
        }
    }
}
