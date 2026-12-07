package com.dolvocab.app.dto.response;

import com.dolvocab.app.entity.QuestionGroup;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

/** Bộ câu hỏi của một bài đọc. zdocument/reading.md mục 6 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ReadingQuestionSetResponse {
    private String passageId;
    private Integer questionStartNumber;
    private Boolean paragraphLabels;
    private List<QuestionGroup> groups;
}
