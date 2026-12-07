package com.dolvocab.app.utils;

import com.dolvocab.app.dto.request.ChoiceOptionRequest;
import com.dolvocab.app.dto.request.QuestionGroupRequest;
import com.dolvocab.app.dto.request.ReadingQuestionRequest;
import com.dolvocab.app.entity.QuestionGroup;
import com.dolvocab.app.entity.ReadingQuestion;
import com.dolvocab.app.entity.enums.MatchingKeyStyle;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/** zdocument/reading.md mục 4, 6.2, 10 */
class ReadingQuestionValidatorTest {

    private static ChoiceOptionRequest opt(String key, String text) {
        return ChoiceOptionRequest.builder().key(key).text(text).build();
    }

    private static QuestionGroupRequest mcGroup(List<String> correctKeys, int choiceCount) {
        return QuestionGroupRequest.builder()
                .type("MULTIPLE_CHOICE")
                .choiceCount(choiceCount)
                .questions(List.of(ReadingQuestionRequest.builder()
                        .prompt("What is the purpose of the letter?")
                        .options(List.of(opt("A", "To recommend"), opt("B", "To complain"), opt("C", "To invite"), opt("D", "To apply")))
                        .correctKeys(correctKeys)
                        .build()))
                .build();
    }

    @Test
    @DisplayName("Trắc nghiệm hợp lệ: sinh id mới và giữ đáp án đúng")
    void validMultipleChoice() {
        List<QuestionGroup> groups = ReadingQuestionValidator.toEntities(List.of(mcGroup(List.of("a"), 1)));
        ReadingQuestion q = groups.get(0).getQuestions().get(0);
        assertNotNull(groups.get(0).getId());
        assertNotNull(q.getId());
        assertEquals(List.of("A"), q.getCorrectKeys());
        assertEquals(4, q.getOptions().size());
    }

    @Test
    @DisplayName("Trắc nghiệm: đáp án đúng không có trong danh sách bị từ chối")
    void multipleChoiceCorrectKeyMissing() {
        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> ReadingQuestionValidator.toEntities(List.of(mcGroup(List.of("F"), 1))));
        assertTrue(ex.getMessage().startsWith("Nhóm 1, câu 1"));
    }

    @Test
    @DisplayName("Trắc nghiệm chọn 2 đáp án: phải đánh dấu đúng 2 đáp án")
    void multipleChoiceChooseTwo() {
        assertThrows(IllegalArgumentException.class,
                () -> ReadingQuestionValidator.toEntities(List.of(mcGroup(List.of("A"), 2))));
        assertDoesNotThrow(() -> ReadingQuestionValidator.toEntities(List.of(mcGroup(List.of("A", "C"), 2))));
    }

    @Test
    @DisplayName("Điền từ SUMMARY: số chỗ trống phải khớp số câu")
    void summaryBlankMismatch() {
        QuestionGroupRequest group = QuestionGroupRequest.builder()
                .type("GAP_FILL").layout("SUMMARY")
                .content("The school opened in [[1]] and moved in [[3]].")
                .questions(List.of(
                        ReadingQuestionRequest.builder().acceptedAnswers(List.of("1990")).build(),
                        ReadingQuestionRequest.builder().acceptedAnswers(List.of("2001")).build()))
                .build();
        assertThrows(IllegalArgumentException.class, () -> ReadingQuestionValidator.toEntities(List.of(group)));

        group.setContent("The school opened in [[1]] and moved in [[2]].");
        assertDoesNotThrow(() -> ReadingQuestionValidator.toEntities(List.of(group)));
    }

    @Test
    @DisplayName("Điền từ: chưa có đáp án vẫn lưu được nhưng chưa đủ để chia sẻ; đáp án trùng (khác hoa/thường) được gộp")
    void gapFillAcceptedAnswers() {
        QuestionGroupRequest group = QuestionGroupRequest.builder()
                .type("GAP_FILL").wordLimit(2)
                .questions(List.of(ReadingQuestionRequest.builder()
                        .prompt("The letter was written by [[blank]].")
                        .acceptedAnswers(List.of("Daniel Newman", "daniel newman", "  "))
                        .build()))
                .build();
        List<QuestionGroup> groups = ReadingQuestionValidator.toEntities(List.of(group));
        assertEquals(List.of("Daniel Newman"), groups.get(0).getQuestions().get(0).getAcceptedAnswers());

        group.getQuestions().get(0).setAcceptedAnswers(List.of());
        List<QuestionGroup> draft = ReadingQuestionValidator.toEntities(List.of(group));
        assertThrows(IllegalArgumentException.class, () -> ReadingQuestionValidator.validate(draft));
    }

    @Test
    @DisplayName("Matching: sinh lại ký hiệu La Mã, ánh xạ đáp án, chặn dùng lại khi allowReuse = false")
    void matchingKeysAndReuse() {
        QuestionGroupRequest group = QuestionGroupRequest.builder()
                .type("MATCHING").keyStyle("ROMAN").allowReuse(false)
                .sharedOptions(List.of(opt("i", "Early life"), opt("ii", "A career change"), opt("iii", "Later years")))
                .questions(List.of(
                        ReadingQuestionRequest.builder().prompt("Paragraph A").correctKey("ii").build(),
                        ReadingQuestionRequest.builder().prompt("Paragraph B").correctKey("ii").build()))
                .build();
        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> ReadingQuestionValidator.toEntities(List.of(group)));
        assertTrue(ex.getMessage().contains("câu 2"));

        group.setAllowReuse(true);
        List<QuestionGroup> groups = ReadingQuestionValidator.toEntities(List.of(group));
        assertEquals(MatchingKeyStyle.ROMAN, groups.get(0).getKeyStyle());
        assertEquals("ii", groups.get(0).getQuestions().get(0).getCorrectKey());
        assertEquals("iii", groups.get(0).getSharedOptions().get(2).getKey());
    }

    @Test
    @DisplayName("True/False/Not Given: YES/NO được lưu thành TRUE/FALSE; thiếu đáp án lưu được, chia sẻ thì bị từ chối")
    void tfngValues() {
        QuestionGroupRequest group = QuestionGroupRequest.builder()
                .type("TRUE_FALSE_NOT_GIVEN").variant("YNNG")
                .questions(List.of(
                        ReadingQuestionRequest.builder().prompt("The writer supports the plan.").correctValue("YES").build(),
                        ReadingQuestionRequest.builder().prompt("The plan is expensive.").correctValue("not given").build()))
                .build();
        List<QuestionGroup> groups = ReadingQuestionValidator.toEntities(List.of(group));
        assertEquals("TRUE", groups.get(0).getQuestions().get(0).getCorrectValue());
        assertEquals("NOT_GIVEN", groups.get(0).getQuestions().get(1).getCorrectValue());

        group.getQuestions().get(0).setCorrectValue(null);
        List<QuestionGroup> draft = ReadingQuestionValidator.toEntities(List.of(group));
        assertNull(draft.get(0).getQuestions().get(0).getCorrectValue());
        assertThrows(IllegalArgumentException.class, () -> ReadingQuestionValidator.validate(draft));

        // Đáp án đã nhập mà sai giá trị thì vẫn bị từ chối khi lưu
        group.getQuestions().get(0).setCorrectValue("MAYBE");
        assertThrows(IllegalArgumentException.class, () -> ReadingQuestionValidator.toEntities(List.of(group)));
    }

    @Test
    @DisplayName("Dạng câu hỏi không hợp lệ và nhóm rỗng bị từ chối")
    void invalidTypeAndEmptyGroup() {
        assertThrows(IllegalArgumentException.class, () -> ReadingQuestionValidator.toEntities(
                List.of(QuestionGroupRequest.builder().type("ESSAY").build())));
        assertThrows(IllegalArgumentException.class, () -> ReadingQuestionValidator.toEntities(
                List.of(QuestionGroupRequest.builder().type("TRUE_FALSE_NOT_GIVEN").build())));
    }

    @Test
    @DisplayName("Soạn dở: trắc nghiệm và ghép đáp án chưa chọn đáp án vẫn lưu được")
    void draftWithoutAnswers() {
        assertDoesNotThrow(() -> ReadingQuestionValidator.toEntities(List.of(mcGroup(List.of(), 1))));
        QuestionGroupRequest matching = QuestionGroupRequest.builder()
                .type("MATCHING").allowReuse(false)
                .sharedOptions(List.of(opt("A", "Early life"), opt("B", "Later years")))
                .questions(List.of(
                        ReadingQuestionRequest.builder().prompt("Paragraph A").build(),
                        ReadingQuestionRequest.builder().prompt("Paragraph B").build()))
                .build();
        List<QuestionGroup> groups = ReadingQuestionValidator.toEntities(List.of(matching));
        assertThrows(IllegalArgumentException.class, () -> ReadingQuestionValidator.validate(groups));
        // Đề bài vẫn bắt buộc
        matching.getQuestions().get(0).setPrompt(" ");
        assertThrows(IllegalArgumentException.class, () -> ReadingQuestionValidator.toEntities(List.of(matching)));
    }

    @Test
    @DisplayName("Câu ví dụ của đề ghép: bắt buộc có đáp án, chiếm tiêu đề khi không cho dùng lại")
    void matchingExample() {
        QuestionGroupRequest group = QuestionGroupRequest.builder()
                .type("MATCHING").keyStyle("ROMAN").allowReuse(false)
                .sharedOptions(List.of(opt("i", "Early life"), opt("ii", "A career change"), opt("iii", "Later years")))
                .questions(List.of(
                        ReadingQuestionRequest.builder().prompt("Paragraph A").correctKey("iii").example(true).build(),
                        ReadingQuestionRequest.builder().prompt("Paragraph B").correctKey("i").build()))
                .build();
        List<QuestionGroup> groups = ReadingQuestionValidator.toEntities(List.of(group));
        assertEquals(Boolean.TRUE, groups.get(0).getQuestions().get(0).getExample());
        assertNull(groups.get(0).getQuestions().get(1).getExample());

        // Câu thường không được dùng lại tiêu đề của câu ví dụ
        group.getQuestions().get(1).setCorrectKey("iii");
        assertThrows(IllegalArgumentException.class, () -> ReadingQuestionValidator.toEntities(List.of(group)));

        // Câu ví dụ thiếu đáp án bị từ chối kể cả khi đang soạn dở
        group.getQuestions().get(1).setCorrectKey("i");
        group.getQuestions().get(0).setCorrectKey(null);
        assertThrows(IllegalArgumentException.class, () -> ReadingQuestionValidator.toEntities(List.of(group)));
    }
}
