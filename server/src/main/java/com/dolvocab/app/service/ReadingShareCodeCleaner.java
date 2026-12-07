package com.dolvocab.app.service;

import com.dolvocab.app.entity.ReadingShareCode;
import lombok.RequiredArgsConstructor;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.Collection;

/**
 * Thu hồi mã chia sẻ khi bài đọc / danh sách gốc bị xóa (zdocument/reading.md mục 14.3, 14.8).
 * Tách riêng để NoteListServiceImpl và NoteListDeletionHelper dùng chung mà không phụ thuộc vòng với service chia sẻ.
 */
@Component
@RequiredArgsConstructor
public class ReadingShareCodeCleaner {

    private final MongoTemplate mongoTemplate;

    /** Thu hồi mã của các bài đọc thuộc một danh sách */
    public void revokeForPassages(String ownerUserId, String noteListId, Collection<String> passageIds) {
        if (passageIds == null || passageIds.isEmpty() || !ObjectId.isValid(ownerUserId) || !ObjectId.isValid(noteListId)) return;
        Query query = Query.query(Criteria.where("ownerUserId").is(new ObjectId(ownerUserId))
                .and("noteListId").is(new ObjectId(noteListId))
                .and("passageId").in(passageIds)
                .and("active").is(true));
        mongoTemplate.updateMulti(query, revokeUpdate(), ReadingShareCode.class);
    }

    /** Thu hồi mã của mọi bài đọc thuộc các danh sách bị xóa */
    public void revokeForLists(String ownerUserId, Collection<String> noteListIds) {
        if (noteListIds == null || noteListIds.isEmpty() || !ObjectId.isValid(ownerUserId)) return;
        Query query = Query.query(Criteria.where("ownerUserId").is(new ObjectId(ownerUserId))
                .and("noteListId").in(noteListIds.stream().filter(ObjectId::isValid).map(ObjectId::new).toList())
                .and("active").is(true));
        mongoTemplate.updateMulti(query, revokeUpdate(), ReadingShareCode.class);
    }

    private static Update revokeUpdate() {
        return new Update().set("active", false).set("revokedAt", LocalDateTime.now());
    }
}
