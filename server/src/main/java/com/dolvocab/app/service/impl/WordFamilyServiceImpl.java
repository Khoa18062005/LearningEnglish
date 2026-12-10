package com.dolvocab.app.service.impl;

import com.dolvocab.app.dto.response.WordFamilyResponse;
import com.dolvocab.app.entity.User;
import com.dolvocab.app.entity.Vocabulary;
import com.dolvocab.app.entity.WordFamily;
import com.dolvocab.app.entity.enums.PartOfSpeech;
import com.dolvocab.app.exception.ConflictException;
import com.dolvocab.app.exception.ResourceNotFoundException;
import com.dolvocab.app.repository.WordFamilyRepository;
import com.dolvocab.app.security.SecurityUtils;
import com.dolvocab.app.service.WordFamilyService;
import com.dolvocab.app.utils.ObjectIdValidator;
import lombok.RequiredArgsConstructor;
import org.bson.types.ObjectId;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class WordFamilyServiceImpl implements WordFamilyService {

    private final com.dolvocab.app.service.UserQuota userQuota; // [INPUT]
    private final WordFamilyRepository wordFamilyRepository;
    private final SecurityUtils securityUtils;
    private final MongoTemplate mongoTemplate;

    @Override
    @Transactional(readOnly = true)
    public List<WordFamilyResponse> getAllWordFamilies() {
        User currentUser = securityUtils.getCurrentUser();
        List<WordFamily> families = wordFamilyRepository.findAllByUserIdOrderByRootWordAsc(currentUser.getId());
        return mapToResponsesBatch(families, currentUser.getId());
    }

    @Override
    @Transactional(readOnly = true)
    public List<WordFamilyResponse> searchWordFamilies(String keyword) {
        User currentUser = securityUtils.getCurrentUser();
        List<WordFamily> families = wordFamilyRepository.findAllByUserIdOrderByRootWordAsc(currentUser.getId());
        List<WordFamilyResponse> responses = mapToResponsesBatch(families, currentUser.getId());
        if (keyword == null || keyword.trim().isEmpty()) {
            return responses;
        }

        String q = keyword.trim().toLowerCase();
        return responses.stream()
                .filter(wf -> (wf.getRootWord() != null && wf.getRootWord().toLowerCase().contains(q)) ||
                        (wf.getWords() != null && wf.getWords().stream().anyMatch(w -> w != null && w.toLowerCase().contains(q))))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public WordFamilyResponse getWordFamilyById(String id) {
        ObjectIdValidator.validate(id, "Word Family");
        User currentUser = securityUtils.getCurrentUser();
        WordFamily wf = wordFamilyRepository.findByIdAndUserId(id, currentUser.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy Word Family với ID: " + id));
        return mapToResponse(wf, currentUser.getId());
    }

    @Override
    @Transactional
    public WordFamily getOrCreateWordFamily(String rootWord, String description, User user) {
        if (rootWord == null || rootWord.trim().isEmpty()) {
            return null;
        }

        String trimmed = rootWord.trim();
        String lower = trimmed.toLowerCase();
        // Upsert nguyên tử: không ném DuplicateKeyException (lỗi này sẽ hủy luôn transaction MongoDB của caller)
        Query query = Query.query(Criteria.where("userId").is(new ObjectId(user.getId()))
                .and("rootWordLower").is(lower));
        Update update = new Update()
                .setOnInsert("rootWord", trimmed)
                .setOnInsert("memberOrder", new ArrayList<ObjectId>())
                .setOnInsert("createdAt", LocalDateTime.now());
        if (description != null) {
            update.setOnInsert("description", description);
        }
        return mongoTemplate.findAndModify(query, update,
                FindAndModifyOptions.options().upsert(true).returnNew(true), WordFamily.class);
    }

    @Override
    @Transactional
    public WordFamilyResponse createWordFamily(String rootWord, String description) {
        User currentUser = securityUtils.getCurrentUser();
        userQuota.checkWordFamilies(currentUser.getId());
        WordFamily wf = getOrCreateWordFamily(rootWord, description, currentUser);
        return mapToResponse(wf, currentUser.getId());
    }

    @Override
    @Transactional
    public WordFamilyResponse groupVocabsIntoWordFamily(String rootWord, String description, List<String> vocabIds) {
        if (rootWord == null || rootWord.trim().isEmpty()) {
            throw new IllegalArgumentException("Từ đại diện (rootWord) không được để trống");
        }
        User currentUser = securityUtils.getCurrentUser();
        WordFamily wf = getOrCreateWordFamily(rootWord.trim(), description, currentUser);
        if (wf == null) {
            throw new IllegalArgumentException("Không thể tạo Word Family");
        }

        if (vocabIds != null && !vocabIds.isEmpty()) {
            List<ObjectId> validObjectIds = vocabIds.stream()
                    .filter(id -> id != null && ObjectId.isValid(id))
                    .distinct()
                    .map(ObjectId::new)
                    .toList();

            if (!validObjectIds.isEmpty()) {
                Query attachQuery = Query.query(Criteria.where("userId").is(new ObjectId(currentUser.getId()))
                        .and("_id").in(validObjectIds));
                mongoTemplate.updateMulti(
                        attachQuery,
                        new Update().set("wordFamilyId", new ObjectId(wf.getId())),
                        Vocabulary.class
                );
            }
        }

        return mapToResponse(wf, currentUser.getId());
    }

    @Override
    @Transactional
    public WordFamilyResponse updateWordFamily(String id, String rootWord, String description, List<String> memberOrder) {
        ObjectIdValidator.validate(id, "Word Family");
        User currentUser = securityUtils.getCurrentUser();
        WordFamily wf = wordFamilyRepository.findByIdAndUserId(id, currentUser.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy Word Family với ID: " + id));

        if (rootWord != null && !rootWord.trim().isEmpty()) {
            String trimmedRoot = rootWord.trim();
            String rootLower = trimmedRoot.toLowerCase();
            wordFamilyRepository.findByRootWordLowerAndUserId(rootLower, currentUser.getId())
                    .filter(existing -> !existing.getId().equals(id))
                    .ifPresent(existing -> {
                        throw new ConflictException("Gia đình từ với từ gốc '" + trimmedRoot + "' đã tồn tại!");
                    });
            wf.setRootWord(trimmedRoot);
            wf.setRootWordLower(rootLower);
        }
        if (description != null) {
            wf.setDescription(description);
        }
        if (memberOrder != null) {
            // Chấp nhận cả vocab ObjectId lẫn tên từ (tự quy đổi sang ObjectId của thành viên trong family)
            Query vocabQuery = Query.query(Criteria.where("userId").is(new ObjectId(currentUser.getId()))
                    .and("wordFamilyId").is(new ObjectId(wf.getId())));
            List<Vocabulary> familyVocabs = mongoTemplate.find(vocabQuery, Vocabulary.class);

            List<String> resolvedIds = new ArrayList<>();
            for (String token : memberOrder) {
                if (token == null || token.isBlank()) continue;
                String trimmed = token.trim();
                if (ObjectId.isValid(trimmed)) {
                    if (!resolvedIds.contains(trimmed)) resolvedIds.add(trimmed);
                } else {
                    String lower = trimmed.toLowerCase();
                    familyVocabs.stream()
                            .filter(v -> v.getWord() != null && v.getWord().trim().toLowerCase().equals(lower))
                            .findFirst()
                            .ifPresent(v -> {
                                if (ObjectId.isValid(v.getId()) && !resolvedIds.contains(v.getId())) {
                                    resolvedIds.add(v.getId());
                                }
                            });
                }
            }
            wf.setMemberOrder(resolvedIds);
        }

        WordFamily saved;
        try {
            saved = wordFamilyRepository.save(wf);
        } catch (DuplicateKeyException e) {
            throw new ConflictException("Gia đình từ với từ gốc '" + wf.getRootWord() + "' đã tồn tại!");
        }
        return mapToResponse(saved, currentUser.getId());
    }

    @Override
    @Transactional
    public void deleteWordFamily(String id) {
        ObjectIdValidator.validate(id, "Word Family");
        User currentUser = securityUtils.getCurrentUser();
        WordFamily wf = wordFamilyRepository.findByIdAndUserId(id, currentUser.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy Word Family với ID: " + id));

        // M4-05: Cascade unset wordFamilyId on vocabularies
        Query unsetQuery = Query.query(Criteria.where("userId").is(new ObjectId(currentUser.getId()))
                .and("wordFamilyId").is(new ObjectId(id)));
        mongoTemplate.updateMulti(unsetQuery, new Update().unset("wordFamilyId"), Vocabulary.class);

        wordFamilyRepository.delete(wf);
    }

    /**
     * Nạp hàng loạt toàn bộ từ vựng thuộc các WordFamily trong 1 truy vấn duy nhất (loại bỏ N+1).
     */
    private List<WordFamilyResponse> mapToResponsesBatch(List<WordFamily> families, String userId) {
        if (families == null || families.isEmpty()) {
            return Collections.emptyList();
        }

        List<ObjectId> familyObjectIds = families.stream()
                .map(WordFamily::getId)
                .filter(id -> id != null && ObjectId.isValid(id))
                .map(ObjectId::new)
                .toList();

        Map<String, List<Vocabulary>> vocabsByFamilyId = new HashMap<>();
        if (!familyObjectIds.isEmpty() && ObjectId.isValid(userId)) {
            Query vocabQuery = Query.query(Criteria.where("userId").is(new ObjectId(userId))
                    .and("wordFamilyId").in(familyObjectIds));
            vocabQuery.fields()
                    .include("_id")
                    .include("word")
                    .include("wordFamilyId")
                    .include("forms.partOfSpeech")
                    .include("meaning")
                    .include("phonetic")
                    .include("imageUrl");
            List<Vocabulary> allVocabs = mongoTemplate.find(vocabQuery, Vocabulary.class);
            for (Vocabulary v : allVocabs) {
                if (v.getWordFamilyId() != null) {
                    vocabsByFamilyId.computeIfAbsent(v.getWordFamilyId(), k -> new ArrayList<>()).add(v);
                }
            }
        }

        List<WordFamilyResponse> results = new ArrayList<>(families.size());
        for (WordFamily wf : families) {
            results.add(buildWordFamilyResponse(wf, vocabsByFamilyId.getOrDefault(wf.getId(), Collections.emptyList())));
        }
        return results;
    }

    private WordFamilyResponse mapToResponse(WordFamily wf, String userId) {
        Query vocabQuery = Query.query(Criteria.where("userId").is(new ObjectId(userId))
                .and("wordFamilyId").is(new ObjectId(wf.getId())));
        vocabQuery.fields()
                .include("_id")
                .include("word")
                .include("wordFamilyId")
                .include("forms.partOfSpeech")
                .include("meaning")
                .include("phonetic")
                .include("imageUrl");
        List<Vocabulary> vocabularies = mongoTemplate.find(vocabQuery, Vocabulary.class);
        return buildWordFamilyResponse(wf, vocabularies);
    }

    private WordFamilyResponse buildWordFamilyResponse(WordFamily wf, List<Vocabulary> vocabularies) {
        List<String> words = new ArrayList<>();
        List<WordFamilyResponse.MemberVocabResponse> memberVocabs = new ArrayList<>();

        for (Vocabulary v : vocabularies) {
            words.add(v.getWord());

            String pos = "v";
            String posLabel = "Verb";
            if (v.getForms() != null && !v.getForms().isEmpty()) {
                pos = formatPosBadge(v.getForms().get(0).getPartOfSpeech());
                posLabel = formatPosLabel(v.getForms().get(0).getPartOfSpeech());
            }

            memberVocabs.add(WordFamilyResponse.MemberVocabResponse.builder()
                    .id(v.getId())
                    .word(v.getWord())
                    .pos(pos)
                    .posLabel(posLabel)
                    .meaning(v.getMeaning())
                    .phonetic(v.getPhonetic())
                    .imageUrl(v.getImageUrl())
                    .build());
        }

        // Apply custom ordering if memberOrder exists
        List<String> orderList = wf.getMemberOrder();
        if (orderList != null && !orderList.isEmpty()) {
            memberVocabs.sort((a, b) -> {
                int indexA = orderList.indexOf(a.getId());
                if (indexA == -1) indexA = orderList.indexOf(a.getWord());
                int indexB = orderList.indexOf(b.getId());
                if (indexB == -1) indexB = orderList.indexOf(b.getWord());
                if (indexA == -1 && indexB == -1) return 0;
                if (indexA == -1) return 1;
                if (indexB == -1) return -1;
                return Integer.compare(indexA, indexB);
            });
            words = new ArrayList<>(memberVocabs.stream().map(WordFamilyResponse.MemberVocabResponse::getWord).toList());
        }

        String memberOrderStr = orderList != null ? String.join(",", orderList) : "";

        return WordFamilyResponse.builder()
                .id(wf.getId())
                .rootWord(wf.getRootWord())
                .description(wf.getDescription())
                .memberOrder(memberOrderStr)
                .createdAt(wf.getCreatedAt())
                .words(words)
                .memberVocabs(memberVocabs)
                .build();
    }

    private String formatPosBadge(PartOfSpeech pos) {
        if (pos == null) return "v";
        return switch (pos) {
            case N -> "n";
            case V -> "v";
            case ADJ -> "adj";
            case ADV -> "adv";
            case IDIOM -> "idiom";
            default -> pos.name().toLowerCase();
        };
    }

    private String formatPosLabel(PartOfSpeech pos) {
        if (pos == null) return "Verb";
        return switch (pos) {
            case N -> "Noun";
            case V -> "Verb";
            case ADJ -> "Adjective";
            case ADV -> "Adverb";
            case IDIOM -> "Idioms";
            default -> pos.getDescription();
        };
    }
}
