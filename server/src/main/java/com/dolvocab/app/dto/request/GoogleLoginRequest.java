package com.dolvocab.app.dto.request;

import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class GoogleLoginRequest {

    @NotBlank(message = "Thiếu thông tin đăng nhập Google")
    @Size(max = 4096, message = "Thông tin đăng nhập Google không hợp lệ")
    private String idToken;
}
