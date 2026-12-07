package com.dolvocab.app.dto.request;

import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ChoiceOptionRequest {
    @Size(max = 10, message = "Ký hiệu lựa chọn không hợp lệ")
    private String key;

    @Size(max = 1000, message = "Nội dung lựa chọn không được vượt quá 1.000 ký tự")
    private String text;
}
