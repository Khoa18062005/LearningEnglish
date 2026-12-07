package com.dolvocab.app.config;

import lombok.RequiredArgsConstructor;
import org.bson.Document;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.data.domain.Sort.Direction;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.index.Index;
import org.springframework.data.mongodb.core.index.IndexInfo;
import org.springframework.data.mongodb.core.index.IndexOperations;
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

            // 9. [READING] reading_share_codes: mã duy nhất; tìm mã hiệu lực theo bài đọc; thu hồi theo danh sách (zdocument/reading.md mục 14.5)
            ensureIndexSafely("reading_share_codes", new Index().on("code", Direction.ASC).unique());
            ensureIndexSafely("reading_share_codes", new Index().on("ownerUserId", Direction.ASC).on("passageId", Direction.ASC).on("active", Direction.ASC));
            ensureIndexSafely("reading_share_codes", new Index().on("ownerUserId", Direction.ASC).on("noteListId", Direction.ASC));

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

    /**
     * Nâng index thường cũ lên unique index mà không làm mất index:
     * 1. Có bản ghi trùng thì giữ nguyên index cũ, chỉ cảnh báo (cần dọn dữ liệu trước).
     * 2. Tạo unique index trước; thành công mới gỡ index cũ.
     * 3. Nếu MongoDB không cho hai index cùng khóa: gỡ index cũ rồi tạo lại; tạo lỗi thì khôi phục index cũ.
     */
    private void ensureUniqueIndexUpgradingOld(String collection, String legacyNonUniqueName, Index uniqueIndex) {
        IndexOperations ops = mongoTemplate.indexOps(collection);
        Document keys = uniqueIndex.getIndexKeys();
        String uniqueName = String.valueOf(uniqueIndex.getIndexOptions().get("name"));
        try {
            List<IndexInfo> existing = ops.getIndexInfo();
            boolean hasUnique = existing.stream().anyMatch(info -> uniqueName.equals(info.getName()));
            boolean hasLegacy = existing.stream()
                    .anyMatch(info -> legacyNonUniqueName.equals(info.getName()) && !info.isUnique());

            if (hasUnique) {
                if (hasLegacy) dropIndexQuietly(collection, legacyNonUniqueName);
                return;
            }

            long duplicateGroups = countDuplicateGroups(collection, keys);
            if (duplicateGroups > 0) {
                log.warn("Collection '{}' đang có {} nhóm bản ghi trùng theo khóa {}. Giữ nguyên index cũ, "
                        + "chưa tạo unique index '{}'. Hãy dọn dữ liệu trùng rồi khởi động lại server.",
                        collection, duplicateGroups, keys.keySet(), uniqueName);
                return;
            }

            try {
                ops.ensureIndex(uniqueIndex);
            } catch (Exception conflict) {
                if (!hasLegacy) throw conflict;
                // MongoDB không cho tạo song song với index cũ cùng khóa: gỡ index cũ rồi thử lại, lỗi thì khôi phục
                log.info("Không tạo được '{}' song song với index cũ '{}' ({}), chuyển sang gỡ rồi tạo lại.",
                        uniqueName, legacyNonUniqueName, conflict.getMessage());
                ops.dropIndex(legacyNonUniqueName);
                try {
                    ops.ensureIndex(uniqueIndex);
                } catch (Exception e) {
                    ops.ensureIndex(buildPlainIndex(keys, legacyNonUniqueName));
                    log.warn("Tạo unique index '{}' trên '{}' thất bại, đã khôi phục index cũ '{}': {}",
                            uniqueName, collection, legacyNonUniqueName, e.getMessage());
                    return;
                }
                log.info("Đã nâng index '{}' thành unique index '{}' trên '{}'.", legacyNonUniqueName, uniqueName, collection);
                return;
            }

            if (hasLegacy) {
                dropIndexQuietly(collection, legacyNonUniqueName);
                log.info("Đã nâng index '{}' thành unique index '{}' trên '{}'.", legacyNonUniqueName, uniqueName, collection);
            }
        } catch (Exception e) {
            log.warn("Không thể tạo unique index '{}' trên collection '{}': {}", uniqueName, collection, e.getMessage());
        }
    }

    /** Đếm số nhóm bản ghi trùng theo các trường của unique index (chỉ xét giá trị chuỗi, khớp partial filter) */
    private long countDuplicateGroups(String collection, Document keys) {
        Document match = new Document();
        Document groupId = new Document();
        for (String field : keys.keySet()) {
            if (!"userId".equals(field)) {
                match.append(field, new Document("$type", "string"));
            }
            groupId.append(field.replace('.', '_'), "$" + field);
        }
        List<Document> pipeline = List.of(
                new Document("$match", match),
                new Document("$group", new Document("_id", groupId).append("n", new Document("$sum", 1))),
                new Document("$match", new Document("n", new Document("$gt", 1))),
                new Document("$count", "groups"));
        Document result = mongoTemplate.getCollection(collection).aggregate(pipeline).first();
        return result == null ? 0 : ((Number) result.get("groups")).longValue();
    }

    private Index buildPlainIndex(Document keys, String name) {
        Index index = new Index().named(name);
        for (String field : keys.keySet()) {
            Object dir = keys.get(field);
            index.on(field, dir instanceof Number n && n.intValue() < 0 ? Direction.DESC : Direction.ASC);
        }
        return index;
    }

    private void dropIndexQuietly(String collection, String indexName) {
        try {
            mongoTemplate.indexOps(collection).dropIndex(indexName);
        } catch (Exception e) {
            log.warn("Không gỡ được index cũ '{}' trên '{}': {}", indexName, collection, e.getMessage());
        }
    }
}
