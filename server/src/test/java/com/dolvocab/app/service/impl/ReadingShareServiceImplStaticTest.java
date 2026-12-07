package com.dolvocab.app.service.impl;

import com.dolvocab.app.entity.*;
import com.dolvocab.app.entity.enums.QuestionType;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/** Bản sao khi chia sẻ và điều kiện "bài hoàn chỉnh". zdocument/reading.md mục 14.2, 14.3, 14.6 */
class ReadingShareServiceImplStaticTest {

    private static ReadingPassage source() {
        QuestionGroup group = QuestionGroup.builder()
                .type(QuestionType.MULTIPLE_CHOICE).choiceCount(1)
                .questions(new ArrayList<>(List.of(ReadingQuestion.builder()
                        .prompt("Why?")
                        .options(new ArrayList<>(List.of(
                                ChoiceOption.builder().key("A").text("One").build(),
                                ChoiceOption.builder().key("B").text("Two").build())))
                        .correctKeys(new ArrayList<>(List.of("B")))
                        .explanation("Because").build())))
                .build();
        return ReadingPassage.builder()
                .title("Part 07 - Bài 01")
                .content("<p>Dear <mark data-color=\"#fef08a\" style=\"background-color: #fef08a\">Mr. Roberts</mark>, hello</p>")
                .questionStartNumber(147)
                .questionGroups(new ArrayList<>(List.of(group)))
                .build();
    }

    @Test
    @DisplayName("Bản sao: bỏ highlight, id mới cho bài/nhóm/câu, giữ câu hỏi và số câu bắt đầu")
    void copyPassage() {
        ReadingPassage src = source();
        ReadingPassage copy = ReadingShareServiceImpl.copyPassage(src, 3);

        assertFalse(copy.getContent().contains("<mark"));
        assertTrue(copy.getContent().contains("Mr. Roberts"));
        assertEquals(4, copy.getWordCount());
        assertEquals(3, copy.getSortOrder());
        assertEquals(147, copy.getQuestionStartNumber());
        assertNotEquals(src.getId(), copy.getId());
        assertNotEquals(src.getQuestionGroups().get(0).getId(), copy.getQuestionGroups().get(0).getId());
        ReadingQuestion q = copy.getQuestionGroups().get(0).getQuestions().get(0);
        assertNotEquals(src.getQuestionGroups().get(0).getQuestions().get(0).getId(), q.getId());
        assertEquals(List.of("B"), q.getCorrectKeys());
        assertEquals("Because", q.getExplanation());

        // Sửa bản sao không ảnh hưởng bài gốc
        q.getOptions().get(0).setText("Changed");
        assertEquals("One", src.getQuestionGroups().get(0).getQuestions().get(0).getOptions().get(0).getText());
    }

    @Test
    @DisplayName("Bài không có nội dung hoặc câu hỏi chưa có đáp án thì chưa được tạo mã")
    void ensureComplete() {
        ReadingPassage empty = ReadingPassage.builder().content("<p>  </p>").build();
        assertThrows(IllegalArgumentException.class, () -> ReadingShareServiceImpl.ensureComplete(empty));

        ReadingPassage incomplete = source();
        incomplete.getQuestionGroups().get(0).getQuestions().get(0).setCorrectKeys(new ArrayList<>());
        assertThrows(IllegalArgumentException.class, () -> ReadingShareServiceImpl.ensureComplete(incomplete));

        assertDoesNotThrow(() -> ReadingShareServiceImpl.ensureComplete(source()));
        assertDoesNotThrow(() -> ReadingShareServiceImpl.ensureComplete(
                ReadingPassage.builder().content("<p>Only text</p>").build()));
    }

    @Test
    @DisplayName("Đếm số câu: trắc nghiệm chọn 2 đáp án chiếm 2 số")
    void countQuestionNumbers() {
        QuestionGroup mc2 = QuestionGroup.builder().type(QuestionType.MULTIPLE_CHOICE).choiceCount(2)
                .questions(new ArrayList<>(List.of(ReadingQuestion.builder().build()))).build();
        QuestionGroup tf = QuestionGroup.builder().type(QuestionType.TRUE_FALSE_NOT_GIVEN)
                .questions(new ArrayList<>(List.of(ReadingQuestion.builder().build(), ReadingQuestion.builder().build()))).build();
        assertEquals(4, ReadingShareServiceImpl.countQuestionNumbers(List.of(mc2, tf)));

        // Câu ví dụ của đề ghép không đánh số
        QuestionGroup matching = QuestionGroup.builder().type(QuestionType.MATCHING)
                .questions(new ArrayList<>(List.of(
                        ReadingQuestion.builder().example(true).correctKey("iii").build(),
                        ReadingQuestion.builder().build()))).build();
        assertEquals(1, ReadingShareServiceImpl.countQuestionNumbers(List.of(matching)));
    }
}
