package com.dolvocab.app.config;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.data.domain.Sort.Direction;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.index.Index;
import org.springframework.data.mongodb.core.index.IndexInfo;
import org.springframework.data.mongodb.core.index.PartialIndexFilter;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.List;

@Component
@RequiredArgsConstructor
@Slf4j
public class MongoIndexConfig implements CommandLineRunner {

    private static final int BSON_TYPE_STRING = 2;

    private final MongoTemplate mongoTemplate;

    @Override
    public void run(String... args) {
        try {
            log.info("Bắt đầu khởi tạo các MongoDB Indexes...");

            // 1. users
            ensureIndexSafely("users", new Index().on("email", Direction.ASC).unique());

            // 2. vocabularies
            ensureIndexSafely("vocabularies", new Index().on("userId", Direction.ASC).on("_id", Direction.DESC));
            // Unique (userId, wordLower, pos) để chặn trùng thẻ cùng từ & cùng từ loại khi gửi song song
            ensureUniqueIndexUpgradingOld("vocabularies",
                    "userId_1_wordLower_1_pos_1",
                    new Index().on("userId", Direction.ASC).on("wordLower", Direction.ASC).on("pos", Direction.ASC)
                            .named("uniq_vocab_user_word_pos")
                            .unique()
                            .partial(PartialIndexFilter.of(
                                    Criteria.where("wordLower").type(BSON_TYPE_STRING)
                                            .and("pos").type(BSON_TYPE_STRING)
                            )));
            ensureIndexSafely("vocabularies", new Index().on("userId", Direction.ASC).on("categoryIds", Direction.ASC));
            ensureIndexSafely("vocabularies", new Index().on("userId", Direction.ASC).on("noteListIds", Direction.ASC));
            ensureIndexSafely("vocabularies", new Index().on("userId", Direction.ASC).on("wordFamilyId", Direction.ASC));
            ensureIndexSafely("vocabularies", new Index().on("userId", Direction.ASC).on("forms.partOfSpeech", Direction.ASC));

            // 3. categories
            ensureIndexSafely("categories", new Index().on("userId", Direction.ASC).on("nameLower", Direction.ASC).unique());

            // 4. word_families
            ensureIndexSafely("word_families", new Index().on("userId", Direction.ASC).on("rootWordLower", Direction.ASC).unique());

            // 5. note_folders (partial unique khi code là chuỗi để vẫn cho phép nhiều thư mục không đặt mã)
            ensureIndexSafely("note_folders", new Index().on("userId", Direction.ASC).on("sortOrder", Direction.ASC));
            ensureUniqueIndexUpgradingOld("note_folders",
                    "userId_1_code_1",
                    new Index().on("userId", Direction.ASC).on("code", Direction.ASC)
                            .named("uniq_notefolder_user_code")
                            .unique()
                            .partial(PartialIndexFilter.of(Criteria.where("code").type(BSON_TYPE_STRING))));

            // 6. note_lists
            ensureIndexSafely("note_lists", new Index().on("userId", Direction.ASC).on("sortOrder", Direction.ASC));
            ensureIndexSafely("note_lists", new Index().on("userId", Direction.ASC).on("folderId", Direction.ASC).on("sortOrder", Direction.ASC));
            ensureUniqueIndexUpgradingOld("note_lists",
                    "userId_1_codeLower_1",
                    new Index().on("userId", Direction.ASC).on("codeLower", Direction.ASC)
                            .named("uniq_notelist_user_codelower")
                            .unique()
                            .partial(PartialIndexFilter.of(Criteria.where("codeLower").type(BSON_TYPE_STRING))));

            // 7. otp_verifications
            ensureIndexSafely("otp_verifications", new Index().on("email", Direction.ASC));
            ensureIndexSafely("otp_verifications", new Index().on("expiresAt", Direction.ASC).expire(Duration.ZERO));

            // 8. refresh_tokens: tra theo mã băm, thu hồi theo user/familyId, tự xóa khi hết hạn
            ensureIndexSafely("refresh_tokens", new Index().on("tokenHash", Direction.ASC).unique());
            ensureIndexSafely("refresh_tokens", new Index().on("userId", Direction.ASC));
            ensureIndexSafely("refresh_tokens", new Index().on("familyId", Direction.ASC));
            ensureIndexSafely("refresh_tokens", new Index().on("expiresAt", Direction.ASC).expire(Duration.ZERO));

            log.info("Khởi tạo MongoDB Indexes hoàn tất thành công.");
        } catch (Exception e) {
            log.warn("Không thể tự động khởi tạo một số MongoDB index (vui lòng kiểm tra kết nối MongoDB): {}", e.getMessage());
        }
    }

    private void ensureIndexSafely(String collection, Index index) {
        try {
            mongoTemplate.indexOps(collection).ensureIndex(index);
        } catch (Exception e) {
            log.warn("Không thể tạo index trên collection '{}': {}", collection, e.getMessage());
        }
    }

    private void ensureUniqueIndexUpgradingOld(String collection, String legacyNonUniqueName, Index uniqueIndex) {
        try {
            List<IndexInfo> existingIndexes = mongoTemplate.indexOps(collection).getIndexInfo();
            boolean hasLegacyNonUnique = existingIndexes.stream()
                    .anyMatch(info -> legacyNonUniqueName.equals(info.getName()) && !info.isUnique());
            if (hasLegacyNonUnique) {
                mongoTemplate.indexOps(collection).dropIndex(legacyNonUniqueName);
                log.info("Đã gỡ index không duy nhất cũ '{}' trên '{}' để nâng cấp sang unique index.", legacyNonUniqueName, collection);
            }
            mongoTemplate.indexOps(collection).ensureIndex(uniqueIndex);
        } catch (Exception e) {
            log.warn("Không thể tạo unique index trên collection '{}' (có thể dữ liệu hiện tại đang có bản ghi trùng): {}",
                    collection, e.getMessage());
        }
    }
}
