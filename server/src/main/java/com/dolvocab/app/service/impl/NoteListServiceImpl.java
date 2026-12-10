package com.dolvocab.app.service.impl;

import com.dolvocab.app.dto.request.NoteListCreateRequest;
import com.dolvocab.app.dto.request.NoteListDeleteMode;
import com.dolvocab.app.dto.response.DeleteResultResponse;
import com.dolvocab.app.dto.request.ReadingPassageRequest;
import com.dolvocab.app.dto.response.NoteListResponse;
import com.dolvocab.app.dto.response.ReadingPassageResponse;
import com.dolvocab.app.entity.NoteFolder;
import com.dolvocab.app.entity.NoteList;
import com.dolvocab.app.entity.ReadingPassage;
import com.dolvocab.app.entity.User;
import com.dolvocab.app.exception.ConflictException;
import com.dolvocab.app.exception.ResourceNotFoundException;
import com.dolvocab.app.repository.NoteFolderRepository;
import com.dolvocab.app.repository.NoteListRepository;
import com.dolvocab.app.repository.VocabularyRepository;
import com.dolvocab.app.security.SecurityUtils;
import com.dolvocab.app.service.NoteListService;
import com.dolvocab.app.utils.HtmlSanitizer;
import com.dolvocab.app.utils.ObjectIdValidator;
import lombok.RequiredArgsConstructor;
import org.bson.types.ObjectId;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.BulkOperations;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class NoteListServiceImpl implements NoteListService {

    private final com.dolvocab.app.service.UserQuota userQuota; // [INPUT]
    private final NoteListRepository noteListRepository;
    private final NoteFolderRepository noteFolderRepository;
    private final VocabularyRepository vocabularyRepository;
    private final SecurityUtils securityUtils;
    private final MongoTemplate mongoTemplate;
    private final NoteListDeletionHelper noteListDeletionHelper;
    private final com.dolvocab.app.service.ReadingShareCodeCleaner readingShareCodeCleaner;

    private int countWords(String text) {
        if (text == null || text.isBlank()) return 0;
        String clean = text.replaceAll("<[^>]*>", " ").replaceAll("&nbsp;", " ").trim();
        if (clean.isBlank()) return 0;
        return clean.split("\\s+").length;
    }

    private List<ReadingPassageResponse> mapPassagesToResponse(List<ReadingPassage> passages, String fallbackLegacyPassage) {
        List<ReadingPassageResponse> list = new ArrayList<>();
        if (passages != null && !passages.isEmpty()) {
            // [FIX update_v1] Thứ tự hiển thị theo sortOrder (đổi thứ tự chỉ cập nhật sortOrder từng bài, không ghi lại mảng)
            List<ReadingPassage> ordered = new ArrayList<>(passages);
            ordered.sort(Comparator.comparing(rp -> rp.getSortOrder() == null ? Integer.MAX_VALUE : rp.getSortOrder()));
            for (ReadingPassage rp : ordered) {
                list.add(ReadingPassageResponse.builder()
                        .id(rp.getId())
                        .title(rp.getTitle())
                        .content(rp.getContent())
                        .wordCount(rp.getWordCount() != null ? rp.getWordCount() : countWords(rp.getContent()))
                        .sortOrder(rp.getSortOrder())
                        .createdAt(rp.getCreatedAt())
                        .updatedAt(rp.getUpdatedAt())
                        .questionStartNumber(rp.getQuestionStartNumber() != null ? rp.getQuestionStartNumber() : 1)
                        .paragraphLabels(Boolean.TRUE.equals(rp.getParagraphLabels()))
                        .examCategory(rp.getExamCategory())
                        .topics(rp.getTopics() != null ? new ArrayList<>(rp.getTopics()) : new ArrayList<>())
                        .questionGroups(rp.getQuestionGroups() != null ? rp.getQuestionGroups() : new ArrayList<>())
                        .build());
            }
        } else if (fallbackLegacyPassage != null && !fallbackLegacyPassage.trim().isEmpty()) {
            list.add(ReadingPassageResponse.builder()
                    .id(new ObjectId().toHexString())
                    .title("Nội dung bài đọc")
                    .content(fallbackLegacyPassage)
                    .wordCount(countWords(fallbackLegacyPassage))
                    .sortOrder(0)
                    .questionStartNumber(1)
                    .topics(new ArrayList<>())
                    .questionGroups(new ArrayList<>())
                    .build());
        }
        return list;
    }

    private static final java.util.Set<String> UPPERCASE_EXAM_CODES = java.util.Set.of(
            "IELTS", "TOEIC", "PTE", "TOEFL", "SAT", "ACT", "GRE", "GMAT", "VSTEP", "KET", "PET", "FCE", "CAE", "CPE"
    );

    private static String normalizeExamCategory(String raw) {
        if (raw == null) return null;
        String cleaned = raw.trim().replaceAll("\\s+", " ");
        if (cleaned.isEmpty()) return null;
        if (cleaned.length() > 40) cleaned = cleaned.substring(0, 40).trim();
        String upper = cleaned.toUpperCase(java.util.Locale.ROOT);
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
            String key = cleaned.toLowerCase(java.util.Locale.ROOT);
            if (seenLower.add(key)) {
                result.add(cleaned);
                if (result.size() >= 5) break;
            }
        }
        return result;
    }

    private NoteListResponse toResponse(NoteList list, long count, NoteFolder folder) {
        String code = list.getCode();
        String title = list.getTitle();
        String shortTitle = (code != null && !code.trim().isEmpty()) ? code.trim() : title;
        String fullTitle = (code != null && !code.trim().isEmpty() && !code.trim().equalsIgnoreCase(title))
                ? code.trim() + ": " + title
                : title;

        String folderId = list.getFolderId();
        String folderCode = folder != null ? folder.getCode() : null;
        String folderName = folder != null ? folder.getName() : null;

        List<ReadingPassageResponse> passageResponses = mapPassagesToResponse(list.getPassages(), list.getPassage());

        return NoteListResponse.builder()
                .id(list.getId())
                .title(title)
                .code(code)
                .shortTitle(shortTitle)
                .fullTitle(fullTitle)
                .sourceReference(list.getSourceReference())
                .passage(list.getPassage())
                .passages(passageResponses)
                .note(list.getNote())
                .createdAt(list.getCreatedAt())
                .count(count)
                .folderId(folderId)
                .folderCode(folderCode)
                .folderName(folderName)
                .sortOrder(list.getSortOrder())
                .build();
    }

    @Override
    @Transactional(readOnly = true)
    public List<NoteListResponse> getAllNoteLists() {
        User currentUser = securityUtils.getCurrentUser();
        // Projection bỏ nội dung HTML bài đọc & bộ câu hỏi ở danh sách tổng; chỉ tải đầy đủ khi gọi getNoteListById
        List<NoteList> lists;
        if (ObjectId.isValid(currentUser.getId())) {
            Query listQuery = Query.query(Criteria.where("userId").is(new ObjectId(currentUser.getId())));
            listQuery.with(Sort.by(Sort.Direction.ASC, "sortOrder").and(Sort.by(Sort.Direction.ASC, "_id")));
            listQuery.fields()
                    .exclude("passage")
                    .exclude("passages.content")
                    .exclude("passages.questionGroups");
            lists = mongoTemplate.find(listQuery, NoteList.class);
        } else {
            lists = noteListRepository.findAllByUserIdOrdered(currentUser.getId());
        }
        Map<String, Long> countMap = vocabularyRepository.countVocabulariesGroupedByNoteListIds(currentUser.getId());

        List<NoteFolder> folders = noteFolderRepository.findAllByUserIdOrdered(currentUser.getId());
        Map<String, NoteFolder> folderMap = folders.stream()
                .collect(Collectors.toMap(NoteFolder::getId, f -> f, (existing, replacing) -> existing));

        List<NoteListResponse> responses = new ArrayList<>();
        for (NoteList nl : lists) {
            long count = countMap.getOrDefault(nl.getId(), 0L);
            NoteFolder folder = nl.getFolderId() != null ? folderMap.get(nl.getFolderId()) : null;
            responses.add(toResponse(nl, count, folder));
        }

        return responses;
    }

    @Override
    @Transactional(readOnly = true)
    public NoteListResponse getNoteListById(String id) {
        ObjectIdValidator.validate(id, "Reading List");
        User currentUser = securityUtils.getCurrentUser();
        NoteList list = noteListRepository.findByIdAndUserId(id, currentUser.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy Reading List với ID: " + id));

        Map<String, Long> countMap = vocabularyRepository.countVocabulariesGroupedByNoteListIds(currentUser.getId());
        long count = countMap.getOrDefault(list.getId(), 0L);

        NoteFolder folder = null;
        if (list.getFolderId() != null) {
            folder = noteFolderRepository.findByIdAndUserId(list.getFolderId(), currentUser.getId()).orElse(null);
        }

        return toResponse(list, count, folder);
    }

    private String generateNextAvailableCode(String userId) {
        long counter = 1;
        String candidate = String.format("LIST %02d", counter);
        while (noteListRepository.findByCodeIgnoreCaseAndUserId(candidate, userId).isPresent()) {
            counter++;
            candidate = String.format("LIST %02d", counter);
        }
        return candidate;
    }

    @Override
    @Transactional
    public NoteListResponse createNoteList(NoteListCreateRequest request) {
        User currentUser = securityUtils.getCurrentUser();
        userQuota.checkNoteLists(currentUser.getId());
        String code = request.getCode();
        if (code == null || code.trim().isEmpty()) {
            code = generateNextAvailableCode(currentUser.getId());
        } else {
            code = code.trim();
            if (noteListRepository.findByCodeIgnoreCaseAndUserId(code, currentUser.getId()).isPresent()) {
                throw new ConflictException("Mã danh sách '" + code + "' đã tồn tại!");
            }
        }

        String folderId = null;
        NoteFolder folder = null;
        if (request.getFolderId() != null && !request.getFolderId().isBlank()) {
            ObjectIdValidator.validate(request.getFolderId(), "thư mục");
            folder = noteFolderRepository.findByIdAndUserId(request.getFolderId(), currentUser.getId()).orElse(null);
            if (folder != null) {
                folderId = folder.getId();
            }
        }

        long count = noteListRepository.countByUserId(currentUser.getId());

        NoteList list = NoteList.builder()
                .userId(currentUser.getId())
                .folderId(folderId)
                .title(request.getTitle().trim())
                .code(code)
                .codeLower(code.toLowerCase())
                .sourceReference(request.getSourceReference() != null ? request.getSourceReference().trim() : null)
                .passage(request.getPassage() != null ? HtmlSanitizer.sanitizeTipTapHtml(request.getPassage()) : null)
                .note(request.getNote() != null ? request.getNote().trim() : null)
                .sortOrder((int) count)
                .build();

        if (request.getPassages() != null && !request.getPassages().isEmpty()) {
            int order = 0;
            for (ReadingPassageRequest pr : request.getPassages()) {
                boolean hasTitle = pr.getTitle() != null && !pr.getTitle().trim().isEmpty();
                String pContent = pr.getContent() != null ? HtmlSanitizer.sanitizeTipTapHtml(pr.getContent()) : "";
                if (!hasMeaningfulPassageContent(pContent)) {
                    throw new IllegalArgumentException("Nội dung bài đọc không được để trống.");
                }
                String pTitle = hasTitle ? pr.getTitle().trim() : ("Bài đọc " + (order + 1));
                int wc = countWords(pContent); // [INPUT] luôn tính lại từ nội dung đã lọc, không tin số client gửi
                String pid = (pr.getId() != null && ObjectId.isValid(pr.getId())) ? pr.getId() : new ObjectId().toHexString();

                ReadingPassage rp = ReadingPassage.builder()
                        .id(pid)
                        .title(pTitle)
                        .content(pContent)
                        .wordCount(wc)
                        .sortOrder(order) // [INPUT] thứ tự theo vị trí trong danh sách gửi lên
                        .examCategory(normalizeExamCategory(pr.getExamCategory()))
                        .topics(normalizeTopics(pr.getTopics()))
                        .build();
                list.getPassages().add(rp);
                order++;
            }
        }

        NoteList saved;
        try {
            saved = noteListRepository.save(list);
        } catch (DuplicateKeyException e) {
            throw new ConflictException("Mã danh sách '" + code + "' đã tồn tại!");
        }
        return toResponse(saved, 0, folder);
    }

    @Override
    @Transactional
    public NoteListResponse updateNoteList(String id, NoteListCreateRequest request) {
        ObjectIdValidator.validate(id, "Reading List");
        User currentUser = securityUtils.getCurrentUser();
        NoteList list = noteListRepository.findByIdAndUserId(id, currentUser.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy Reading List với ID: " + id));

        list.setTitle(request.getTitle().trim());
        if (request.getCode() != null && !request.getCode().trim().isEmpty()) {
            String newCode = request.getCode().trim();
            Optional<NoteList> existing = noteListRepository.findByCodeIgnoreCaseAndUserId(newCode, currentUser.getId());
            if (existing.isPresent() && !existing.get().getId().equals(id)) {
                throw new ConflictException("Mã danh sách '" + newCode + "' đã tồn tại!");
            }
            list.setCode(newCode);
            list.setCodeLower(newCode.toLowerCase());
        }
        list.setSourceReference(request.getSourceReference() != null ? request.getSourceReference().trim() : null);
        // [FIX update_v1] Danh sách tóm tắt không có nội dung bài đọc: không gửi `passage` thì giữ nguyên, không xóa trắng
        if (request.getPassage() != null && !request.getPassage().isBlank()) {
            list.setPassage(HtmlSanitizer.sanitizeTipTapHtml(request.getPassage()));
        }
        list.setNote(request.getNote() != null ? request.getNote().trim() : null);

        NoteFolder folder = null;
        if (request.getFolderId() != null && !request.getFolderId().isBlank()) {
            ObjectIdValidator.validate(request.getFolderId(), "thư mục");
            folder = noteFolderRepository.findByIdAndUserId(request.getFolderId(), currentUser.getId()).orElse(null);
            list.setFolderId(folder != null ? folder.getId() : null);
        } else {
            list.setFolderId(null);
        }

        // Cập nhật danh sách passages nếu có gửi trong request
        if (request.getPassages() != null) {
            // Giữ lại bài đọc cũ theo ID để bảo toàn ID và createdAt khi cập nhật
            java.util.Map<String, ReadingPassage> existingById = new java.util.HashMap<>();
            for (ReadingPassage old : list.getPassages()) {
                if (old.getId() != null) existingById.put(old.getId(), old);
            }
            list.getPassages().clear();
            // [READING] Theo dõi bài đọc còn giữ để thu hồi mã chia sẻ của bài bị xóa (mục 14.8)
            Set<String> keptPassageIds = new HashSet<>();
            int order = 0;
            for (ReadingPassageRequest pr : request.getPassages()) {
                boolean hasTitle = pr.getTitle() != null && !pr.getTitle().trim().isEmpty();
                ReadingPassage previous = pr.getId() != null ? existingById.get(pr.getId()) : null;
                // [FIX update_v1] Bài đã có trên server mà request không kèm nội dung (client chỉ có bản tóm tắt,
                // chưa tải chi tiết) -> giữ nguyên nội dung cũ thay vì coi là xóa trắng (trước đây làm mất bài đọc)
                boolean contentMissing = pr.getContent() == null || pr.getContent().isBlank();
                String pContent = (contentMissing && previous != null)
                        ? (previous.getContent() != null ? previous.getContent() : "")
                        : (pr.getContent() != null ? HtmlSanitizer.sanitizeTipTapHtml(pr.getContent()) : "");
                boolean previousHasQuestions = previous != null
                        && previous.getQuestionGroups() != null
                        && !previous.getQuestionGroups().isEmpty();
                if (!hasMeaningfulPassageContent(pContent) && !previousHasQuestions) {
                    // Bài đọc mới hoặc đang sửa bị xóa trắng nội dung -> từ chối lưu để chống spam bài rỗng
                    if (previous == null) {
                        throw new IllegalArgumentException("Nội dung bài đọc không được để trống.");
                    }
                    // Nếu là bài đọc rỗng legacy đã lỡ tồn tại từ trước và không phải bài mới thêm -> bỏ qua không lưu rác
                    continue;
                }
                String pTitle = hasTitle ? pr.getTitle().trim() : ("Bài đọc " + (order + 1));
                int wc = countWords(pContent); // [INPUT] luôn tính lại từ nội dung đã lọc, không tin số client gửi
                String pid = previous != null ? previous.getId() : new ObjectId().toHexString();

                String resolvedExamCategory = pr.getExamCategory() != null
                        ? normalizeExamCategory(pr.getExamCategory())
                        : (previous != null ? previous.getExamCategory() : null);
                List<String> resolvedTopics = pr.getTopics() != null
                        ? normalizeTopics(pr.getTopics())
                        : (previous != null && previous.getTopics() != null
                            ? new ArrayList<>(previous.getTopics())
                            : new ArrayList<>());

                ReadingPassage rp = ReadingPassage.builder()
                        .id(pid)
                        .title(pTitle)
                        .content(pContent)
                        .wordCount(wc)
                        .sortOrder(order) // [INPUT] thứ tự theo vị trí trong danh sách gửi lên
                        .examCategory(resolvedExamCategory)
                        .topics(resolvedTopics)
                        .build();
                if (previous != null && previous.getCreatedAt() != null) {
                    rp.setCreatedAt(previous.getCreatedAt());
                }
                // [READING] Câu hỏi chỉ thay đổi qua API câu hỏi: giữ nguyên bộ câu hỏi của bài đọc cũ,
                // nếu không mọi lần lưu bài đọc (sửa nội dung, highlight, đổi thứ tự tab) sẽ xóa sạch câu hỏi.
                // zdocument/reading.md mục 5.3
                if (previous != null) {
                    rp.setQuestionStartNumber(previous.getQuestionStartNumber() != null ? previous.getQuestionStartNumber() : 1);
                    rp.setQuestionGroups(previous.getQuestionGroups() != null ? previous.getQuestionGroups() : new ArrayList<>());
                    rp.setParagraphLabels(previous.getParagraphLabels());
                    keptPassageIds.add(previous.getId());
                }
                list.getPassages().add(rp);
                order++;
            }
            // [READING] Bài đọc không còn trong danh sách -> thu hồi mã chia sẻ của nó (zdocument/reading.md mục 14.8)
            Set<String> removedPassageIds = new HashSet<>(existingById.keySet());
            removedPassageIds.removeAll(keptPassageIds);
            readingShareCodeCleaner.revokeForPassages(currentUser.getId(), list.getId(), removedPassageIds);
        }

        NoteList saved;
        try {
            saved = noteListRepository.save(list);
        } catch (DuplicateKeyException e) {
            throw new ConflictException("Mã danh sách '" + list.getCode() + "' đã tồn tại!");
        }
        Map<String, Long> countMap = vocabularyRepository.countVocabulariesGroupedByNoteListIds(currentUser.getId());
        long count = countMap.getOrDefault(saved.getId(), 0L);

        return toResponse(saved, count, folder);
    }

    @Override
    @Transactional
    public DeleteResultResponse deleteNoteList(String id, NoteListDeleteMode mode) {
        ObjectIdValidator.validate(id, "Reading List");
        User currentUser = securityUtils.getCurrentUser();
        NoteList list = noteListRepository.findByIdAndUserId(id, currentUser.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy Reading List với ID: " + id));

        return noteListDeletionHelper.deleteLists(
                currentUser.getId(), List.of(list.getId()), mode == NoteListDeleteMode.WITH_VOCAB);
    }

    @Override
    @Transactional
    public void reorderNoteLists(List<String> listIds) {
        if (listIds == null || listIds.isEmpty()) return;
        User currentUser = securityUtils.getCurrentUser();

        BulkOperations ops = mongoTemplate.bulkOps(BulkOperations.BulkMode.UNORDERED, NoteList.class);
        boolean hasOps = false;
        for (int i = 0; i < listIds.size(); i++) {
            String listId = listIds.get(i);
            if (listId != null && ObjectId.isValid(listId)) {
                Query query = Query.query(Criteria.where("_id").is(new ObjectId(listId))
                        .and("userId").is(new ObjectId(currentUser.getId())));
                ops.updateOne(query, Update.update("sortOrder", i));
                hasOps = true;
            }
        }
        if (hasOps) {
            ops.execute();
        }
    }

    @Override
    // Chạy ngoài transaction của caller: lỗi trùng mã (DuplicateKeyException) trong transaction MongoDB sẽ hủy
    // cả transaction, khi đó không thể đọc lại hay thử mã khác. Ngoài transaction thì bắt lỗi và thử lại được.
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public NoteList getOrCreateNoteList(String identifier, String title, User user) {
        if (identifier != null && !identifier.trim().isEmpty()) {
            String trimmed = identifier.trim();
            if (ObjectId.isValid(trimmed)) {
                var byId = noteListRepository.findByIdAndUserId(trimmed, user.getId());
                if (byId.isPresent()) return byId.get();
            }
            var byCode = noteListRepository.findByCodeIgnoreCaseAndUserId(trimmed, user.getId());
            if (byCode.isPresent()) return byCode.get();

            var byTitle = noteListRepository.findByTitleIgnoreCaseAndUserId(trimmed, user.getId());
            if (byTitle.isPresent()) return byTitle.get();
        }

        if (title != null && !title.trim().isEmpty()) {
            String trimmedTitle = title.trim();
            return noteListRepository.findByTitleIgnoreCaseAndUserId(trimmedTitle, user.getId())
                    .orElseGet(() -> {
                        long count = noteListRepository.countByUserId(user.getId());
                        String code = generateNextAvailableCode(user.getId());
                        try {
                            return noteListRepository.save(
                                    NoteList.builder()
                                            .userId(user.getId())
                                            .title(trimmedTitle)
                                            .code(code)
                                            .codeLower(code.toLowerCase())
                                            .sortOrder((int) count)
                                            .build()
                            );
                        } catch (DuplicateKeyException e) {
                            return noteListRepository.findByTitleIgnoreCaseAndUserId(trimmedTitle, user.getId())
                                    .orElseGet(() -> {
                                        String retryCode = generateNextAvailableCode(user.getId());
                                        return noteListRepository.save(
                                                NoteList.builder()
                                                        .userId(user.getId())
                                                        .title(trimmedTitle)
                                                        .code(retryCode)
                                                        .codeLower(retryCode.toLowerCase())
                                                        .sortOrder((int) count)
                                                        .build()
                                        );
                                    });
                        }
                    });
        }

        return null;
    }

    /** Kiểm tra bài đọc có nội dung thực sự (chữ không rỗng hoặc chứa ít nhất 1 thẻ ảnh) để chống spam bài rỗng */
    private boolean hasMeaningfulPassageContent(String sanitizedHtml) {
        if (sanitizedHtml == null || sanitizedHtml.isBlank()) {
            return false;
        }
        if (sanitizedHtml.toLowerCase(Locale.ROOT).contains("<img")) {
            return true;
        }
        String plain = sanitizedHtml
                .replaceAll("<[^>]+>", " ")
                .replaceAll("&nbsp;", " ")
                .trim();
        return !plain.isEmpty();
    }

    private ReadingPassageResponse toPassageResponse(ReadingPassage rp) {
        return ReadingPassageResponse.builder()
                .id(rp.getId())
                .title(rp.getTitle())
                .content(rp.getContent())
                .wordCount(rp.getWordCount() != null ? rp.getWordCount() : countWords(rp.getContent()))
                .sortOrder(rp.getSortOrder())
                .createdAt(rp.getCreatedAt())
                .updatedAt(rp.getUpdatedAt())
                .questionStartNumber(rp.getQuestionStartNumber() != null ? rp.getQuestionStartNumber() : 1)
                .paragraphLabels(Boolean.TRUE.equals(rp.getParagraphLabels()))
                .examCategory(rp.getExamCategory())
                .topics(rp.getTopics() != null ? new ArrayList<>(rp.getTopics()) : new ArrayList<>())
                .questionGroups(rp.getQuestionGroups() != null ? rp.getQuestionGroups() : new ArrayList<>())
                .build();
    }

    @Override
    @Transactional
    public ReadingPassageResponse addPassage(String listId, ReadingPassageRequest request) {
        ObjectIdValidator.validate(listId, "Reading List");
        User currentUser = securityUtils.getCurrentUser();

        // Chỉ kiểm tra tồn tại & đếm số bài hiện có mà không tải toàn bộ HTML các bài khác
        Query metaQuery = Query.query(Criteria.where("_id").is(new ObjectId(listId))
                .and("userId").is(new ObjectId(currentUser.getId())));
        metaQuery.fields().include("_id").include("passages.id").include("passages.sortOrder");
        NoteList meta = mongoTemplate.findOne(metaQuery, NoteList.class);
        if (meta == null) {
            throw new ResourceNotFoundException("Không tìm thấy Reading List với ID: " + listId);
        }

        String pContent = request.getContent() != null ? HtmlSanitizer.sanitizeTipTapHtml(request.getContent()) : "";
        if (!hasMeaningfulPassageContent(pContent)) {
            throw new IllegalArgumentException("Nội dung bài đọc không được để trống.");
        }

        int existingCount = meta.getPassages() != null ? meta.getPassages().size() : 0;
        // [FIX update_v1] Giữ giới hạn 50 bài / danh sách như API cập nhật cả danh sách (@Size(max = 50))
        if (existingCount >= 50) {
            throw new IllegalArgumentException("Mỗi danh sách tối đa 50 bài đọc.");
        }
        int nextOrder = existingCount == 0 ? 0 : meta.getPassages().stream()
                .map(ReadingPassage::getSortOrder).filter(Objects::nonNull)
                .max(Integer::compare).orElse(existingCount - 1) + 1;
        String pTitle = (request.getTitle() != null && !request.getTitle().trim().isEmpty())
                ? request.getTitle().trim()
                : ("Bài đọc " + (nextOrder + 1));

        ReadingPassage rp = ReadingPassage.builder()
                .id(new ObjectId().toHexString())
                .title(pTitle)
                .content(pContent)
                .wordCount(countWords(pContent))
                .sortOrder(nextOrder)
                .examCategory(normalizeExamCategory(request.getExamCategory()))
                .topics(normalizeTopics(request.getTopics()))
                .build();

        Query pushQuery = Query.query(Criteria.where("_id").is(new ObjectId(listId))
                .and("userId").is(new ObjectId(currentUser.getId())));
        Update pushUpdate = new Update().push("passages", rp);
        mongoTemplate.updateFirst(pushQuery, pushUpdate, NoteList.class);

        return toPassageResponse(rp);
    }

    @Override
    @Transactional
    public ReadingPassageResponse updatePassage(String listId, String passageId, ReadingPassageRequest request) {
        ObjectIdValidator.validate(listId, "Reading List");
        if (passageId == null || passageId.isBlank()) {
            throw new IllegalArgumentException("ID bài đọc không hợp lệ.");
        }
        User currentUser = securityUtils.getCurrentUser();

        // Chỉ tải đúng 1 bài đọc bằng elemMatch projection để không đọc HTML các bài khác
        Query findQuery = Query.query(Criteria.where("_id").is(new ObjectId(listId))
                .and("userId").is(new ObjectId(currentUser.getId()))
                .and("passages.id").is(passageId));
        findQuery.fields().elemMatch("passages", Criteria.where("id").is(passageId));
        NoteList matched = mongoTemplate.findOne(findQuery, NoteList.class);
        if (matched == null || matched.getPassages() == null || matched.getPassages().isEmpty()) {
            throw new ResourceNotFoundException("Không tìm thấy bài đọc với ID: " + passageId);
        }

        ReadingPassage existing = matched.getPassages().get(0);
        boolean hasQuestions = existing.getQuestionGroups() != null && !existing.getQuestionGroups().isEmpty();

        String pContent = request.getContent() != null
                ? HtmlSanitizer.sanitizeTipTapHtml(request.getContent())
                : existing.getContent();
        if (!hasMeaningfulPassageContent(pContent) && !hasQuestions) {
            throw new IllegalArgumentException("Nội dung bài đọc không được để trống.");
        }

        String pTitle = (request.getTitle() != null && !request.getTitle().trim().isEmpty())
                ? request.getTitle().trim()
                : existing.getTitle();
        int wc = countWords(pContent);
        String resolvedExamCategory = request.getExamCategory() != null
                ? normalizeExamCategory(request.getExamCategory())
                : existing.getExamCategory();
        List<String> resolvedTopics = request.getTopics() != null
                ? normalizeTopics(request.getTopics())
                : (existing.getTopics() != null ? new ArrayList<>(existing.getTopics()) : new ArrayList<>());
        java.time.LocalDateTime now = java.time.LocalDateTime.now();

        Query updateQuery = Query.query(Criteria.where("_id").is(new ObjectId(listId))
                .and("userId").is(new ObjectId(currentUser.getId()))
                .and("passages.id").is(passageId));
        Update update = new Update()
                .set("passages.$.title", pTitle)
                .set("passages.$.content", pContent)
                .set("passages.$.wordCount", wc)
                .set("passages.$.examCategory", resolvedExamCategory)
                .set("passages.$.topics", resolvedTopics)
                .set("passages.$.updatedAt", now);
        mongoTemplate.updateFirst(updateQuery, update, NoteList.class);

        existing.setTitle(pTitle);
        existing.setContent(pContent);
        existing.setWordCount(wc);
        existing.setExamCategory(resolvedExamCategory);
        existing.setTopics(resolvedTopics);
        existing.setUpdatedAt(now);
        return toPassageResponse(existing);
    }

    @Override
    @Transactional
    public void deletePassage(String listId, String passageId) {
        ObjectIdValidator.validate(listId, "Reading List");
        if (passageId == null || passageId.isBlank()) {
            throw new IllegalArgumentException("ID bài đọc không hợp lệ.");
        }
        User currentUser = securityUtils.getCurrentUser();

        // Xác nhận bài đọc tồn tại bằng truy vấn có ánh xạ trường (passages.id -> tên trường thật trong MongoDB)
        Query existsQuery = Query.query(Criteria.where("_id").is(new ObjectId(listId))
                .and("userId").is(new ObjectId(currentUser.getId()))
                .and("passages.id").is(passageId));
        existsQuery.fields().include("_id");
        if (!mongoTemplate.exists(existsQuery, NoteList.class)) {
            throw new ResourceNotFoundException("Không tìm thấy bài đọc với ID: " + passageId);
        }

        // [FIX update_v1] $pull viết trực tiếp, khớp mọi cách lưu khóa của bài đọc nhúng
        // (Spring Data có thể lưu thuộc tính `id` thành `_id`, kiểu chuỗi hoặc ObjectId)
        List<org.bson.Document> idMatchers = new ArrayList<>();
        idMatchers.add(new org.bson.Document("_id", passageId));
        idMatchers.add(new org.bson.Document("id", passageId));
        if (ObjectId.isValid(passageId)) {
            idMatchers.add(new org.bson.Document("_id", new ObjectId(passageId)));
        }
        org.bson.Document pull = new org.bson.Document("$pull",
                new org.bson.Document("passages", new org.bson.Document("$or", idMatchers)));
        Query query = Query.query(Criteria.where("_id").is(new ObjectId(listId))
                .and("userId").is(new ObjectId(currentUser.getId())));
        var result = mongoTemplate.updateFirst(query, new org.springframework.data.mongodb.core.query.BasicUpdate(pull), NoteList.class);
        if (result.getModifiedCount() == 0) {
            throw new ResourceNotFoundException("Không tìm thấy bài đọc với ID: " + passageId);
        }
        readingShareCodeCleaner.revokeForPassages(currentUser.getId(), listId, Set.of(passageId));
    }

    @Override
    @Transactional
    public void reorderPassages(String listId, List<String> passageIds) {
        ObjectIdValidator.validate(listId, "Reading List");
        if (passageIds == null || passageIds.isEmpty()) return;
        User currentUser = securityUtils.getCurrentUser();

        Query exists = Query.query(Criteria.where("_id").is(new ObjectId(listId))
                .and("userId").is(new ObjectId(currentUser.getId())));
        if (!mongoTemplate.exists(exists, NoteList.class)) {
            throw new ResourceNotFoundException("Không tìm thấy Reading List với ID: " + listId);
        }

        // [FIX update_v1] Chỉ cập nhật sortOrder của từng bài bằng toán tử vị trí `$`, không đọc/ghi lại cả mảng
        // passages -> không ghi đè nội dung / highlight vừa được lưu song song. Hiển thị sắp theo sortOrder.
        BulkOperations ops = mongoTemplate.bulkOps(BulkOperations.BulkMode.UNORDERED, NoteList.class);
        int order = 0;
        for (String pid : new LinkedHashSet<>(passageIds)) {
            if (pid == null || pid.isBlank()) continue;
            Query q = Query.query(Criteria.where("_id").is(new ObjectId(listId))
                    .and("userId").is(new ObjectId(currentUser.getId()))
                    .and("passages.id").is(pid));
            ops.updateOne(q, new Update().set("passages.$.sortOrder", order++));
        }
        if (order > 0) ops.execute();
    }
}
