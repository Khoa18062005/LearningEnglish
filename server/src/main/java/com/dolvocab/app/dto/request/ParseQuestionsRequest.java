package com.dolvocab.app.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/** Văn bản dán nhanh cần tách thành nhóm câu hỏi (không lưu). zdocument/reading.md mục 8 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ParseQuestionsRequest {
    @NotBlank(message = "Vui lòng chọn dạng câu hỏi")
    @Size(max = 40)
    private String type;

    @NotBlank(message = "Vui lòng dán nội dung câu hỏi")
    @Size(max = 30000, message = "Nội dung dán không được vượt quá 30.000 ký tự")
    private String text;
}
