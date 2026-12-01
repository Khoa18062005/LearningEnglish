package com.dolvocab.app.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AuthResponse {

    private String accessToken;

    /** Dùng để cấp lại access token khi hết hạn (POST /api/v1/auth/refresh) */
    private String refreshToken;

    /** Thời hạn access token, tính bằng giây */
    private Long expiresIn;

    @Builder.Default
    private String tokenType = "Bearer";

    private UserResponse user;
}
