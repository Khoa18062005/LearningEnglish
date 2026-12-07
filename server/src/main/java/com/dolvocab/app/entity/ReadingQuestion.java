package com.dolvocab.app.entity;

import lombok.*;
import org.bson.types.ObjectId;

import java.util.ArrayList;
import java.util.List;

/** Một câu hỏi trong nhóm. Trường đáp án dùng theo dạng của nhóm (zdocument/reading.md mục 4, 5.2) */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ReadingQuestion {

    @Builder.Default
    private String id = new ObjectId().toHexString();

    private String prompt;

    /** MULTIPLE_CHOICE */
    @Builder.Default
    private List<ChoiceOption> options = new ArrayList<>();

    /** MULTIPLE_CHOICE */
    @Builder.Default
    private List<String> correctKeys = new ArrayList<>();

    /** GAP_FILL */
    @Builder.Default
    private List<String> acceptedAnswers = new ArrayList<>();

    /** MATCHING */
    private String correctKey;

    /** TRUE_FALSE_NOT_GIVEN: TRUE | FALSE | NOT_GIVEN */
    private String correctValue;

    private String explanation;

    /** Đoạn chữ trích nguyên văn từ bài đọc làm bằng chứng */
    private String evidenceQuote;

    /**
     * [READING] Câu ví dụ của đề ghép ("Example: Paragraph A — iv"): hiện sẵn đáp án, không đánh số, không tính điểm.
     * Chỉ dùng với MATCHING; bắt buộc có đáp án. zdocument/reading.md mục 4.3.1
     */
    private Boolean example;
}
