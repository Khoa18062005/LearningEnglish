package com.dolvocab.app.security.jwt;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class JwtProviderTest {

    private static final String STRONG_SECRET = "q8Yc1Vb7Lr0Zt5Nw3Hj9Pd2Xs6Kf4Mg1Ae7Ru0Iy5Ot3Wl8Bn2Cv6Dz9Ex4Fq1Gs";

    @Test
    @DisplayName("Thiếu secret thì không khởi tạo được")
    void rejectsMissingSecret() {
        assertThatThrownBy(() -> new JwtProvider("", 60_000))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Thiếu cấu hình JWT secret");
        assertThatThrownBy(() -> new JwtProvider(null, 60_000))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    @DisplayName("Từ chối giá trị mẫu công khai từng nằm trong source code")
    void rejectsKnownPublicSecret() {
        assertThatThrownBy(() -> new JwtProvider("404E635266556A586E3272357538782F413F4428472B4B6250645367566B5970", 60_000))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("giá trị mẫu công khai");
    }

    @Test
    @DisplayName("Từ chối secret ngắn hơn 32 byte")
    void rejectsShortSecret() {
        assertThatThrownBy(() -> new JwtProvider("too-short-secret", 60_000))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("quá ngắn");
    }

    @Test
    @DisplayName("Secret hợp lệ: ký và đọc lại được token")
    void acceptsStrongSecret() {
        JwtProvider provider = new JwtProvider(STRONG_SECRET, 60_000);
        String token = provider.generateToken("user@example.com");

        assertThat(provider.validateToken(token)).isTrue();
        assertThat(provider.getEmailFromToken(token)).isEqualTo("user@example.com");
        assertThat(provider.getIssuedAtFromToken(token)).isNotNull();
    }

    @Test
    @DisplayName("Token ký bằng secret khác không hợp lệ")
    void rejectsTokenSignedWithOtherSecret() {
        JwtProvider other = new JwtProvider(STRONG_SECRET.replace('q', 'z'), 60_000);
        JwtProvider provider = new JwtProvider(STRONG_SECRET, 60_000);

        assertThat(provider.validateToken(other.generateToken("user@example.com"))).isFalse();
    }
}
