package com.dolvocab.app.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class WordFamilyUpdateRequest {

    @Size(max = 100, message = "Từ gốc không được vượt quá 100 ký tự")
    private String rootWord;

    @Size(max = 500, message = "Mô tả không được vượt quá 500 ký tự")
    private String description;

    @Size(max = 200, message = "Danh sách thứ tự thành viên tối đa 200 phần tử")
    private List<@NotBlank(message = "ID thành viên không được để trống") @Size(max = 64, message = "ID thành viên không hợp lệ") String> memberOrder;
}
