package com.dolvocab.app.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ReadingPassageResponse {
    private String id;
    private String title;
    private String content;
    private Integer wordCount;
    private Integer sortOrder;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
    /** zdocument/reading.md mục 6.3 */
    private Integer questionStartNumber;
    private Boolean paragraphLabels;
    private String examCategory;
    private java.util.List<String> topics;
    private java.util.List<com.dolvocab.app.entity.QuestionGroup> questionGroups;
}
