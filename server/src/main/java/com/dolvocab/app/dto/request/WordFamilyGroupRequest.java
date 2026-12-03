package com.dolvocab.app.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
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
public class WordFamilyGroupRequest {

    @NotBlank(message = "Từ gốc (rootWord) không được để trống")
    @Size(max = 100, message = "Từ gốc không được vượt quá 100 ký tự")
    private String rootWord;

    @Size(max = 500, message = "Mô tả không được vượt quá 500 ký tự")
    private String description;

    @NotEmpty(message = "Danh sách từ vựng cần gom không được để trống")
    @Size(max = 200, message = "Tối đa 200 từ vựng trong một lần gom")
    private List<@NotBlank(message = "ID từ vựng không được để trống") @Size(max = 64, message = "ID từ vựng không hợp lệ") String> vocabIds;
}
