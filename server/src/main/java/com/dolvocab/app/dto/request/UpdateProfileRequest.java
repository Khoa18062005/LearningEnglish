package com.dolvocab.app.dto.request;

import jakarta.validation.constraints.Past;
import jakarta.validation.constraints.Positive;
import com.dolvocab.app.entity.enums.Gender;
import com.fasterxml.jackson.annotation.JsonFormat;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UpdateProfileRequest {

    @NotBlank(message = "Họ và tên không được để trống")
    @Size(max = 120, message = "Họ và tên không được vượt quá 120 ký tự")
    private String fullName;

    @JsonFormat(pattern = "yyyy-MM-dd")
    @Past(message = "Ngày sinh phải là một ngày trong quá khứ")
    private LocalDate dateOfBirth;

    private Gender gender;

    // Địa chỉ theo cấu trúc 2 cấp sáp nhập mới nhất (Provinces Open API v2)
    @Positive(message = "Mã tỉnh/thành không hợp lệ")
    private Integer provinceCode;

    @Size(max = 120, message = "Tên tỉnh/thành không được vượt quá 120 ký tự")
    private String provinceName;

    @Positive(message = "Mã phường/xã không hợp lệ")
    private Integer wardCode;

    @Size(max = 120, message = "Tên phường/xã không được vượt quá 120 ký tự")
    private String wardName;

    @Size(max = 255, message = "Địa chỉ chi tiết không được vượt quá 255 ký tự")
    private String addressDetail;
}
