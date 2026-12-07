package com.dolvocab.app.utils;

import com.dolvocab.app.entity.QuestionGroup;
import com.dolvocab.app.entity.ReadingQuestion;
import com.dolvocab.app.entity.enums.GapFillLayout;
import com.dolvocab.app.entity.enums.MatchingKeyStyle;
import com.dolvocab.app.entity.enums.QuestionType;
import com.dolvocab.app.entity.enums.TfngVariant;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/** zdocument/reading.md mục 8. Mẫu tự soạn theo định dạng đề TOEIC/IELTS (thay bằng mẫu thật khi có) */
class ReadingQuestionParserTest {

    @Test
    @DisplayName("Trắc nghiệm TOEIC: tách câu, đáp án (A)-(D), câu hỏi xuống dòng, hướng dẫn")
    void multipleChoiceToeic() {
        String text = """
                Questions 147-148 refer to the following letter.
                147. What is the purpose of the letter?
                (A) To recommend a student for
                admission
                (B) To request a transcript
                (C) To complain about a decision
                (D) To announce an event
                148. What is indicated about
                Ms. Gouveia?
                A. She is a ninth grader
                B. She has excellent grades
                C. She works at Rivers University
                D. She wrote the letter
                """;
        ReadingQuestionParser.Result r = ReadingQuestionParser.parse(QuestionType.MULTIPLE_CHOICE, text);
        QuestionGroup g = r.group();
        assertEquals(147, r.firstNumber());
        assertEquals("Questions 147-148 refer to the following letter.", g.getInstruction());
        assertEquals(2, g.getQuestions().size());
        ReadingQuestion q1 = g.getQuestions().get(0);
        assertEquals("What is the purpose of the letter?", q1.getPrompt());
        assertEquals(4, q1.getOptions().size());
        assertEquals("A", q1.getOptions().get(0).getKey());
        assertEquals("To recommend a student for admission", q1.getOptions().get(0).getText());
        assertEquals("What is indicated about Ms. Gouveia?", g.getQuestions().get(1).getPrompt());
        assertTrue(q1.getCorrectKeys().isEmpty());
    }

    @Test
    @DisplayName("Trắc nghiệm nhiều đáp án trên cùng một dòng (4 đáp án/dòng và 2 đáp án/dòng cách bằng tab)")
    void multipleChoiceInlineOptionsOnSameLine() {
        String text = """
                Question 31:  On what day can a person see two movies?
                 A. Monday\t     \tB. Friday\t           C. Sunday\t\t   D. Wednesday
                Question 32:  What two movies are the same type?
                 A. Blazing Rules & Digstown\t     \t
                 B. The Bilge and the Brine & Digstown\t\t
                 C. Digstown & Elvis and the Swamp Monster\t\t\t
                 D. Elvis and the Swamp Monster & Blazing Rules
                Question 33: Which movie is the oldest?
                 A. Blazing Rules\t \t\t\t\tB. Elvis and the Swamp Monster
                 C. The Bilge and the Brine\t\t\t\tD. Digstown
                """;
        ReadingQuestionParser.Result r = ReadingQuestionParser.parse(QuestionType.MULTIPLE_CHOICE, text);
        QuestionGroup g = r.group();
        assertEquals(31, r.firstNumber());
        assertEquals(3, g.getQuestions().size());

        ReadingQuestion q31 = g.getQuestions().get(0);
        assertEquals("On what day can a person see two movies?", q31.getPrompt());
        assertEquals(4, q31.getOptions().size());
        assertEquals("Monday", q31.getOptions().get(0).getText());
        assertEquals("Friday", q31.getOptions().get(1).getText());
        assertEquals("Sunday", q31.getOptions().get(2).getText());
        assertEquals("Wednesday", q31.getOptions().get(3).getText());

        ReadingQuestion q32 = g.getQuestions().get(1);
        assertEquals(4, q32.getOptions().size());
        assertEquals("Blazing Rules & Digstown", q32.getOptions().get(0).getText());

        ReadingQuestion q33 = g.getQuestions().get(2);
        assertEquals("Which movie is the oldest?", q33.getPrompt());
        assertEquals(4, q33.getOptions().size());
        assertEquals("Blazing Rules", q33.getOptions().get(0).getText());
        assertEquals("Elvis and the Swamp Monster", q33.getOptions().get(1).getText());
        assertEquals("The Bilge and the Brine", q33.getOptions().get(2).getText());
        assertEquals("Digstown", q33.getOptions().get(3).getText());
    }

    @Test
    @DisplayName("True/False/Not Given: nhận biến thể Yes/No/Not Given")
    void tfng() {
        String text = """
                Do the following statements agree with the views of the writer?
                Write YES, NO or NOT GIVEN.
                1. Ms. Gouveia is a good student.
                2. Rivers University is the best
                university in the state.
                """;
        ReadingQuestionParser.Result r = ReadingQuestionParser.parse(QuestionType.TRUE_FALSE_NOT_GIVEN, text);
        assertEquals(TfngVariant.YNNG, r.group().getVariant());
        assertEquals(2, r.group().getQuestions().size());
        assertEquals("Rivers University is the best university in the state.", r.group().getQuestions().get(1).getPrompt());
    }

    @Test
    @DisplayName("Matching headings: danh sách La Mã, tiêu đề danh sách, câu Paragraph")
    void matchingHeadings() {
        String text = """
                Choose the correct heading for each paragraph from the list below.
                List of Headings
                i. Early achievements
                ii. A difficult decision
                iii. Plans for the future
                iv. Praise from teachers
                14. Paragraph A
                15. Paragraph B
                """;
        ReadingQuestionParser.Result r = ReadingQuestionParser.parse(QuestionType.MATCHING, text);
        QuestionGroup g = r.group();
        assertEquals(MatchingKeyStyle.ROMAN, g.getKeyStyle());
        assertEquals("List of Headings", g.getOptionsTitle());
        assertEquals(4, g.getSharedOptions().size());
        assertEquals("iv", g.getSharedOptions().get(3).getKey());
        assertEquals(2, g.getQuestions().size());
        assertEquals(14, r.firstNumber());
    }

    @Test
    @DisplayName("Matching sentence endings: danh sách chữ cái đứng sau câu hỏi, cho dùng lại")
    void matchingEndingsAfterQuestions() {
        String text = """
                Complete each sentence with the correct ending, A-E. You may use any letter more than once.
                20. Ms. Gouveia
                21. The headmaster
                A. wrote a letter.
                B. applied to a university.
                C. works at Rivers University.
                """;
        QuestionGroup g = ReadingQuestionParser.parse(QuestionType.MATCHING, text).group();
        assertEquals(MatchingKeyStyle.LETTER, g.getKeyStyle());
        assertEquals(2, g.getQuestions().size());
        assertEquals("Ms. Gouveia", g.getQuestions().get(0).getPrompt());
        assertEquals(3, g.getSharedOptions().size());
        assertTrue(g.getAllowReuse());
    }

    @Test
    @DisplayName("Điền từ từng câu: ___ thành [[blank]], đọc giới hạn số từ")
    void gapFillSentences() {
        String text = """
                Complete the sentences below. Write NO MORE THAN TWO WORDS AND/OR A NUMBER for each answer.
                5. The letter was sent on ________.
                6. Ms. Gouveia never received a grade below ______ .
                """;
        QuestionGroup g = ReadingQuestionParser.parse(QuestionType.GAP_FILL, text).group();
        assertEquals(GapFillLayout.SENTENCES, g.getLayout());
        assertEquals(2, g.getWordLimit());
        assertTrue(g.getAllowNumber());
        assertEquals("The letter was sent on [[blank]].", g.getQuestions().get(0).getPrompt());
    }

    @Test
    @DisplayName("Điền từ đoạn văn: các chỗ trống đánh số thành [[1]], [[2]]")
    void gapFillSummary() {
        String text = """
                Complete the summary below.
                Ms. Gouveia entered Sunnyside High as a (8) ________ grader. Her teachers describe her
                as selfless and (9) ________.
                """;
        ReadingQuestionParser.Result r = ReadingQuestionParser.parse(QuestionType.GAP_FILL, text);
        QuestionGroup g = r.group();
        assertEquals(GapFillLayout.SUMMARY, g.getLayout());
        assertEquals(2, g.getQuestions().size());
        assertTrue(g.getContent().contains("[[1]]"));
        assertTrue(g.getContent().contains("[[2]]"));
        assertEquals(8, r.firstNumber());
        assertEquals("Complete the summary below.", g.getInstruction());
    }

    @Test
    @DisplayName("Văn bản không có câu đánh số báo lỗi rõ ràng")
    void noQuestions() {
        assertThrows(IllegalArgumentException.class,
                () -> ReadingQuestionParser.parse(QuestionType.TRUE_FALSE_NOT_GIVEN, "Chỉ có một dòng chữ"));
        assertThrows(IllegalArgumentException.class,
                () -> ReadingQuestionParser.parse(QuestionType.MULTIPLE_CHOICE, "   "));
    }

    @Test
    @DisplayName("Đề chép từ trang web: số câu đứng riêng một dòng, không có dấu chấm, kèm dòng ô trống ____")
    void bareNumbersFromWebPage() {
        String text = """
                Do the following statements agree with the claims of the writer?
                9
                ______
                The children in Ostrowski's study got through the tasks more quickly when the
                equipment they were given was already familiar to them.
                10
                ______
                A child's ability to control their own behaviour is a strong indicator of how successful
                they will later be in their schoolwork.
                11 Observing children during play can assist in the early detection of hearing difficulties.
                12
                3 people in the study were later re-tested.
                """;
        ReadingQuestionParser.Result r = ReadingQuestionParser.parse(QuestionType.TRUE_FALSE_NOT_GIVEN, text);
        QuestionGroup g = r.group();
        assertEquals(9, r.firstNumber());
        assertEquals(4, g.getQuestions().size());
        assertEquals("The children in Ostrowski's study got through the tasks more quickly when the "
                + "equipment they were given was already familiar to them.", g.getQuestions().get(0).getPrompt());
        assertEquals("Observing children during play can assist in the early detection of hearing difficulties.",
                g.getQuestions().get(2).getPrompt());
        // "3 people ..." không phải câu 13 nên được nối vào câu 12
        assertEquals("3 people in the study were later re-tested.", g.getQuestions().get(3).getPrompt());
        assertEquals("Do the following statements agree with the claims of the writer?", g.getInstruction());
    }

    @Test
    @DisplayName("Số câu và đáp án dùng dấu / thay cho dấu chấm: 1/ ..., A/ ...")
    void slashNumbering() {
        String text = """
                1/ What is the purpose of the e-mail?
                A/ To ask about a person's personality
                B/ To recommend a student to a college
                2/ Who is Mr. Roberts?
                A/ A teacher
                B/ A director
                """;
        QuestionGroup g = ReadingQuestionParser.parse(QuestionType.MULTIPLE_CHOICE, text).group();
        assertEquals(2, g.getQuestions().size());
        assertEquals("What is the purpose of the e-mail?", g.getQuestions().get(0).getPrompt());
        assertEquals(2, g.getQuestions().get(1).getOptions().size());
        assertEquals("A director", g.getQuestions().get(1).getOptions().get(1).getText());

        QuestionGroup tf = ReadingQuestionParser.parse(QuestionType.TRUE_FALSE_NOT_GIVEN,
                "14/ The museum opened in 1990.\n(15) Entry is free.\nCâu 16: Visitors may take photos.").group();
        assertEquals(3, tf.getQuestions().size());
        assertEquals("Visitors may take photos.", tf.getQuestions().get(2).getPrompt());
    }

    @Test
    @DisplayName("Nhận diện dòng bắt đầu câu: số không dấu chỉ nhận khi đúng số kế tiếp")
    void questionStartRules() {
        assertNotNull(ReadingQuestionParser.questionStart("9", null));
        assertNotNull(ReadingQuestionParser.questionStart("9 The children", null));
        assertNull(ReadingQuestionParser.questionStart("9 children were", null));
        assertNotNull(ReadingQuestionParser.questionStart("10 children were", 9));
        assertNull(ReadingQuestionParser.questionStart("12 children were", 9));
        assertNull(ReadingQuestionParser.questionStart("1990 was the year", null));
        assertEquals(5, ReadingQuestionParser.questionStart("5) Anything", 1).number());
    }

    @Test
    @DisplayName("Ghép tiêu đề: La Mã viết hoa I., II., IV. không bị nhầm với lựa chọn chữ cái")
    void matchingUpperRoman() {
        String text = """
                List of Headings
                I. The early history
                II. A surprising discovery
                III. Plans for the future
                IV. Why play matters
                V. A new research centre
                14. Paragraph A
                15. Paragraph B
                """;
        QuestionGroup g = ReadingQuestionParser.parse(QuestionType.MATCHING, text).group();
        assertEquals(MatchingKeyStyle.ROMAN, g.getKeyStyle());
        assertEquals(5, g.getSharedOptions().size());
        assertEquals("i", g.getSharedOptions().get(0).getKey());
        assertEquals("The early history", g.getSharedOptions().get(0).getText());
        assertEquals("v", g.getSharedOptions().get(4).getKey());
        assertEquals(2, g.getQuestions().size());
    }

    @Test
    @DisplayName("Ghép tiêu đề chép từ web: danh sách không đánh số dưới List of Headings, có câu ví dụ")
    void matchingPlainListWithExample() {
        String text = """
                Reading Passage 1 has six paragraphs, A-F.
                Choose the correct heading for each paragraph from the list of headings below.
                List of Headings
                The early history
                A surprising discovery
                Plans for the future
                Why play matters
                Example: Paragraph A   iii
                14 Paragraph B
                15 Paragraph C
                """;
        ReadingQuestionParser.Result r = ReadingQuestionParser.parse(QuestionType.MATCHING, text);
        QuestionGroup g = r.group();
        assertEquals(MatchingKeyStyle.ROMAN, g.getKeyStyle());
        assertEquals(4, g.getSharedOptions().size());
        assertEquals("Why play matters", g.getSharedOptions().get(3).getText());
        assertEquals(3, g.getQuestions().size());
        ReadingQuestion example = g.getQuestions().get(0);
        assertEquals(Boolean.TRUE, example.getExample());
        assertEquals("Paragraph A", example.getPrompt());
        assertEquals("iii", example.getCorrectKey());
        assertEquals("Paragraph B", g.getQuestions().get(1).getPrompt());
        assertEquals(14, r.firstNumber());
    }

    @Test
    @DisplayName("Danh sách tiêu đề bị dính thành một dòng (chép từ web), chỉ dán danh sách không có câu")
    void matchingInlineHeadingsOnly() {
        String text = "Drag a heading onto a paragraph, or click a heading and then a box.i. An increasing divergence of attitudes "
                + "towards AI   ii. Reasons why we have more faith in human judgement than in AI    iii. The superiority of AI "
                + "projections over those made by humans   iv. The process by which AI can help us make good decisions    "
                + "v. The advantages of involving users in AI processes   vi. Widespread distrust of an AI innovation   "
                + "vii. Encouraging openness about how AI functions   viii. A surprisingly successful AI application";
        QuestionGroup g = ReadingQuestionParser.parse(QuestionType.MATCHING, text).group();
        assertEquals(MatchingKeyStyle.ROMAN, g.getKeyStyle());
        assertEquals(8, g.getSharedOptions().size());
        assertEquals("An increasing divergence of attitudes towards AI", g.getSharedOptions().get(0).getText());
        assertEquals("A surprisingly successful AI application", g.getSharedOptions().get(7).getText());
        assertTrue(g.getQuestions().isEmpty());
        assertEquals("Drag a heading onto a paragraph, or click a heading and then a box.", g.getInstruction());
        // "i.e." trong câu không bị tách
        assertEquals(1, ReadingQuestionParser.splitInlineLists(java.util.List.of("Some words, i.e. not a list")).size());
    }
}
