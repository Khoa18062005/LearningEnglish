package com.dolvocab.app.entity;

import com.dolvocab.app.entity.enums.GapFillLayout;
import com.dolvocab.app.entity.enums.MatchingKeyStyle;
import com.dolvocab.app.entity.enums.QuestionType;
import com.dolvocab.app.entity.enums.TfngVariant;
import lombok.*;
import org.bson.types.ObjectId;

import java.util.ArrayList;
import java.util.List;

/** Nhóm câu hỏi cùng dạng, cùng hướng dẫn, nhúng trong ReadingPassage (zdocument/reading.md mục 5.2) */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class QuestionGroup {

    @Builder.Default
    private String id = new ObjectId().toHexString();

    private QuestionType type;

    /** null = tự sinh "Questions x–y" khi hiển thị */
    private String title;

    private String instruction;

    // ---- MULTIPLE_CHOICE ----
    private Integer choiceCount;

    // ---- GAP_FILL ----
    private GapFillLayout layout;
    private Integer wordLimit;
    private Boolean allowNumber;
    /** Đoạn văn có chỗ trống [[1]], [[2]]... (layout SUMMARY) */
    private String content;

    // ---- MATCHING ----
    private MatchingKeyStyle keyStyle;
    private String optionsTitle;
    @Builder.Default
    private List<ChoiceOption> sharedOptions = new ArrayList<>();
    private Boolean allowReuse;

    // ---- TRUE_FALSE_NOT_GIVEN ----
    private TfngVariant variant;

    @Builder.Default
    private List<ReadingQuestion> questions = new ArrayList<>();
}
