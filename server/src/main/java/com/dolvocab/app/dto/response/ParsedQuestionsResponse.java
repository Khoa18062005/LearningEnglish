package com.dolvocab.app.dto.response;

import com.dolvocab.app.entity.QuestionGroup;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/** Kết quả tách văn bản dán nhanh (chưa lưu). zdocument/reading.md mục 8 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ParsedQuestionsResponse {
    /** Nhóm đã tách: đáp án đúng để trống, người dùng chọn trước khi lưu */
    private QuestionGroup group;
    /** Số câu đầu tiên đọc được trong văn bản (gợi ý cho "Số câu bắt đầu"), null nếu không có */
    private Integer suggestedStartNumber;
}
