package com.dolvocab.app.service;

import com.dolvocab.app.dto.request.NoteListCreateRequest;
import com.dolvocab.app.dto.request.ReadingPassageRequest;
import com.dolvocab.app.entity.*;
import com.dolvocab.app.entity.enums.QuestionType;
import com.dolvocab.app.repository.NoteFolderRepository;
import com.dolvocab.app.repository.NoteListRepository;
import com.dolvocab.app.repository.VocabularyRepository;
import com.dolvocab.app.security.SecurityUtils;
import com.dolvocab.app.service.impl.NoteListDeletionHelper;
import com.dolvocab.app.service.impl.NoteListServiceImpl;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.mongodb.core.MongoTemplate;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * Lưu danh sách (sửa nội dung, highlight, đổi thứ tự tab) không được xóa câu hỏi;
 * bài đọc bị gỡ khỏi danh sách thì thu hồi mã chia sẻ. zdocument/reading.md mục 5.3, 14.8
 */
@ExtendWith(MockitoExtension.class)
class NoteListQuestionPreservationTest {

    @Mock private NoteListRepository noteListRepository;
    @Mock private NoteFolderRepository noteFolderRepository;
    @Mock private VocabularyRepository vocabularyRepository;
    @Mock private SecurityUtils securityUtils;
    @Mock private MongoTemplate mongoTemplate;
    @Mock private NoteListDeletionHelper noteListDeletionHelper;
    @Mock private ReadingShareCodeCleaner readingShareCodeCleaner;

    @Mock
    private com.dolvocab.app.service.UserQuota userQuota; // [INPUT] giới hạn dữ liệu mỗi tài khoản

    @InjectMocks
    private NoteListServiceImpl noteListService;

    @Test
    @DisplayName("Cập nhật danh sách giữ nguyên bộ câu hỏi và thu hồi mã của bài đọc bị gỡ")
    void updateKeepsQuestionsAndRevokesRemoved() {
        String userId = new ObjectId().toHexString();
        String listId = new ObjectId().toHexString();
        when(securityUtils.getCurrentUser()).thenReturn(User.builder().id(userId).email("a@b.c").build());

        QuestionGroup group = QuestionGroup.builder()
                .type(QuestionType.TRUE_FALSE_NOT_GIVEN)
                .questions(new ArrayList<>(List.of(ReadingQuestion.builder().prompt("X").correctValue("TRUE").build())))
                .build();
        ReadingPassage kept = ReadingPassage.builder().id(new ObjectId().toHexString()).title("Bài 1")
                .content("<p>Hello world</p>").questionStartNumber(14)
                .questionGroups(new ArrayList<>(List.of(group))).build();
        ReadingPassage removed = ReadingPassage.builder().id(new ObjectId().toHexString()).title("Bài 2")
                .content("<p>Bye</p>").build();
        NoteList list = NoteList.builder().id(listId).userId(userId).title("List").code("LIST 01")
                .passages(new ArrayList<>(List.of(kept, removed))).build();

        when(noteListRepository.findByIdAndUserId(listId, userId)).thenReturn(Optional.of(list));
        when(noteListRepository.save(any(NoteList.class))).thenAnswer(inv -> inv.getArgument(0));

        // Client chỉ gửi lại bài 1 (đã sửa nội dung, có highlight), không gửi câu hỏi
        NoteListCreateRequest request = NoteListCreateRequest.builder()
                .title("List")
                .passages(List.of(ReadingPassageRequest.builder()
                        .id(kept.getId()).title("Bài 1").content("<p>Hello <mark>world</mark></p>").build()))
                .build();

        noteListService.updateNoteList(listId, request);

        ArgumentCaptor<NoteList> saved = ArgumentCaptor.forClass(NoteList.class);
        verify(noteListRepository).save(saved.capture());
        List<ReadingPassage> passages = saved.getValue().getPassages();
        assertEquals(1, passages.size());
        assertEquals(kept.getId(), passages.get(0).getId());
        assertEquals(14, passages.get(0).getQuestionStartNumber());
        assertEquals(1, passages.get(0).getQuestionGroups().size());
        assertEquals("X", passages.get(0).getQuestionGroups().get(0).getQuestions().get(0).getPrompt());

        @SuppressWarnings("unchecked")
        ArgumentCaptor<Collection<String>> revoked = ArgumentCaptor.forClass(Collection.class);
        verify(readingShareCodeCleaner).revokeForPassages(eq(userId), eq(listId), revoked.capture());
        assertEquals(List.of(removed.getId()), new ArrayList<>(revoked.getValue()));
    }
}
