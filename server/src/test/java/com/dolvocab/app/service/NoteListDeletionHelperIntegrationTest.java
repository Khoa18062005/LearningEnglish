package com.dolvocab.app.service;

import com.dolvocab.app.dto.response.DeleteResultResponse;
import com.dolvocab.app.entity.NoteList;
import com.dolvocab.app.entity.Vocabulary;
import com.dolvocab.app.entity.WordFamily;
import com.dolvocab.app.service.impl.NoteListDeletionHelper;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.data.mongo.DataMongoTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Import;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.testcontainers.containers.MongoDBContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Kiểm thử xóa danh sách / thư mục với MongoDB thật.
 * Quy tắc: khi xóa kèm từ vựng, chỉ xóa từ vựng không còn thuộc danh sách nào khác.
 * Cần Docker đang chạy; nếu không có Docker, lớp test này tự động được bỏ qua.
 */
@DataMongoTest
@Import({NoteListDeletionHelper.class, com.dolvocab.app.service.ReadingShareCodeCleaner.class})
@Testcontainers(disabledWithoutDocker = true)
class NoteListDeletionHelperIntegrationTest {

    @Container
    @ServiceConnection
    static MongoDBContainer mongo = new MongoDBContainer("mongo:7.0");

    @Autowired
    private MongoTemplate mongoTemplate;

    @Autowired
    private NoteListDeletionHelper helper;

    private final String userId = new ObjectId().toHexString();
    private final String otherUserId = new ObjectId().toHexString();

    private String list1;
    private String list2;

    @BeforeEach
    void setUp() {
        mongoTemplate.dropCollection(Vocabulary.class);
        mongoTemplate.dropCollection(NoteList.class);
        mongoTemplate.dropCollection(WordFamily.class);
        list1 = saveList(userId, "LIST01");
        list2 = saveList(userId, "LIST02");
    }

    private String saveList(String ownerId, String code) {
        NoteList list = NoteList.builder().userId(ownerId).title(code).code(code).sortOrder(0).build();
        return mongoTemplate.save(list).getId();
    }

    private String saveVocab(String ownerId, String word, String... listIds) {
        Vocabulary vocab = Vocabulary.builder()
                .userId(ownerId)
                .word(word)
                .wordLower(word.toLowerCase())
                .noteListIds(new ArrayList<>(List.of(listIds)))
                .build();
        return mongoTemplate.save(vocab).getId();
    }

    private Vocabulary findVocab(String id) {
        return mongoTemplate.findById(id, Vocabulary.class);
    }

    @Test
    @DisplayName("Xóa danh sách giữ từ vựng: chỉ gỡ ID danh sách khỏi từ vựng")
    void deleteListKeepVocab() {
        String onlyInList1 = saveVocab(userId, "lease", list1);
        String inBoth = saveVocab(userId, "rent", list1, list2);

        DeleteResultResponse result = helper.deleteLists(userId, List.of(list1), false);

        assertThat(result.getDeletedListCount()).isEqualTo(1);
        assertThat(result.getDeletedVocabCount()).isZero();
        assertThat(result.getKeptVocabCount()).isEqualTo(2);
        assertThat(mongoTemplate.findById(list1, NoteList.class)).isNull();
        assertThat(findVocab(onlyInList1).getNoteListIds()).isEmpty();
        assertThat(findVocab(inBoth).getNoteListIds()).containsExactly(list2);
    }

    @Test
    @DisplayName("Xóa danh sách kèm từ vựng: từ vựng còn ở danh sách khác được giữ lại")
    void deleteListWithVocabKeepsSharedWords() {
        String onlyInList1 = saveVocab(userId, "lease", list1);
        String inBoth = saveVocab(userId, "rent", list1, list2);
        String onlyInList2 = saveVocab(userId, "hire", list2);
        WordFamily family = mongoTemplate.save(WordFamily.builder()
                .userId(userId).rootWord("lease").rootWordLower("lease")
                .memberOrder(new ArrayList<>(List.of(onlyInList1, inBoth))).build());

        DeleteResultResponse result = helper.deleteLists(userId, List.of(list1), true);

        assertThat(result.getDeletedVocabCount()).isEqualTo(1);
        assertThat(result.getKeptVocabCount()).isEqualTo(1);
        assertThat(findVocab(onlyInList1)).isNull();
        assertThat(findVocab(inBoth).getNoteListIds()).containsExactly(list2);
        assertThat(findVocab(onlyInList2).getNoteListIds()).containsExactly(list2);
        assertThat(mongoTemplate.findById(family.getId(), WordFamily.class).getMemberOrder())
                .containsExactly(inBoth);
    }

    @Test
    @DisplayName("Xóa nhiều danh sách (thư mục) kèm từ vựng: từ vựng chỉ nằm trong các danh sách đó bị xóa")
    void deleteSeveralListsWithVocab() {
        String list3 = saveList(userId, "LIST03");
        String inBoth = saveVocab(userId, "rent", list1, list2);
        String alsoOutside = saveVocab(userId, "lease", list1, list3);
        String notLinked = saveVocab(userId, "employ");

        DeleteResultResponse result = helper.deleteLists(userId, List.of(list1, list2), true);

        assertThat(result.getDeletedListCount()).isEqualTo(2);
        assertThat(findVocab(inBoth)).isNull();
        assertThat(findVocab(alsoOutside).getNoteListIds()).containsExactly(list3);
        assertThat(findVocab(notLinked)).isNotNull();
        assertThat(mongoTemplate.findById(list3, NoteList.class)).isNotNull();
    }

    @Test
    @DisplayName("Không đụng tới dữ liệu của user khác")
    void doesNotTouchOtherUsers() {
        String otherList = saveList(otherUserId, "LIST01");
        String otherVocab = saveVocab(otherUserId, "lease", list1);

        helper.deleteLists(userId, List.of(list1, otherList), true);

        assertThat(mongoTemplate.findById(otherList, NoteList.class)).isNotNull();
        assertThat(findVocab(otherVocab)).isNotNull();
        assertThat(findVocab(otherVocab).getNoteListIds()).containsExactly(list1);
    }
}
