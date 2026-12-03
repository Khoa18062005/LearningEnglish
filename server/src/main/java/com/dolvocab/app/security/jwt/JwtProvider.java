package com.dolvocab.app.security.jwt;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.Optional;

@Slf4j
@Component
public class JwtProvider {

    private final SecretKey key;
    private final long expirationMs;

    /** Giá trị mẫu từng nằm trong source code (đã công khai trên GitHub), không được dùng làm secret thật */
    private static final String KNOWN_PUBLIC_SECRET =
            "404E635266556A586E3272357538782F413F4428472B4B6250645367566B5970";

    /** HS256 cần khóa tối thiểu 256 bit */
    private static final int MIN_SECRET_BYTES = 32;

    public JwtProvider(
            @Value("${app.jwt.secret:}") String secret,
            @Value("${app.jwt.expiration-ms:86400000}") long expirationMs) {
        this.key = Keys.hmacShaKeyFor(validateSecret(secret).getBytes(StandardCharsets.UTF_8));
        this.expirationMs = expirationMs;
    }

    /**
     * Không có secret mặc định: thiếu, quá ngắn hoặc dùng giá trị mẫu công khai thì dừng khởi động,
     * vì khi đó bất kỳ ai cũng có thể tự ký token đăng nhập vào mọi tài khoản.
     */
    static String validateSecret(String secret) {
        String hint = " Đặt biến môi trường APP_JWT_SECRET (hoặc app.jwt.secret trong application.properties),"
                + " tạo bằng lệnh: openssl rand -base64 64";
        if (secret == null || secret.isBlank()) {
            throw new IllegalStateException("Thiếu cấu hình JWT secret." + hint);
        }
        String trimmed = secret.trim();
        if (trimmed.equalsIgnoreCase(KNOWN_PUBLIC_SECRET)) {
            throw new IllegalStateException("JWT secret đang dùng giá trị mẫu công khai, không an toàn." + hint);
        }
        if (trimmed.getBytes(StandardCharsets.UTF_8).length < MIN_SECRET_BYTES) {
            throw new IllegalStateException("JWT secret quá ngắn (cần tối thiểu " + MIN_SECRET_BYTES + " byte)." + hint);
        }
        return trimmed;
    }

    public String generateToken(String email) {
        Date now = new Date();
        Date expiryDate = new Date(now.getTime() + expirationMs);

        return Jwts.builder()
                .subject(email)
                .issuedAt(now)
                .expiration(expiryDate)
                .signWith(key)
                .compact();
    }

    public String getEmailFromToken(String token) {
        Claims claims = Jwts.parser()
                .verifyWith(key)
                .build()
                .parseSignedClaims(token)
                .getPayload();

        return claims.getSubject();
    }

    public long getExpirationSeconds() {
        return expirationMs / 1000;
    }

    /** Thời điểm phát hành token (độ chính xác theo giây) */
    public Date getIssuedAtFromToken(String token) {
        return Jwts.parser()
                .verifyWith(key)
                .build()
                .parseSignedClaims(token)
                .getPayload()
                .getIssuedAt();
    }

    /**
     * Giải mã và xác thực chữ ký JWT đúng một lần, trả về Claims nếu hợp lệ.
     */
    public Optional<Claims> parseClaims(String token) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        try {
            Claims claims = Jwts.parser()
                    .verifyWith(key)
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();
            return Optional.of(claims);
        } catch (JwtException | IllegalArgumentException e) {
            // Token hết hạn hoặc sai định dạng là tình huống thường gặp, không spam log ERROR
            log.debug("JWT validation failed: {}", e.getMessage());
            return Optional.empty();
        }
    }

    public boolean validateToken(String token) {
        return parseClaims(token).isPresent();
    }
}
