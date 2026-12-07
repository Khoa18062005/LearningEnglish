package com.dolvocab.app.service.impl;

import com.dolvocab.app.dto.request.RedeemShareCodeRequest;
import com.dolvocab.app.dto.response.RedeemShareCodeResponse;
import com.dolvocab.app.dto.response.ShareCodeResponse;
import com.dolvocab.app.dto.response.SharedPassagePreviewResponse;
import com.dolvocab.app.entity.*;
import com.dolvocab.app.entity.enums.QuestionType;
import com.dolvocab.app.exception.ResourceNotFoundException;
import com.dolvocab.app.repository.NoteFolderRepository;
import com.dolvocab.app.repository.NoteListRepository;
import com.dolvocab.app.repository.ReadingShareCodeRepository;
import com.dolvocab.app.repository.UserRepository;
import com.dolvocab.app.security.SecurityUtils;
import com.dolvocab.app.service.NoteListService;
import com.dolvocab.app.service.ReadingShareCodeCleaner;
import com.dolvocab.app.service.ReadingShareService;
import com.dolvocab.app.utils.HtmlSanitizer;
import com.dolvocab.app.utils.ObjectIdValidator;
import com.dolvocab.app.utils.ReadingQuestionValidator;
import com.dolvocab.app.utils.ShareCodeGenerator;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.bson.types.ObjectId;
import org.jsoup.Jsoup;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class ReadingShareServiceImpl implements ReadingShareService {

    /** Dùng chung một câu cho mã sai / đã thu hồi / bài gốc đã xóa để không lộ trạng thái mã (mục 14.7) */
    static final String INVALID_CODE_MESSAGE = "Mã không hợp lệ hoặc đã bị thu hồi.";
    static final String BAD_FORMAT_MESSAGE = "Mã không đúng định dạng.";
    static final int MAX_PASSAGES_PER_LIST = 50;
    private static final int MAX_GENERATE_ATTEMPTS = 5;
    private static final int EXCERPT_LENGTH = 300;

    private final com.dolvocab.app.service.UserQuota userQuota; // [INPUT]
    private final ReadingShareCodeRepository shareCodeRepository;
    private final NoteListRepository noteListRepository;
    private final NoteFolderRepository noteFolderRepository;
    private final UserRepository userRepository;
    private final NoteListService noteListService;
    private final ReadingShareCodeCleaner shareCodeCleaner;
    private final SecurityUtils securityUtils;
    private final MongoTemplate mongoTemplate;

    // ==================== PHÍA CHỦ BÀI ====================

    @Override
    public ShareCodeResponse getShareCode(String listId, String passageId) {
        User user = securityUtils.getCurrentUser();
        findOwnedPassage(findOwnedList(listId, user.getId()), passageId);
        return shareCodeRepository.findFirstByOwnerUserIdAndPassageIdAndActiveTrue(user.getId(), passageId)
                .map(ReadingShareServiceImpl::toResponse)
                .orElse(null);
    }

    /** Không đặt @Transactional: lỗi trùng mã trong transaction MongoDB hủy cả transaction nên không thử lại được */
    @Override
    public ShareCodeResponse createShareCode(String listId, String passageId) {
        User user = securityUtils.getCurrentUser();
        NoteList list = findOwnedList(listId, user.getId());
        ReadingPassage passage = findOwnedPassage(list, passageId);
        Optional<ReadingShareCode> existing =
                shareCodeRepository.findFirstByOwnerUserIdAndPassageIdAndActiveTrue(user.getId(), passageId);
        if (existing.isPresent()) return toResponse(existing.get());
        ensureComplete(passage);
        return toResponse(insertNewCode(user.getId(), list.getId(), passageId));
    }

    @Override
    public ShareCodeResponse regenerateShareCode(String listId, String passageId) {
        User user = securityUtils.getCurrentUser();
        NoteList list = findOwnedList(listId, user.getId());
        ReadingPassage passage = findOwnedPassage(list, passageId);
        ensureComplete(passage);
        shareCodeCleaner.revokeForPassages(user.getId(), list.getId(), List.of(passageId));
        return toResponse(insertNewCode(user.getId(), list.getId(), passageId));
    }

    @Override
    public void revokeShareCode(String listId, String passageId) {
        User user = securityUtils.getCurrentUser();
        NoteList list = findOwnedList(listId, user.getId());
        findOwnedPassage(list, passageId);
        shareCodeCleaner.revokeForPassages(user.getId(), list.getId(), List.of(passageId));
    }

    private ReadingShareCode insertNewCode(String ownerUserId, String listId, String passageId) {
        for (int attempt = 1; attempt <= MAX_GENERATE_ATTEMPTS; attempt++) {
            try {
                return shareCodeRepository.insert(ReadingShareCode.builder()
                        .code(ShareCodeGenerator.generate())
                        .ownerUserId(ownerUserId)
                        .noteListId(listId)
                        .passageId(passageId)
                        .active(true)
                        .redeemCount(0)
                        .createdAt(LocalDateTime.now())
                        .build());
            } catch (DuplicateKeyException e) {
                log.warn("Sinh trùng mã chia sẻ (lần {}), thử lại", attempt);
            }
        }
        throw new IllegalStateException("Không tạo được mã chia sẻ, vui lòng thử lại.");
    }

    /** Bài hoàn chỉnh: có nội dung văn bản hoặc hình ảnh, và nếu có câu hỏi thì toàn bộ câu hỏi hợp lệ (mục 14.3) */
    static void ensureComplete(ReadingPassage passage) {
        if (countWords(passage.getContent()) == 0 && countImages(passage.getContent()) == 0) {
            throw new IllegalArgumentException("Bài đọc chưa có nội dung nên chưa thể chia sẻ.");
        }
        try {
            ReadingQuestionValidator.validate(passage.getQuestionGroups());
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Bộ câu hỏi chưa hoàn chỉnh — " + e.getMessage());
        }
    }

    // ==================== PHÍA NGƯỜI NHẬN ====================

    @Override
    public SharedPassagePreviewResponse preview(String rawCode) {
        securityUtils.getCurrentUser();
        Resolved resolved = resolveSource(rawCode);
        ReadingPassage source = resolved.passage();
        String safeContent = HtmlSanitizer.keepImagesFrom(
                HtmlSanitizer.sanitizeTipTapHtml(HtmlSanitizer.stripHighlights(
                        source.getContent() == null ? "" : source.getContent())),
                SHARED_IMAGE_PREFIXES);
        String plain = HtmlSanitizer.toPlainText(safeContent);
        List<QuestionGroup> groups = source.getQuestionGroups() == null ? List.of() : source.getQuestionGroups();
        List<String> types = groups.stream().map(g -> g.getType() == null ? null : g.getType().name())
                .filter(Objects::nonNull).distinct().toList();

        User author = userRepository.findById(resolved.code().getOwnerUserId()).orElse(null);
        String authorName = (author != null && author.getFullName() != null && !author.getFullName().isBlank())
                ? author.getFullName().trim()
                : "Người dùng LexiconVocab";
        String authorAvatarUrl = author != null ? author.getAvatarUrl() : null;

        return SharedPassagePreviewResponse.builder()
                .title(source.getTitle())
                .authorName(authorName)
                .authorAvatarUrl(authorAvatarUrl)
                .content(safeContent)
                .wordCount(countWords(safeContent))
                .imageCount(countImages(safeContent))
                .excerpt(excerpt(plain))
                .questionCount(countQuestionNumbers(groups))
                .questionTypes(types)
                .questionStartNumber(source.getQuestionStartNumber() != null ? source.getQuestionStartNumber() : 1)
                .examCategory(source.getExamCategory())
                .topics(source.getTopics() != null ? new ArrayList<>(source.getTopics()) : new ArrayList<>())
                .questionGroups(copyGroupsForPreview(groups))
                .build();
    }

    @Override
    // Không rollback khi mã không hợp lệ: việc thu hồi mã của bài gốc đã mất (resolveSource) phải được lưu lại
    @Transactional(noRollbackFor = ResourceNotFoundException.class)
    public RedeemShareCodeResponse redeem(RedeemShareCodeRequest request) {
        User user = securityUtils.getCurrentUser();
        boolean hasTarget = request.getTargetListId() != null && !request.getTargetListId().isBlank();
        boolean hasNew = request.getNewList() != null;
        if (hasTarget == hasNew) {
            throw new IllegalArgumentException("Vui lòng chọn một danh sách có sẵn hoặc tạo danh sách mới.");
        }

        Resolved resolved = resolveSource(request.getCode());

        NoteList target;
        if (hasTarget) {
            target = findOwnedList(request.getTargetListId(), user.getId());
            int size = target.getPassages() == null ? 0 : target.getPassages().size();
            if (size >= MAX_PASSAGES_PER_LIST) {
                throw new IllegalArgumentException("Danh sách \"" + target.getTitle() + "\" đã đủ "
                        + MAX_PASSAGES_PER_LIST + " bài đọc. Vui lòng chọn danh sách khác hoặc tạo danh sách mới.");
            }
        } else {
            target = createList(user.getId(), request.getNewList());
        }
        if (target.getPassages() == null) target.setPassages(new ArrayList<>());

        ReadingPassage copy = copyPassage(resolved.passage(), target.getPassages().size());
        if (request.getExamCategory() != null) {
            copy.setExamCategory(normalizeExamCategory(request.getExamCategory()));
        }
        if (request.getTopics() != null) {
            copy.setTopics(normalizeTopics(request.getTopics()));
        }
        target.getPassages().add(copy);
        NoteList saved = noteListRepository.save(target);

        mongoTemplate.updateFirst(
                Query.query(Criteria.where("_id").is(new ObjectId(resolved.code().getId()))),
                new Update().inc("redeemCount", 1).set("lastRedeemedAt", LocalDateTime.now()),
                ReadingShareCode.class);

        // Không log mã và nội dung bài (mục 14.8)
        log.info("Nhận bài đọc chia sẻ: shareCodeId={}, targetListId={}", resolved.code().getId(), saved.getId());

        return RedeemShareCodeResponse.builder()
                .noteListId(saved.getId())
                .passageId(copy.getId())
                .noteList(noteListService.getNoteListById(saved.getId()))
                .build();
    }

    private record Resolved(ReadingShareCode code, ReadingPassage passage) {}

    /** Tra mã và bài gốc; mọi trường hợp không hợp lệ trả cùng một thông báo 404 */
    private Resolved resolveSource(String rawCode) {
        String code = ShareCodeGenerator.normalize(rawCode);
        if (code == null) throw new IllegalArgumentException(BAD_FORMAT_MESSAGE);
        ReadingShareCode shareCode = shareCodeRepository.findByCodeAndActiveTrue(code)
                .orElseThrow(() -> new ResourceNotFoundException(INVALID_CODE_MESSAGE));
        Optional<ReadingPassage> passage = noteListRepository
                .findByIdAndUserId(shareCode.getNoteListId(), shareCode.getOwnerUserId())
                .flatMap(list -> list.getPassages() == null ? Optional.<ReadingPassage>empty()
                        : list.getPassages().stream().filter(p -> shareCode.getPassageId().equals(p.getId())).findFirst());
        if (passage.isEmpty()) {
            // Bài gốc không còn: thu hồi mã (phòng hờ khi việc dọn mã lúc xóa bị bỏ sót)
            shareCodeCleaner.revokeForPassages(shareCode.getOwnerUserId(), shareCode.getNoteListId(), List.of(shareCode.getPassageId()));
            throw new ResourceNotFoundException(INVALID_CODE_MESSAGE);
        }
        return new Resolved(shareCode, passage.get());
    }

    private NoteList createList(String userId, RedeemShareCodeRequest.NewList newList) {
        String folderId = null;
        if (newList.getFolderId() != null && !newList.getFolderId().isBlank()) {
            ObjectIdValidator.validate(newList.getFolderId(), "thư mục");
            NoteFolder folder = noteFolderRepository.findByIdAndUserId(newList.getFolderId(), userId)
                    .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy thư mục với ID: " + newList.getFolderId()));
            folderId = folder.getId();
        }
        userQuota.checkNoteLists(userId);
        long count = noteListRepository.countByUserId(userId);
        String code = nextAvailableListCode(userId);
        return noteListRepository.save(NoteList.builder()
                .userId(userId)
                .folderId(folderId)
                .title(newList.getTitle().trim())
                .code(code)
                .codeLower(code.toLowerCase())
                .sortOrder((int) count)
                .passages(new ArrayList<>())
                .build());
    }

    private String nextAvailableListCode(String userId) {
        long counter = 1;
        String candidate = String.format("LIST %02d", counter);
        while (noteListRepository.findByCodeIgnoreCaseAndUserId(candidate, userId).isPresent()) {
            counter++;
            candidate = String.format("LIST %02d", counter);
        }
        return candidate;
    }

    /**
     * Bản sao độc lập: id mới cho bài, nhóm, câu; bỏ highlight; không chứa bất kỳ trường nào trỏ về chủ bài (mục 14.1, 14.2)
     */
    /** Ảnh được giữ lại trong bài đọc chia sẻ: chỉ ảnh tải lên qua Cloudinary */
    static final List<String> SHARED_IMAGE_PREFIXES = List.of("https://res.cloudinary.com/");

    static ReadingPassage copyPassage(ReadingPassage source, int sortOrder) {
        // [INPUT] Bản sao chỉ giữ ảnh tải lên Cloudinary; ảnh từ máy chủ khác bị bỏ (zdocument/input.md mục 2.2)
        String content = HtmlSanitizer.keepImagesFrom(
                HtmlSanitizer.sanitizeTipTapHtml(HtmlSanitizer.stripHighlights(
                        source.getContent() == null ? "" : source.getContent())),
                SHARED_IMAGE_PREFIXES);
        List<QuestionGroup> groups = new ArrayList<>();
        if (source.getQuestionGroups() != null) {
            for (QuestionGroup g : source.getQuestionGroups()) groups.add(copyGroup(g));
        }
        // Chủ bài có thể đã xóa đáp án sau khi tạo mã: bản sao vẫn nhận, câu chưa có đáp án giữ nguyên
        ReadingQuestionValidator.validate(groups, false);
        LocalDateTime now = LocalDateTime.now();
        return ReadingPassage.builder()
                .id(new ObjectId().toHexString())
                .title(source.getTitle())
                .content(content)
                .wordCount(countWords(content))
                .sortOrder(sortOrder)
                .createdAt(now)
                .updatedAt(now)
                .questionStartNumber(source.getQuestionStartNumber() != null ? source.getQuestionStartNumber() : 1)
                .paragraphLabels(source.getParagraphLabels())
                .examCategory(source.getExamCategory())
                .topics(source.getTopics() != null ? new ArrayList<>(source.getTopics()) : new ArrayList<>())
                .questionGroups(groups)
                .build();
    }

    private static QuestionGroup copyGroup(QuestionGroup g) {
        List<ReadingQuestion> questions = new ArrayList<>();
        if (g.getQuestions() != null) {
            for (ReadingQuestion q : g.getQuestions()) {
                questions.add(ReadingQuestion.builder()
                        .id(new ObjectId().toHexString())
                        .prompt(q.getPrompt())
                        .options(copyOptions(q.getOptions()))
                        .correctKeys(q.getCorrectKeys() == null ? new ArrayList<>() : new ArrayList<>(q.getCorrectKeys()))
                        .acceptedAnswers(q.getAcceptedAnswers() == null ? new ArrayList<>() : new ArrayList<>(q.getAcceptedAnswers()))
                        .correctKey(q.getCorrectKey())
                        .correctValue(q.getCorrectValue())
                        .explanation(q.getExplanation())
                        .evidenceQuote(q.getEvidenceQuote())
                        .example(q.getExample())
                        .build());
            }
        }
        return QuestionGroup.builder()
                .id(new ObjectId().toHexString())
                .type(g.getType())
                .title(g.getTitle())
                .instruction(g.getInstruction())
                .choiceCount(g.getChoiceCount())
                .layout(g.getLayout())
                .wordLimit(g.getWordLimit())
                .allowNumber(g.getAllowNumber())
                .content(g.getContent())
                .keyStyle(g.getKeyStyle())
                .optionsTitle(g.getOptionsTitle())
                .sharedOptions(copyOptions(g.getSharedOptions()))
                .allowReuse(g.getAllowReuse())
                .variant(g.getVariant())
                .questions(questions)
                .build();
    }

    private static List<ChoiceOption> copyOptions(List<ChoiceOption> options) {
        List<ChoiceOption> out = new ArrayList<>();
        if (options != null) {
            for (ChoiceOption o : options) out.add(ChoiceOption.builder().key(o.getKey()).text(o.getText()).build());
        }
        return out;
    }

    // ==================== TIỆN ÍCH ====================

    private NoteList findOwnedList(String listId, String userId) {
        ObjectIdValidator.validate(listId, "danh sách");
        return noteListRepository.findByIdAndUserId(listId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy danh sách với ID: " + listId));
    }

    private static ReadingPassage findOwnedPassage(NoteList list, String passageId) {
        if (list.getPassages() != null) {
            for (ReadingPassage p : list.getPassages()) {
                if (p.getId() != null && p.getId().equals(passageId)) return p;
            }
        }
        throw new ResourceNotFoundException("Không tìm thấy bài đọc với ID: " + passageId);
    }

    private static ShareCodeResponse toResponse(ReadingShareCode code) {
        return ShareCodeResponse.builder()
                .code(ShareCodeGenerator.format(code.getCode()))
                .redeemCount(code.getRedeemCount())
                .createdAt(code.getCreatedAt())
                .build();
    }

    private static List<QuestionGroup> copyGroupsForPreview(List<QuestionGroup> groups) {
        List<QuestionGroup> out = new ArrayList<>();
        if (groups == null) return out;
        for (QuestionGroup g : groups) {
            List<ReadingQuestion> previewQuestions = new ArrayList<>();
            if (g.getQuestions() != null) {
                for (ReadingQuestion q : g.getQuestions()) {
                    previewQuestions.add(ReadingQuestion.builder()
                            .id(q.getId())
                            .prompt(q.getPrompt())
                            .options(copyOptions(q.getOptions()))
                            .example(q.getExample())
                            .build());
                }
            }
            out.add(QuestionGroup.builder()
                    .id(g.getId())
                    .type(g.getType())
                    .title(g.getTitle())
                    .instruction(g.getInstruction())
                    .choiceCount(g.getChoiceCount())
                    .layout(g.getLayout())
                    .wordLimit(g.getWordLimit())
                    .allowNumber(g.getAllowNumber())
                    .content(g.getContent())
                    .keyStyle(g.getKeyStyle())
                    .optionsTitle(g.getOptionsTitle())
                    .sharedOptions(copyOptions(g.getSharedOptions()))
                    .allowReuse(g.getAllowReuse())
                    .variant(g.getVariant())
                    .questions(previewQuestions)
                    .build());
        }
        return out;
    }

    static int countWords(String html) {
        String plain = HtmlSanitizer.toPlainText(html);
        return plain.isEmpty() ? 0 : plain.split("\\s+").length;
    }

    static int countImages(String html) {
        if (html == null || html.isBlank()) return 0;
        return Jsoup.parseBodyFragment(html).select("img[src]").size();
    }

    /** Số câu tính theo số thứ tự: câu trắc nghiệm chọn N đáp án chiếm N số (mục 4.1) */
    static int countQuestionNumbers(List<QuestionGroup> groups) {
        int total = 0;
        for (QuestionGroup g : groups) {
            // Câu ví dụ không đánh số
            int n = g.getQuestions() == null ? 0
                    : (int) g.getQuestions().stream().filter(q -> !Boolean.TRUE.equals(q.getExample())).count();
            int per = g.getType() == QuestionType.MULTIPLE_CHOICE && g.getChoiceCount() != null ? Math.max(1, g.getChoiceCount()) : 1;
            total += n * per;
        }
        return total;
    }

    private static final Set<String> UPPERCASE_EXAM_CODES = Set.of(
            "IELTS", "TOEIC", "PTE", "TOEFL", "SAT", "ACT", "GRE", "GMAT", "VSTEP", "KET", "PET", "FCE", "CAE", "CPE"
    );

    private static String normalizeExamCategory(String raw) {
        if (raw == null) return null;
        String cleaned = raw.trim().replaceAll("\\s+", " ");
        if (cleaned.isEmpty()) return null;
        if (cleaned.length() > 40) cleaned = cleaned.substring(0, 40).trim();
        String upper = cleaned.toUpperCase(Locale.ROOT);
        return UPPERCASE_EXAM_CODES.contains(upper) ? upper : cleaned;
    }

    private static List<String> normalizeTopics(List<String> rawTopics) {
        List<String> result = new ArrayList<>();
        if (rawTopics == null) return result;
        Set<String> seenLower = new HashSet<>();
        for (String item : rawTopics) {
            if (item == null) continue;
            String cleaned = item.trim().replaceAll("\\s+", " ");
            if (cleaned.isEmpty()) continue;
            if (cleaned.length() > 50) cleaned = cleaned.substring(0, 50).trim();
            String key = cleaned.toLowerCase(Locale.ROOT);
            if (seenLower.add(key)) {
                result.add(cleaned);
                if (result.size() >= 5) break;
            }
        }
        return result;
    }

    private static String excerpt(String plain) {
        if (plain.length() <= EXCERPT_LENGTH) return plain;
        int cut = plain.lastIndexOf(' ', EXCERPT_LENGTH);
        return plain.substring(0, cut > 0 ? cut : EXCERPT_LENGTH) + "...";
    }
}
