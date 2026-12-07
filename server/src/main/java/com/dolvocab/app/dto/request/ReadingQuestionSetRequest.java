package com.dolvocab.app.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.ArrayList;
import java.util.List;

/** Toàn bộ bộ câu hỏi của một bài đọc (PUT ghi đè). zdocument/reading.md mục 6.1 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ReadingQuestionSetRequest {
    @Min(value = 1, message = "Số câu bắt đầu phải từ 1")
    @Max(value = 999, message = "Số câu bắt đầu không vượt quá 999")
    private Integer questionStartNumber;

    /** Hiện nhãn đoạn A, B, C… trong bài đọc */
    private Boolean paragraphLabels;

    @Valid
    @Builder.Default
    @Size(max = 20, message = "Mỗi bài đọc tối đa 20 nhóm câu hỏi")
    private List<QuestionGroupRequest> groups = new ArrayList<>();
}
