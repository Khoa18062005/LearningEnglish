package com.dolvocab.app.entity;

import lombok.*;
import org.bson.types.ObjectId;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ReadingPassage {

    @Builder.Default
    private String id = new ObjectId().toHexString();

    private String title;

    private String content;

    @Builder.Default
    private Integer wordCount = 0;

    @Builder.Default
    private Integer sortOrder = 0;

    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();

    @Builder.Default
    private LocalDateTime updatedAt = LocalDateTime.now();

    /** Số của câu hỏi đầu tiên (IELTS Passage 2 bắt đầu từ 14...). zdocument/reading.md mục 3.2 */
    @Builder.Default
    private Integer questionStartNumber = 1;

    /** [READING] Hiện nhãn đoạn A, B, C… trong bài đọc (đề ghép tiêu đề). zdocument/reading.md mục 4.3.1 */
    private Boolean paragraphLabels;

    /** Phạm trù bài đọc: IELTS, TOEIC, PTE, TOEFL, SAT... (tùy chọn, tối đa 40 ký tự) */
    private String examCategory;

    /** Danh sách nhãn chủ đề tùy chỉnh của bài đọc (ví dụ: "Reading Part 7", "Công nghệ") */
    @Builder.Default
    private List<String> topics = new ArrayList<>();

    /** Bộ câu hỏi của bài đọc; chỉ thay đổi qua API câu hỏi (mục 6), không qua API cập nhật danh sách */
    @Builder.Default
    private List<QuestionGroup> questionGroups = new ArrayList<>();
}
