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
public class WordFamilyCreateRequest {

    @NotBlank(message = "Từ gốc (rootWord) không được để trống")
    @Size(max = 100, message = "Từ gốc không được vượt quá 100 ký tự")
    private String rootWord;

    @Size(max = 500, message = "Mô tả không được vượt quá 500 ký tự")
    private String description;
}
