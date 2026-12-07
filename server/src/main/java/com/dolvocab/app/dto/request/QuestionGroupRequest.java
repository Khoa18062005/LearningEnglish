package com.dolvocab.app.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.ArrayList;
import java.util.List;

/** Một nhóm câu hỏi gửi lên. type và các tùy chọn theo dạng được kiểm tra trong ReadingQuestionValidator */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class QuestionGroupRequest {
    @Size(max = 64)
    private String id;

    @Size(max = 40)
    private String type;

    @Size(max = 200, message = "Tiêu đề nhóm không được vượt quá 200 ký tự")
    private String title;

    @Size(max = 1000, message = "Hướng dẫn nhóm không được vượt quá 1.000 ký tự")
    private String instruction;

    @Min(value = 1, message = "Số đáp án cần chọn phải từ 1") @Max(value = 9, message = "Số đáp án cần chọn không hợp lệ")
    private Integer choiceCount;

    @Size(max = 20)
    private String layout;
    @Min(value = 1, message = "Số từ tối đa phải từ 1") @Max(value = 10, message = "Số từ tối đa không vượt quá 10")
    private Integer wordLimit;
    private Boolean allowNumber;

    @Size(max = 5000, message = "Đoạn văn có chỗ trống không được vượt quá 5.000 ký tự")
    private String content;

    @Size(max = 20)
    private String keyStyle;

    @Size(max = 200)
    private String optionsTitle;

    @Valid
    @Builder.Default
    @Size(max = 26, message = "Mỗi nhóm ghép đáp án tối đa 26 lựa chọn")
    private List<ChoiceOptionRequest> sharedOptions = new ArrayList<>();

    private Boolean allowReuse;

    @Size(max = 20)
    private String variant;

    @Valid
    @Builder.Default
    @Size(max = 40, message = "Mỗi nhóm tối đa 40 câu hỏi")
    private List<ReadingQuestionRequest> questions = new ArrayList<>();
}
