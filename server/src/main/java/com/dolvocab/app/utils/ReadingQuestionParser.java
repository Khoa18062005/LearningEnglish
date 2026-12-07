package com.dolvocab.app.utils;

import com.dolvocab.app.entity.ChoiceOption;
import com.dolvocab.app.entity.QuestionGroup;
import com.dolvocab.app.entity.ReadingQuestion;
import com.dolvocab.app.entity.enums.GapFillLayout;
import com.dolvocab.app.entity.enums.MatchingKeyStyle;
import com.dolvocab.app.entity.enums.QuestionType;
import com.dolvocab.app.entity.enums.TfngVariant;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Tách văn bản đề dán vào thành một nhóm câu hỏi (zdocument/reading.md mục 8).
 * Không đoán đáp án đúng; kết quả chỉ để người dùng xem lại và chọn đáp án trước khi lưu.
 */
public final class ReadingQuestionParser {

    /** Nhóm đã tách và số câu đầu tiên đọc được (null nếu văn bản không ghi số) */
    public record Result(QuestionGroup group, Integer firstNumber) {}

    private static final int MAX_LINES = 1000;

    /** Số câu có dấu: "1. ...", "1) ...", "1: ...", "1/ ...", "Question 1: ...", "Câu 1: ..." */
    private static final Pattern QUESTION_LINE =
            Pattern.compile("^\\s*(?:question\\s+|câu\\s+|q\\s*)?(\\d{1,3})\\s*[.):/]\\s*(.*)$", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    /** Số câu trong ngoặc: "(1) ...", "[1] ..." */
    private static final Pattern BRACKET_QUESTION_LINE = Pattern.compile("^\\s*[(\\[](\\d{1,3})[)\\]]\\s*(.*)$");
    /** Số câu không có dấu: "9" đứng riêng một dòng, hoặc "9 The children ..." (đề chép từ trang web) */
    private static final Pattern BARE_QUESTION_LINE = Pattern.compile("^\\s*(\\d{1,3})(?:\\s+(\\S.*))?$");
    /** Dòng chỉ có ô trống để điền đáp án (____, ……, -----) — bỏ qua */
    private static final Pattern BLANK_LINE = Pattern.compile("^[\\s_….\\-–—]{3,}$");
    /** "(A) ...", "A. ...", "A) ...", "A/ ..." — chữ in hoa, bắt buộc có ngoặc hoặc dấu để không nhầm với chữ "A" đầu câu */
    private static final Pattern LETTER_OPTION =
            Pattern.compile("^\\s*(?:\\(([A-Z])\\)|([A-Z])[.)/])\\s+(.+)$");
    /** "i. ...", "(iv) ...", "xii) ...", "ii/ ..." — số La Mã thường */
    private static final Pattern ROMAN_OPTION =
            Pattern.compile("^\\s*\\(?(x{0,2}(?:ix|iv|v?i{0,3}))\\)?[.)/]\\s+(.+)$");
    /** Chỗ trống trong đề: ___, ……, ...., có thể kèm số câu (1) phía trước */
    private static final Pattern BLANK = Pattern.compile("(?:\\(?\\d{1,3}\\)?\\s*)?(?:_{3,}|…{2,}|\\.{4,})");
    private static final Pattern BLANK_ONLY = Pattern.compile("_{3,}|…{2,}|\\.{4,}");
    /** Như ROMAN_OPTION nhưng nhận cả La Mã viết hoa (I., II., IV.) */
    private static final Pattern ROMAN_OPTION_ANY_CASE =
            Pattern.compile("^\\s*\\(?(x{0,2}(?:ix|iv|v?i{0,3}))\\)?[.)/]\\s+(.+)$", Pattern.CASE_INSENSITIVE);
    /** Có ít nhất một dòng La Mã viết hoa nhiều ký tự (II., IV., …) thì coi cả danh sách là La Mã viết hoa, kể cả "I." */
    private static final Pattern UPPER_ROMAN_LINE =
            Pattern.compile("^\\s*\\(?(?:II|III|IV|VI|VII|VIII|IX|XI|XII|XIII|XIV|XV)\\)?[.)/]\\s+.+$");
    /** "Example: Paragraph A   iv" — câu ví dụ của đề ghép */
    private static final Pattern EXAMPLE_LINE = Pattern.compile("^\\s*example\\b[\\s:.\\-–—]*(.*)$", Pattern.CASE_INSENSITIVE);
    private static final Pattern TRAILING_KEY =
            Pattern.compile("^(.*?)[\\s:\\-–—]+\\(?((?:x{0,2}(?:ix|iv|v?i{0,3}))|[A-Z])\\)?\\s*$", Pattern.CASE_INSENSITIVE);
    private static final Pattern LIST_TITLE = Pattern.compile("^\\s*list\\s+of\\b.*", Pattern.CASE_INSENSITIVE);

    private ReadingQuestionParser() {}

    /** Dòng mở đầu một câu hỏi: số câu và phần chữ còn lại trên dòng */
    record QuestionStart(int number, String rest) {}

    /**
     * Nhận diện dòng bắt đầu câu hỏi. {@code last} là số của câu liền trước (null nếu chưa có câu nào).
     * Số không có dấu chỉ được nhận khi đúng số kế tiếp (last + 1), hoặc ở câu đầu tiên khi dòng chỉ có số
     * hay chữ sau số viết hoa — để không nhầm dòng nội dung bắt đầu bằng con số ("3 people ...") là câu mới.
     */
    static QuestionStart questionStart(String line, Integer last) {
        Matcher m = QUESTION_LINE.matcher(line);
        if (m.matches()) return new QuestionStart(Integer.parseInt(m.group(1)), m.group(2).strip());
        m = BRACKET_QUESTION_LINE.matcher(line);
        if (m.matches()) return new QuestionStart(Integer.parseInt(m.group(1)), m.group(2).strip());
        m = BARE_QUESTION_LINE.matcher(line);
        if (m.matches()) {
            int n = Integer.parseInt(m.group(1));
            String rest = m.group(2) == null ? "" : m.group(2).strip();
            boolean accept = last != null
                    ? n == last + 1
                    : rest.isEmpty() || Character.isUpperCase(rest.codePointAt(0)) || rest.startsWith("\"") || rest.startsWith("“");
            if (accept) return new QuestionStart(n, rest);
        }
        return null;
    }

    /** Ký hiệu lựa chọn đứng giữa dòng: "… box.i. An increasing … ii. Reasons …" (đề chép từ web bị dính thành một dòng) */
    private static final Pattern INLINE_ROMAN = Pattern.compile("(?<![A-Za-z])(x{0,2}(?:ix|iv|v?i{0,3}))[.)]\\s+");
    private static final Pattern INLINE_UPPER_ROMAN = Pattern.compile("(?<![A-Za-z])(X{0,2}(?:IX|IV|V?I{0,3}))[.)]\\s+");
    private static final Pattern INLINE_LETTER = Pattern.compile("(?<![A-Za-z])([A-Z])[.)]\\s+");
    /** Đáp án trắc nghiệm nối tiếp nhau trên cùng một dòng (phân cách bằng khoảng trắng hoặc tab): "...  B. Friday", "...  (B) Friday" */
    private static final Pattern INLINE_CHOICE_OPTION = Pattern.compile("\\s+(?:\\(([A-Z])\\)|([A-Z])[.)/])\\s+");

    /**
     * Tách các đáp án trắc nghiệm nằm chung trên 1 dòng (cả 4 đáp án A-D trên 1 dòng, hoặc 2 đáp án/dòng như A-B rồi C-D).
     * Chỉ cắt khi dòng bắt đầu bằng ký hiệu đáp án và các ký hiệu kế tiếp chạy liên tục (B sau A, D sau C...) có khoảng trắng bao quanh.
     */
    static List<String> splitInlineChoiceOptions(List<String> lines) {
        List<String> out = new ArrayList<>();
        for (String line : lines) {
            Matcher head = LETTER_OPTION.matcher(line);
            if (head.matches()) {
                String startLetter = head.group(1) != null ? head.group(1) : head.group(2);
                char expected = (char) (startLetter.charAt(0) + 1);
                List<Integer> cuts = new ArrayList<>();
                Matcher m = INLINE_CHOICE_OPTION.matcher(line);
                while (m.find()) {
                    String found = m.group(1) != null ? m.group(1) : m.group(2);
                    if (found != null && found.length() == 1 && found.charAt(0) == expected) {
                        cuts.add(m.start());
                        expected++;
                    }
                }
                if (!cuts.isEmpty()) {
                    int start = 0;
                    for (int cut : cuts) {
                        String part = line.substring(start, cut).strip();
                        if (!part.isEmpty()) out.add(part);
                        start = cut;
                    }
                    String rest = line.substring(start).strip();
                    if (!rest.isEmpty()) out.add(rest);
                    continue;
                }
                out.add(line);
                continue;
            }
            // Nếu đề và đáp án A-D dính chung trên cùng một dòng (vd: "31. ...? A. ... B. ... C. ... D. ...")
            out.addAll(splitInlineLists(List.of(line)));
        }
        return out;
    }

    /**
     * Tách danh sách lựa chọn bị dính trên một dòng thành nhiều dòng. Chỉ tách khi ký hiệu chạy liên tiếp từ đầu
     * (i, ii, iii… hoặc A, B, C…) và có ít nhất 3 mục, để không cắt nhầm chữ trong câu như "i.e." hay "Mr. A. Smith".
     */
    static List<String> splitInlineLists(List<String> lines) {
        List<String> out = new ArrayList<>();
        for (String line : lines) {
            List<Integer> cuts = sequentialCuts(line, INLINE_ROMAN, MatchingKeyStyle.ROMAN, false);
            if (cuts.isEmpty()) cuts = sequentialCuts(line, INLINE_UPPER_ROMAN, MatchingKeyStyle.ROMAN, true);
            if (cuts.isEmpty()) cuts = sequentialCuts(line, INLINE_LETTER, MatchingKeyStyle.LETTER, false);
            if (cuts.isEmpty()) {
                out.add(line);
                continue;
            }
            int start = 0;
            for (int cut : cuts) {
                String part = line.substring(start, cut).strip();
                if (!part.isEmpty()) out.add(part);
                start = cut;
            }
            String rest = line.substring(start).strip();
            if (!rest.isEmpty()) out.add(rest);
        }
        return out;
    }

    private static List<Integer> sequentialCuts(String line, Pattern pattern, MatchingKeyStyle style, boolean upper) {
        List<Integer> cuts = new ArrayList<>();
        Matcher m = pattern.matcher(line);
        int expected = 0;
        while (m.find()) {
            if (m.group(1).isEmpty()) continue;
            String want = ReadingQuestionValidator.keyAt(expected, style);
            if (upper) want = want.toUpperCase(Locale.ROOT);
            if (m.group(1).equals(want)) {
                cuts.add(m.start());
                expected++;
            }
        }
        // Một dòng đã đúng dạng "i. …" (chỉ một mục, ở đầu dòng) thì không cần tách
        return cuts.size() >= 3 ? cuts : new ArrayList<>();
    }

    private static boolean isBlankLine(String line) {
        return BLANK_LINE.matcher(line).matches();
    }

    public static Result parse(QuestionType type, String text) {
        if (text == null || text.isBlank()) {
            throw new IllegalArgumentException("Vui lòng dán nội dung câu hỏi.");
        }
        List<String> lines = new ArrayList<>();
        for (String raw : text.replace("\r\n", "\n").replace('\r', '\n').split("\n")) {
            String line = raw.replace(' ', ' ').strip();
            if (!line.isEmpty()) lines.add(line);
            if (lines.size() > MAX_LINES) break;
        }
        Result result = switch (type) {
            case MULTIPLE_CHOICE -> parseMultipleChoice(splitInlineChoiceOptions(lines));
            case TRUE_FALSE_NOT_GIVEN -> parseTfng(lines);
            case GAP_FILL -> parseGapFill(lines);
            case MATCHING -> parseMatching(splitInlineLists(lines));
        };
        // Ghép đáp án: dán riêng danh sách lựa chọn (chưa có câu) vẫn hợp lệ — client giữ các câu đang có
        boolean optionsOnly = type == QuestionType.MATCHING && !result.group().getSharedOptions().isEmpty();
        if (result.group().getQuestions().isEmpty() && !optionsOnly) {
            throw new IllegalArgumentException(
                    "Không tách được câu hỏi nào. Kiểm tra mỗi câu bắt đầu bằng số thứ tự, ví dụ \"1. ...\".");
        }
        return result;
    }

    // ==================== TRẮC NGHIỆM ====================

    private static Result parseMultipleChoice(List<String> lines) {
        QuestionGroup group = QuestionGroup.builder().type(QuestionType.MULTIPLE_CHOICE).choiceCount(1).build();
        StringBuilder instruction = new StringBuilder();
        Integer firstNumber = null;
        ReadingQuestion current = null;
        StringBuilder prompt = null;
        ChoiceOption lastOption = null;

        Integer last = null;
        for (String line : lines) {
            if (isBlankLine(line)) continue;
            QuestionStart q = questionStart(line, last);
            Matcher o = LETTER_OPTION.matcher(line);
            if (current != null && o.matches()) {
                String text = o.group(3).strip();
                lastOption = ChoiceOption.builder().text(text).build();
                current.getOptions().add(lastOption);
            } else if (q != null && (current == null || !current.getOptions().isEmpty() || prompt.length() == 0)) {
                if (current != null) finishMc(group, current, prompt);
                if (firstNumber == null) firstNumber = q.number();
                last = q.number();
                current = ReadingQuestion.builder().build();
                prompt = new StringBuilder(q.rest());
                lastOption = null;
            } else if (current == null) {
                append(instruction, line);
            } else if (lastOption != null) {
                lastOption.setText(lastOption.getText() + " " + line);
            } else {
                append(prompt, line);
            }
        }
        if (current != null) finishMc(group, current, prompt);
        group.setInstruction(emptyToNull(instruction));
        return new Result(group, firstNumber);
    }

    private static void finishMc(QuestionGroup group, ReadingQuestion question, StringBuilder prompt) {
        question.setPrompt(emptyToNull(prompt));
        for (int i = 0; i < question.getOptions().size(); i++) {
            question.getOptions().get(i).setKey(ReadingQuestionValidator.keyAt(i, MatchingKeyStyle.LETTER));
        }
        group.getQuestions().add(question);
    }

    // ==================== TRUE / FALSE / NOT GIVEN ====================

    private static Result parseTfng(List<String> lines) {
        QuestionGroup group = QuestionGroup.builder().type(QuestionType.TRUE_FALSE_NOT_GIVEN).build();
        boolean yesNo = lines.stream().anyMatch(l -> l.toUpperCase(Locale.ROOT).matches(".*\\bYES\\b.*\\bNO\\b.*"));
        group.setVariant(yesNo ? TfngVariant.YNNG : TfngVariant.TFNG);
        StringBuilder instruction = new StringBuilder();
        Integer firstNumber = null;
        StringBuilder prompt = null;
        Integer last = null;
        for (String line : lines) {
            if (isBlankLine(line)) continue;
            QuestionStart q = questionStart(line, last);
            if (q != null) {
                if (prompt != null) addSimple(group, prompt);
                if (firstNumber == null) firstNumber = q.number();
                last = q.number();
                prompt = new StringBuilder(q.rest());
            } else if (prompt == null) {
                append(instruction, line);
            } else {
                append(prompt, line);
            }
        }
        if (prompt != null) addSimple(group, prompt);
        group.setInstruction(emptyToNull(instruction));
        return new Result(group, firstNumber);
    }

    // ==================== ĐIỀN TỪ ====================

    private static Result parseGapFill(List<String> lines) {
        QuestionGroup group = QuestionGroup.builder().type(QuestionType.GAP_FILL).allowNumber(false).build();
        StringBuilder instruction = new StringBuilder();
        Integer firstNumber = null;
        StringBuilder prompt = null;
        boolean anyNumbered = lines.stream().anyMatch(l -> questionStart(l, null) != null);

        String joined = String.join(" ", lines).toUpperCase(Locale.ROOT);
        Matcher limit = Pattern.compile("NO MORE THAN (ONE|TWO|THREE|FOUR|FIVE|\\d)\\s+WORDS?").matcher(joined);
        if (limit.find()) group.setWordLimit(wordNumber(limit.group(1)));
        if (joined.contains("AND/OR A NUMBER") || joined.contains("AND / OR A NUMBER")) group.setAllowNumber(true);

        if (!anyNumbered) {
            // Đoạn văn chung có nhiều chỗ trống (summary/note completion)
            group.setLayout(GapFillLayout.SUMMARY);
            List<String> contentLines = new ArrayList<>();
            for (String line : lines) {
                if (BLANK_ONLY.matcher(line).find()) contentLines.add(line);
                else if (contentLines.isEmpty()) append(instruction, line);
                else contentLines.add(line);
            }
            StringBuilder content = new StringBuilder();
            Matcher m = BLANK.matcher(String.join("\n", contentLines));
            int n = 0;
            while (m.find()) {
                n++;
                m.appendReplacement(content, Matcher.quoteReplacement("[[" + n + "]]"));
                group.getQuestions().add(ReadingQuestion.builder().build());
            }
            m.appendTail(content);
            group.setContent(n > 0 ? content.toString() : null);
            group.setInstruction(emptyToNull(instruction));
            Matcher firstNum = Pattern.compile("\\(?(\\d{1,3})\\)?\\s*(?:_{3,}|…{2,}|\\.{4,})").matcher(String.join(" ", contentLines));
            if (firstNum.find()) firstNumber = Integer.parseInt(firstNum.group(1));
            return new Result(group, firstNumber);
        }

        group.setLayout(GapFillLayout.SENTENCES);
        Integer last = null;
        for (String line : lines) {
            // Dòng chỉ có ô trống (đáp án điền sau câu) — bỏ qua, ô nhập tự nằm sau câu hỏi
            if (isBlankLine(line)) continue;
            QuestionStart q = questionStart(line, last);
            if (q != null) {
                if (prompt != null) addGap(group, prompt);
                if (firstNumber == null) firstNumber = q.number();
                last = q.number();
                prompt = new StringBuilder(q.rest());
            } else if (prompt == null) {
                append(instruction, line);
            } else {
                append(prompt, line);
            }
        }
        if (prompt != null) addGap(group, prompt);
        group.setInstruction(emptyToNull(instruction));
        return new Result(group, firstNumber);
    }

    private static void addGap(QuestionGroup group, StringBuilder prompt) {
        // Chỗ trống đầu tiên thành [[blank]], các chỗ trống sau (nếu có) giữ dạng chữ "…" để không vi phạm "1 chỗ trống / câu"
        Matcher m = BLANK_ONLY.matcher(prompt.toString());
        StringBuilder out = new StringBuilder();
        boolean first = true;
        while (m.find()) {
            m.appendReplacement(out, Matcher.quoteReplacement(first ? ReadingQuestionValidator.BLANK_TOKEN : "…"));
            first = false;
        }
        m.appendTail(out);
        group.getQuestions().add(ReadingQuestion.builder().prompt(emptyToNull(out)).build());
    }

    // ==================== GHÉP ĐÁP ÁN ====================

    private static Result parseMatching(List<String> lines) {
        QuestionGroup group = QuestionGroup.builder().type(QuestionType.MATCHING).allowReuse(false).build();
        StringBuilder instruction = new StringBuilder();
        Integer firstNumber = null;
        StringBuilder prompt = null;
        ChoiceOption lastOption = null;
        MatchingKeyStyle style = null;
        String optionsTitle = null;
        // Danh sách không đánh số ngay dưới "List of …" (đề chép từ trang web): mỗi dòng là một lựa chọn
        boolean inPlainList = false;
        boolean upperRoman = lines.stream().anyMatch(l -> UPPER_ROMAN_LINE.matcher(l).matches());
        Pattern romanPattern = upperRoman ? ROMAN_OPTION_ANY_CASE : ROMAN_OPTION;
        Integer last = null;
        List<ExampleLine> exampleLines = new ArrayList<>();

        for (String line : lines) {
            if (isBlankLine(line)) continue;
            Matcher ex = EXAMPLE_LINE.matcher(line);
            if (ex.matches()) {
                if (prompt != null) addSimple(group, prompt);
                prompt = null;
                lastOption = null;
                inPlainList = false;
                exampleLines.add(ExampleLine.of(ex.group(1).strip()));
                continue;
            }
            QuestionStart q = questionStart(line, last);
            Matcher roman = romanPattern.matcher(line);
            Matcher letter = LETTER_OPTION.matcher(line);
            if (q != null) {
                if (prompt != null) addSimple(group, prompt);
                if (firstNumber == null) firstNumber = q.number();
                last = q.number();
                prompt = new StringBuilder(q.rest());
                lastOption = null;
                inPlainList = false;
            } else if (style != MatchingKeyStyle.LETTER && roman.matches() && !roman.group(1).isEmpty()) {
                // Danh sách lựa chọn có thể đứng trước hoặc sau các câu hỏi (matching sentence endings)
                if (prompt != null) addSimple(group, prompt);
                prompt = null;
                inPlainList = false;
                style = MatchingKeyStyle.ROMAN;
                lastOption = ChoiceOption.builder().text(roman.group(2).strip()).build();
                group.getSharedOptions().add(lastOption);
            } else if (style != MatchingKeyStyle.ROMAN && letter.matches()) {
                if (prompt != null) addSimple(group, prompt);
                prompt = null;
                inPlainList = false;
                style = MatchingKeyStyle.LETTER;
                lastOption = ChoiceOption.builder().text(letter.group(3).strip()).build();
                group.getSharedOptions().add(lastOption);
            } else if (optionsTitle == null && LIST_TITLE.matcher(line).matches()) {
                if (prompt != null) addSimple(group, prompt);
                prompt = null;
                lastOption = null;
                optionsTitle = line;
                inPlainList = group.getSharedOptions().isEmpty();
            } else if (inPlainList && prompt == null) {
                if (style == null) {
                    style = optionsTitle.toLowerCase(Locale.ROOT).contains("heading") ? MatchingKeyStyle.ROMAN : MatchingKeyStyle.LETTER;
                }
                group.getSharedOptions().add(ChoiceOption.builder().text(line).build());
            } else if (prompt != null) {
                append(prompt, line);
            } else if (lastOption != null) {
                lastOption.setText(lastOption.getText() + " " + line);
            } else {
                append(instruction, line);
            }
        }
        if (prompt != null) addSimple(group, prompt);
        MatchingKeyStyle finalStyle = style == null ? MatchingKeyStyle.LETTER : style;
        group.setKeyStyle(finalStyle);
        group.setOptionsTitle(optionsTitle);
        for (int i = 0; i < group.getSharedOptions().size() && i < ReadingQuestionValidator.MAX_SHARED_OPTIONS; i++) {
            group.getSharedOptions().get(i).setKey(ReadingQuestionValidator.keyAt(i, finalStyle));
        }
        if (group.getSharedOptions().size() > ReadingQuestionValidator.MAX_SHARED_OPTIONS) {
            group.setSharedOptions(new ArrayList<>(group.getSharedOptions().subList(0, ReadingQuestionValidator.MAX_SHARED_OPTIONS)));
        }
        // Câu ví dụ: đáp án chuẩn hóa theo kiểu ký hiệu; không có trong danh sách thì giữ nguyên dòng làm đề bài,
        // để thành câu thường cho người dùng tự chọn. Câu ví dụ đứng đầu nhóm như trong đề.
        if (!exampleLines.isEmpty()) {
            List<ReadingQuestion> all = new ArrayList<>();
            for (ExampleLine e : exampleLines) {
                String norm = e.key() == null ? null
                        : finalStyle == MatchingKeyStyle.ROMAN ? e.key().toLowerCase(Locale.ROOT) : e.key().toUpperCase(Locale.ROOT);
                boolean exists = norm != null && group.getSharedOptions().stream().anyMatch(o -> norm.equals(o.getKey()));
                all.add(exists
                        ? ReadingQuestion.builder().prompt(e.prompt()).correctKey(norm).example(Boolean.TRUE).build()
                        : ReadingQuestion.builder().prompt(e.full().isEmpty() ? null : e.full()).build());
            }
            all.addAll(group.getQuestions());
            group.setQuestions(all);
        }
        String upper = String.join(" ", lines).toUpperCase(Locale.ROOT);
        if (upper.contains("MORE THAN ONCE")) group.setAllowReuse(true);
        group.setInstruction(emptyToNull(instruction));
        return new Result(group, firstNumber);
    }

    /** Dòng "Example: Paragraph A   iv": đề bài "Paragraph A", đáp án "iv" (nếu đọc được) */
    private record ExampleLine(String full, String prompt, String key) {
        static ExampleLine of(String text) {
            Matcher m = TRAILING_KEY.matcher(text);
            if (m.matches() && !m.group(1).isBlank() && !m.group(2).isEmpty()) {
                return new ExampleLine(text, m.group(1).strip(), m.group(2));
            }
            return new ExampleLine(text, text, null);
        }
    }

    // ==================== TIỆN ÍCH ====================

    private static void addSimple(QuestionGroup group, StringBuilder prompt) {
        group.getQuestions().add(ReadingQuestion.builder().prompt(emptyToNull(prompt)).build());
    }

    private static void append(StringBuilder sb, String line) {
        if (sb.length() > 0) sb.append(' ');
        sb.append(line);
    }

    private static String emptyToNull(StringBuilder sb) {
        String s = sb.toString().strip();
        return s.isEmpty() ? null : s;
    }

    private static Integer wordNumber(String token) {
        return switch (token) {
            case "ONE" -> 1;
            case "TWO" -> 2;
            case "THREE" -> 3;
            case "FOUR" -> 4;
            case "FIVE" -> 5;
            default -> Integer.parseInt(token);
        };
    }
}
