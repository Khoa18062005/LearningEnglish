package com.dolvocab.app.entity;

import lombok.*;

/** Một lựa chọn: đáp án trắc nghiệm (A, B, C...) hoặc lựa chọn dùng chung của nhóm Matching (i, ii... / A, B...) */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ChoiceOption {
    private String key;
    private String text;
}
