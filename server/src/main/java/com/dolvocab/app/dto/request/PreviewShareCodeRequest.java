package com.dolvocab.app.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PreviewShareCodeRequest {
    @NotBlank(message = "Vui lòng nhập mã bài đọc")
    @Size(max = 64, message = "Mã không đúng định dạng.")
    private String code;
}
