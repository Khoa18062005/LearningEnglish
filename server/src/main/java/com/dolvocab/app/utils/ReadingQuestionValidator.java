package com.dolvocab.app.utils;

import com.dolvocab.app.dto.request.ChoiceOptionRequest;
import com.dolvocab.app.dto.request.QuestionGroupRequest;
import com.dolvocab.app.dto.request.ReadingQuestionRequest;
import com.dolvocab.app.entity.ChoiceOption;
import com.dolvocab.app.entity.QuestionGroup;
import com.dolvocab.app.entity.ReadingQuestion;
import com.dolvocab.app.entity.enums.GapFillLayout;
import com.dolvocab.app.entity.enums.MatchingKeyStyle;
import com.dolvocab.app.entity.enums.QuestionType;
import com.dolvocab.app.entity.enums.TfngVariant;
import org.bson.types.ObjectId;

import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Chuyển bộ câu hỏi từ request sang entity (chuẩn hóa, sinh id/ký hiệu) và kiểm tra quy tắc nghiệp vụ
 * theo zdocument/reading.md mục 4 và 6.2. Lỗi ném IllegalArgumentException (map sang 400) có chỉ rõ nhóm/câu.
 */
public final class ReadingQuestionValidator {

    public static final int MAX_GROUPS = 20;
    public static final int MAX_QUESTIONS_PER_GROUP = 40;
    public static final int MIN_OPTIONS = 2;
    public static final int MAX_MC_OPTIONS = 10;
    public static final int MAX_SHARED_OPTIONS = 26;
    public static final int MAX_ACCEPTED_ANSWERS = 10;
    public static final int MAX_WORD_LIMIT = 10;

    public static final String BLANK_TOKEN = "[[blank]]";
    private static final Pattern SUMMARY_BLANK = Pattern.compile("\\[\\[(\\d+)]]");
    private static final Set<String> TFNG_VALUES = Set.of("TRUE", "FALSE", "NOT_GIVEN");

    private static final String[] ROMAN = {
            "i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x",
            "xi", "xii", "xiii", "xiv", "xv", "xvi", "xvii", "xviii", "xix", "xx",
            "xxi", "xxii", "xxiii", "xxiv", "xxv", "xxvi"
    };

    private ReadingQuestionValidator() {}

    /** Trả về ký hiệu thứ index (0-based): i, ii, iii... với ROMAN; A, B, C... với kiểu còn lại */
    public static String keyAt(int index, MatchingKeyStyle style) {
        if (style == MatchingKeyStyle.ROMAN) return ROMAN[index];
        return String.valueOf((char) ('A' + index));
    }

    // ==================== REQUEST -> ENTITY ====================

    public static List<QuestionGroup> toEntities(List<QuestionGroupRequest> requests) {
        if (requests == null) return new ArrayList<>();
        if (requests.size() > MAX_GROUPS) {
            throw new IllegalArgumentException("Mỗi bài đọc tối đa " + MAX_GROUPS + " nhóm câu hỏi.");
        }
        List<QuestionGroup> groups = new ArrayList<>();
        for (int g = 0; g < requests.size(); g++) {
            groups.add(toEntity(requests.get(g), g + 1));
        }
        // Lưu bộ câu hỏi: cho phép câu chưa có đáp án đúng (đang soạn dở)
        validate(groups, false);
        return groups;
    }

    private static QuestionGroup toEntity(QuestionGroupRequest req, int groupNo) {
        if (req == null) throw error(groupNo, null, "dữ liệu nhóm trống.");
        QuestionType type = parseEnum(QuestionType.class, req.getType(), null);
        if (type == null) throw error(groupNo, null, "dạng câu hỏi không hợp lệ.");

        QuestionGroup group = QuestionGroup.builder()
                .id(validIdOrNew(req.getId()))
                .type(type)
                .title(trimToNull(req.getTitle()))
                .instruction(trimToNull(req.getInstruction()))
                .build();

        List<ReadingQuestionRequest> qReqs = req.getQuestions() == null ? List.of() : req.getQuestions();
        List<ReadingQuestion> questions = new ArrayList<>();

        switch (type) {
            case MULTIPLE_CHOICE -> {
                group.setChoiceCount(req.getChoiceCount() == null ? 1 : req.getChoiceCount());
                for (ReadingQuestionRequest q : qReqs) {
                    ReadingQuestion question = baseQuestion(q, groupNo, questions.size() + 1);
                    // Sinh lại ký hiệu A, B, C... theo thứ tự; ánh xạ đáp án đúng theo ký hiệu client gửi
                    List<ChoiceOptionRequest> opts = q.getOptions() == null ? List.of() : q.getOptions();
                    Map<String, String> keyMap = new HashMap<>();
                    List<ChoiceOption> options = new ArrayList<>();
                    for (int i = 0; i < opts.size() && i < 26; i++) {
                        ChoiceOptionRequest o = opts.get(i);
                        String newKey = keyAt(i, MatchingKeyStyle.LETTER);
                        if (o != null && o.getKey() != null) keyMap.put(o.getKey().trim().toUpperCase(), newKey);
                        options.add(ChoiceOption.builder().key(newKey).text(o == null ? null : trimToNull(o.getText())).build());
                    }
                    if (opts.size() > MAX_MC_OPTIONS) {
                        throw error(groupNo, questions.size() + 1, "tối đa " + MAX_MC_OPTIONS + " đáp án.");
                    }
                    question.setOptions(options);
                    List<String> correct = new ArrayList<>();
                    if (q.getCorrectKeys() != null) {
                        for (String k : q.getCorrectKeys()) {
                            if (k == null) continue;
                            String mapped = keyMap.getOrDefault(k.trim().toUpperCase(), k.trim().toUpperCase());
                            if (!correct.contains(mapped)) correct.add(mapped);
                        }
                    }
                    question.setCorrectKeys(correct);
                    questions.add(question);
                }
            }
            case GAP_FILL -> {
                GapFillLayout layout = Objects.requireNonNullElse(
                        parseEnum(GapFillLayout.class, req.getLayout(), GapFillLayout.SENTENCES), GapFillLayout.SENTENCES);
                group.setLayout(layout);
                group.setWordLimit(req.getWordLimit());
                group.setAllowNumber(Boolean.TRUE.equals(req.getAllowNumber()));
                group.setContent(layout == GapFillLayout.SUMMARY ? trimToNull(req.getContent()) : null);
                for (ReadingQuestionRequest q : qReqs) {
                    ReadingQuestion question = baseQuestion(q, groupNo, questions.size() + 1);
                    List<String> accepted = new ArrayList<>();
                    if (q.getAcceptedAnswers() != null) {
                        for (String a : q.getAcceptedAnswers()) {
                            String t = trimToNull(a);
                            if (t != null && accepted.stream().noneMatch(x -> x.equalsIgnoreCase(t))) accepted.add(t);
                        }
                    }
                    question.setAcceptedAnswers(accepted);
                    questions.add(question);
                }
            }
            case MATCHING -> {
                MatchingKeyStyle style = Objects.requireNonNullElse(
                        parseEnum(MatchingKeyStyle.class, req.getKeyStyle(), MatchingKeyStyle.LETTER), MatchingKeyStyle.LETTER);
                group.setKeyStyle(style);
                group.setOptionsTitle(trimToNull(req.getOptionsTitle()));
                group.setAllowReuse(Boolean.TRUE.equals(req.getAllowReuse()));
                List<ChoiceOptionRequest> opts = req.getSharedOptions() == null ? List.of() : req.getSharedOptions();
                if (opts.size() > MAX_SHARED_OPTIONS) {
                    throw error(groupNo, null, "tối đa " + MAX_SHARED_OPTIONS + " lựa chọn.");
                }
                Map<String, String> keyMap = new HashMap<>();
                List<ChoiceOption> shared = new ArrayList<>();
                for (int i = 0; i < opts.size(); i++) {
                    ChoiceOptionRequest o = opts.get(i);
                    String newKey = keyAt(i, style);
                    if (o != null && o.getKey() != null) keyMap.put(o.getKey().trim().toLowerCase(), newKey);
                    shared.add(ChoiceOption.builder().key(newKey).text(o == null ? null : trimToNull(o.getText())).build());
                }
                group.setSharedOptions(shared);
                for (ReadingQuestionRequest q : qReqs) {
                    ReadingQuestion question = baseQuestion(q, groupNo, questions.size() + 1);
                    String ck = trimToNull(q.getCorrectKey());
                    question.setCorrectKey(ck == null ? null : keyMap.getOrDefault(ck.toLowerCase(), ck));
                    question.setExample(Boolean.TRUE.equals(q.getExample()) ? Boolean.TRUE : null);
                    questions.add(question);
                }
            }
            case TRUE_FALSE_NOT_GIVEN -> {
                group.setVariant(Objects.requireNonNullElse(
                        parseEnum(TfngVariant.class, req.getVariant(), TfngVariant.TFNG), TfngVariant.TFNG));
                for (ReadingQuestionRequest q : qReqs) {
                    ReadingQuestion question = baseQuestion(q, groupNo, questions.size() + 1);
                    String v = trimToNull(q.getCorrectValue());
                    if (v != null) {
                        v = v.toUpperCase().replace(' ', '_');
                        if (v.equals("YES")) v = "TRUE";
                        if (v.equals("NO")) v = "FALSE";
                    }
                    question.setCorrectValue(v);
                    questions.add(question);
                }
            }
        }
        group.setQuestions(questions);
        return group;
    }

    private static ReadingQuestion baseQuestion(ReadingQuestionRequest q, int groupNo, int questionNo) {
        if (q == null) throw error(groupNo, questionNo, "dữ liệu câu hỏi trống.");
        return ReadingQuestion.builder()
                .id(validIdOrNew(q.getId()))
                .prompt(trimToNull(q.getPrompt()))
                .explanation(trimToNull(q.getExplanation()))
                .evidenceQuote(trimToNull(q.getEvidenceQuote()))
                .build();
    }

    // ==================== KIỂM TRA (dùng cả khi lưu lẫn khi tạo mã chia sẻ) ====================

    /** Kiểm tra đầy đủ, bắt buộc mọi câu có đáp án đúng (dùng khi tạo mã chia sẻ) */
    public static void validate(List<QuestionGroup> groups) {
        validate(groups, true);
    }

    /**
     * Kiểm tra toàn bộ quy tắc nghiệp vụ trên entity; hợp lệ thì không làm gì.
     * {@code requireAnswers = false}: câu chưa có đáp án đúng vẫn hợp lệ (người dùng soạn đề trước, chọn đáp án sau);
     * đáp án đã nhập thì vẫn phải đúng quy tắc.
     */
    public static void validate(List<QuestionGroup> groups, boolean requireAnswers) {
        if (groups == null) return;
        if (groups.size() > MAX_GROUPS) {
            throw new IllegalArgumentException("Mỗi bài đọc tối đa " + MAX_GROUPS + " nhóm câu hỏi.");
        }
        for (int g = 0; g < groups.size(); g++) {
            validateGroup(groups.get(g), g + 1, requireAnswers);
        }
    }

    private static void validateGroup(QuestionGroup group, int groupNo, boolean requireAnswers) {
        if (group == null || group.getType() == null) throw error(groupNo, null, "dạng câu hỏi không hợp lệ.");
        List<ReadingQuestion> questions = group.getQuestions() == null ? List.of() : group.getQuestions();
        if (questions.isEmpty()) throw error(groupNo, null, "cần ít nhất 1 câu hỏi.");
        if (questions.size() > MAX_QUESTIONS_PER_GROUP) {
            throw error(groupNo, null, "tối đa " + MAX_QUESTIONS_PER_GROUP + " câu hỏi.");
        }

        switch (group.getType()) {
            case MULTIPLE_CHOICE -> {
                int choiceCount = group.getChoiceCount() == null ? 1 : group.getChoiceCount();
                for (int i = 0; i < questions.size(); i++) {
                    ReadingQuestion q = questions.get(i);
                    requirePrompt(q, groupNo, i + 1);
                    List<ChoiceOption> options = q.getOptions() == null ? List.of() : q.getOptions();
                    if (options.size() < MIN_OPTIONS || options.size() > MAX_MC_OPTIONS) {
                        throw error(groupNo, i + 1, "cần từ " + MIN_OPTIONS + " đến " + MAX_MC_OPTIONS + " đáp án.");
                    }
                    Set<String> keys = new HashSet<>();
                    for (ChoiceOption o : options) {
                        if (o.getText() == null || o.getText().isBlank()) {
                            throw error(groupNo, i + 1, "đáp án " + o.getKey() + " chưa có nội dung.");
                        }
                        keys.add(o.getKey());
                    }
                    if (choiceCount < 1 || choiceCount >= options.size()) {
                        throw error(groupNo, i + 1, "số đáp án cần chọn phải từ 1 đến " + (options.size() - 1) + ".");
                    }
                    List<String> correct = q.getCorrectKeys() == null ? List.of() : q.getCorrectKeys();
                    if (correct.isEmpty() && !requireAnswers) continue;
                    if (correct.size() != choiceCount || new HashSet<>(correct).size() != correct.size()) {
                        throw error(groupNo, i + 1, "cần chọn đúng " + choiceCount + " đáp án đúng.");
                    }
                    for (String k : correct) {
                        if (!keys.contains(k)) {
                            throw error(groupNo, i + 1, "đáp án đúng phải là một trong " + String.join(", ", keys.stream().sorted().toList()) + ".");
                        }
                    }
                }
            }
            case GAP_FILL -> {
                Integer limit = group.getWordLimit();
                if (limit != null && (limit < 1 || limit > MAX_WORD_LIMIT)) {
                    throw error(groupNo, null, "số từ tối đa phải từ 1 đến " + MAX_WORD_LIMIT + ".");
                }
                boolean summary = group.getLayout() == GapFillLayout.SUMMARY;
                if (summary) {
                    String content = group.getContent();
                    if (content == null || content.isBlank()) {
                        throw error(groupNo, null, "đoạn văn có chỗ trống không được để trống.");
                    }
                    List<Integer> found = new ArrayList<>();
                    Matcher m = SUMMARY_BLANK.matcher(content);
                    while (m.find()) found.add(Integer.parseInt(m.group(1)));
                    List<Integer> expected = new ArrayList<>();
                    for (int n = 1; n <= questions.size(); n++) expected.add(n);
                    List<Integer> sorted = new ArrayList<>(found);
                    Collections.sort(sorted);
                    if (!sorted.equals(expected)) {
                        throw error(groupNo, null, "đoạn văn phải có đúng các chỗ trống [[1]] đến [[" + questions.size()
                                + "]], mỗi chỗ một lần (đang có " + found.size() + " chỗ trống cho " + questions.size() + " câu).");
                    }
                }
                for (int i = 0; i < questions.size(); i++) {
                    ReadingQuestion q = questions.get(i);
                    if (!summary) {
                        requirePrompt(q, groupNo, i + 1);
                        if (countOccurrences(q.getPrompt(), BLANK_TOKEN) > 1) {
                            throw error(groupNo, i + 1, "mỗi câu chỉ có tối đa 1 chỗ trống " + BLANK_TOKEN + ".");
                        }
                    }
                    List<String> accepted = q.getAcceptedAnswers() == null ? List.of() : q.getAcceptedAnswers();
                    if (accepted.isEmpty() && !requireAnswers) continue;
                    if (accepted.isEmpty() || accepted.size() > MAX_ACCEPTED_ANSWERS) {
                        throw error(groupNo, i + 1, "cần từ 1 đến " + MAX_ACCEPTED_ANSWERS + " đáp án được chấp nhận.");
                    }
                    for (String a : accepted) {
                        if (a == null || a.isBlank()) throw error(groupNo, i + 1, "đáp án được chấp nhận không được để trống.");
                    }
                }
            }
            case MATCHING -> {
                List<ChoiceOption> shared = group.getSharedOptions() == null ? List.of() : group.getSharedOptions();
                if (shared.size() < MIN_OPTIONS || shared.size() > MAX_SHARED_OPTIONS) {
                    throw error(groupNo, null, "danh sách lựa chọn cần từ " + MIN_OPTIONS + " đến " + MAX_SHARED_OPTIONS + " mục.");
                }
                Set<String> keys = new HashSet<>();
                for (ChoiceOption o : shared) {
                    if (o.getText() == null || o.getText().isBlank()) {
                        throw error(groupNo, null, "lựa chọn " + o.getKey() + " chưa có nội dung.");
                    }
                    keys.add(o.getKey());
                }
                Map<String, Integer> used = new HashMap<>();
                long examples = questions.stream().filter(q -> Boolean.TRUE.equals(q.getExample())).count();
                if (examples == questions.size()) throw error(groupNo, null, "cần ít nhất 1 câu không phải câu ví dụ.");
                for (int i = 0; i < questions.size(); i++) {
                    ReadingQuestion q = questions.get(i);
                    requirePrompt(q, groupNo, i + 1);
                    // Câu ví dụ luôn phải có đáp án (người làm bài nhìn thấy đáp án này)
                    if (Boolean.TRUE.equals(q.getExample()) && q.getCorrectKey() == null) {
                        throw error(groupNo, i + 1, "câu ví dụ phải có đáp án.");
                    }
                    if (q.getCorrectKey() == null && !requireAnswers) continue;
                    if (q.getCorrectKey() == null || !keys.contains(q.getCorrectKey())) {
                        throw error(groupNo, i + 1, "đáp án đúng phải là một lựa chọn trong danh sách.");
                    }
                    if (!Boolean.TRUE.equals(group.getAllowReuse())) {
                        Integer prev = used.put(q.getCorrectKey(), i + 1);
                        if (prev != null) {
                            throw error(groupNo, i + 1, "lựa chọn " + q.getCorrectKey() + " đã là đáp án của câu " + prev
                                    + "; bật \"Cho dùng một lựa chọn nhiều lần\" nếu đề cho phép.");
                        }
                    }
                }
            }
            case TRUE_FALSE_NOT_GIVEN -> {
                for (int i = 0; i < questions.size(); i++) {
                    ReadingQuestion q = questions.get(i);
                    requirePrompt(q, groupNo, i + 1);
                    if (q.getCorrectValue() == null && !requireAnswers) continue;
                    if (q.getCorrectValue() == null || !TFNG_VALUES.contains(q.getCorrectValue())) {
                        throw error(groupNo, i + 1, "chưa chọn đáp án đúng.");
                    }
                }
            }
        }
    }

    // ==================== TIỆN ÍCH ====================

    private static void requirePrompt(ReadingQuestion q, int groupNo, int questionNo) {
        if (q.getPrompt() == null || q.getPrompt().isBlank()) {
            throw error(groupNo, questionNo, "đề bài không được để trống.");
        }
    }

    private static IllegalArgumentException error(int groupNo, Integer questionNo, String message) {
        String where = "Nhóm " + groupNo + (questionNo != null ? ", câu " + questionNo : "");
        return new IllegalArgumentException(where + ": " + message);
    }

    private static int countOccurrences(String text, String token) {
        if (text == null) return 0;
        int count = 0, idx = 0;
        while ((idx = text.indexOf(token, idx)) != -1) {
            count++;
            idx += token.length();
        }
        return count;
    }

    private static String validIdOrNew(String id) {
        return id != null && ObjectId.isValid(id) ? id : new ObjectId().toHexString();
    }

    private static String trimToNull(String s) {
        if (s == null) return null;
        String t = s.trim();
        return t.isEmpty() ? null : t;
    }

    private static <E extends Enum<E>> E parseEnum(Class<E> type, String raw, E fallback) {
        if (raw == null || raw.isBlank()) return fallback;
        try {
            return Enum.valueOf(type, raw.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            return null;
        }
    }
}
