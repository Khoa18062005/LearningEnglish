package com.dolvocab.app.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.ArrayList;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ReadingQuestionRequest {
    @Size(max = 64)
    private String id;

    @Size(max = 1000, message = "Đề bài câu hỏi không được vượt quá 1.000 ký tự")
    private String prompt;

    @Valid
    @Builder.Default
    @Size(max = 10, message = "Mỗi câu trắc nghiệm tối đa 10 đáp án")
    private List<ChoiceOptionRequest> options = new ArrayList<>();

    @Builder.Default
    @Size(max = 10)
    private List<@Size(max = 10) String> correctKeys = new ArrayList<>();

    @Builder.Default
    @Size(max = 10, message = "Mỗi chỗ trống tối đa 10 đáp án được chấp nhận")
    private List<@Size(max = 200, message = "Mỗi đáp án điền từ không vượt quá 200 ký tự") String> acceptedAnswers = new ArrayList<>();

    @Size(max = 10)
    private String correctKey;

    @Size(max = 20)
    private String correctValue;

    @Size(max = 2000, message = "Giải thích không được vượt quá 2.000 ký tự")
    private String explanation;

    @Size(max = 500, message = "Trích dẫn bằng chứng không được vượt quá 500 ký tự")
    private String evidenceQuote;

    /** [READING] Câu ví dụ của đề ghép (MATCHING) */
    private Boolean example;
}
