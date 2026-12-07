package com.dolvocab.app.service.impl;

import com.dolvocab.app.dto.response.DeleteResultResponse;
import com.dolvocab.app.entity.NoteList;
import com.dolvocab.app.entity.Vocabulary;
import com.dolvocab.app.entity.WordFamily;
import lombok.RequiredArgsConstructor;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Xóa một hoặc nhiều danh sách cùng các liên kết từ vựng.
 * Dùng chung cho xóa danh sách lẻ và xóa thư mục; phải được gọi bên trong một transaction.
 */
@Component
@RequiredArgsConstructor
public class NoteListDeletionHelper {

    private final MongoTemplate mongoTemplate;
    private final com.dolvocab.app.service.ReadingShareCodeCleaner readingShareCodeCleaner;

    /**
     * @param userId               chủ sở hữu, mọi thao tác đều lọc theo user này
     * @param listIds              ID các danh sách cần xóa (đã kiểm tra thuộc user)
     * @param deleteExclusiveVocab true: xóa luôn các từ vựng chỉ thuộc các danh sách này.
     *                             Từ vựng còn nằm trong danh sách khác chỉ được gỡ liên kết.
     */
    public DeleteResultResponse deleteLists(String userId, Collection<String> listIds, boolean deleteExclusiveVocab) {
        if (listIds == null || listIds.isEmpty()) {
            return new DeleteResultResponse();
        }

        ObjectId uid = new ObjectId(userId);
        Set<String> listIdSet = new HashSet<>(listIds);
        List<ObjectId> listOids = listIdSet.stream().map(ObjectId::new).toList();

        // Lấy các từ vựng đang gắn với danh sách bị xóa (chỉ cần _id và noteListIds)
        Query linkedQuery = Query.query(Criteria.where("userId").is(uid).and("noteListIds").in(listOids));
        linkedQuery.fields().include("_id").include("noteListIds");
        List<Vocabulary> linkedVocabs = mongoTemplate.find(linkedQuery, Vocabulary.class);

        List<ObjectId> vocabToDelete = new ArrayList<>();
        if (deleteExclusiveVocab) {
            for (Vocabulary vocab : linkedVocabs) {
                List<String> ownLists = vocab.getNoteListIds();
                if (ownLists != null && listIdSet.containsAll(ownLists)) {
                    vocabToDelete.add(new ObjectId(vocab.getId()));
                }
            }
        }
        long keptVocabCount = linkedVocabs.size() - vocabToDelete.size();

        if (!vocabToDelete.isEmpty()) {
            mongoTemplate.updateMulti(
                    Query.query(Criteria.where("userId").is(uid).and("memberOrder").in(vocabToDelete)),
                    new Update().pullAll("memberOrder", vocabToDelete.toArray()),
                    WordFamily.class);
            mongoTemplate.remove(
                    Query.query(Criteria.where("userId").is(uid).and("_id").in(vocabToDelete)),
                    Vocabulary.class);
        }

        if (keptVocabCount > 0) {
            mongoTemplate.updateMulti(
                    Query.query(Criteria.where("userId").is(uid).and("noteListIds").in(listOids)),
                    new Update().pullAll("noteListIds", listOids.toArray()),
                    Vocabulary.class);
        }

        // [READING] Xóa danh sách thì thu hồi mã chia sẻ của mọi bài đọc trong đó (zdocument/reading.md mục 14.8)
        readingShareCodeCleaner.revokeForLists(userId, listIdSet);

        long deletedListCount = mongoTemplate.remove(
                Query.query(Criteria.where("userId").is(uid).and("_id").in(listOids)),
                NoteList.class).getDeletedCount();

        return DeleteResultResponse.builder()
                .deletedListCount(deletedListCount)
                .deletedVocabCount(vocabToDelete.size())
                .keptVocabCount(keptVocabCount)
                .build();
    }
}
