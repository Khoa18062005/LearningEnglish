package com.dolvocab.app.dto.response;

import com.dolvocab.app.entity.QuestionGroup;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

/** Xem trước thông tin bài đọc được chia sẻ (đã lọc bỏ highlight và đáp án câu hỏi) */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SharedPassagePreviewResponse {
    private String title;
    private String authorName;
    private String authorAvatarUrl;
    private String content;
    private Integer wordCount;
    private Integer imageCount;
    private String excerpt;
    private Integer questionCount;
    private List<String> questionTypes;
    private Integer questionStartNumber;
    private String examCategory;
    private List<String> topics;
    private List<QuestionGroup> questionGroups;
}
