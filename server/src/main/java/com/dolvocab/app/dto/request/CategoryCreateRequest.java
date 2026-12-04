package com.dolvocab.app.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CategoryCreateRequest {

    @NotBlank(message = "Tên danh mục không được để trống")
    @Size(max = 100, message = "Tên danh mục không được vượt quá 100 ký tự")
    private String name;

    @Builder.Default
    @Pattern(regexp = "^#[0-9A-Fa-f]{6}$", message = "Mã màu phải có định dạng hex hợp lệ (ví dụ: #E31E24)")
    private String colorCode = "#E31E24";

    @Builder.Default
    @Pattern(regexp = "^[a-z0-9_]{1,64}$", message = "Tên icon không hợp lệ")
    private String icon = "label";

    @Size(max = 500, message = "Mô tả danh mục không được vượt quá 500 ký tự")
    private String description;
}
