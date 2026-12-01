package com.dolvocab.app.service;

import com.dolvocab.app.entity.RefreshToken;
import com.dolvocab.app.repository.RefreshTokenRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.HexFormat;

@Service
@RequiredArgsConstructor
public class RefreshTokenService {

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final RefreshTokenRepository refreshTokenRepository;

    @Value("${app.jwt.refresh-expiration-days:30}")
    private long refreshExpirationDays;

    /** Cấp refresh token mới cho user, trả về token gốc (chỉ trả cho client một lần) */
    public String issue(String userId) {
        byte[] bytes = new byte[48];
        SECURE_RANDOM.nextBytes(bytes);
        String rawToken = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);

        refreshTokenRepository.save(RefreshToken.builder()
                .userId(userId)
                .tokenHash(hash(rawToken))
                .expiresAt(LocalDateTime.now().plusDays(refreshExpirationDays))
                .build());
        return rawToken;
    }

    /**
     * Dùng refresh token: kiểm tra hợp lệ, xóa token cũ và trả về userId để cấp token mới.
     * Token không tồn tại, đã dùng hoặc hết hạn → 401.
     */
    public String consume(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            throw new BadCredentialsException("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
        }
        RefreshToken token = refreshTokenRepository.findByTokenHash(hash(rawToken.trim()))
                .orElseThrow(() -> new BadCredentialsException("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."));
        refreshTokenRepository.delete(token);
        if (token.getExpiresAt() == null || token.getExpiresAt().isBefore(LocalDateTime.now())) {
            throw new BadCredentialsException("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
        }
        return token.getUserId();
    }

    public void revoke(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) return;
        refreshTokenRepository.deleteByTokenHash(hash(rawToken.trim()));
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
