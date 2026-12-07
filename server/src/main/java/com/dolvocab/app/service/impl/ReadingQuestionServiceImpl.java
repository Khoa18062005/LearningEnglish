package com.dolvocab.app.service.impl;

import com.dolvocab.app.dto.request.ParseQuestionsRequest;
import com.dolvocab.app.dto.request.ReadingQuestionSetRequest;
import com.dolvocab.app.dto.response.ParsedQuestionsResponse;
import com.dolvocab.app.dto.response.ReadingQuestionSetResponse;
import com.dolvocab.app.entity.NoteList;
import com.dolvocab.app.entity.QuestionGroup;
import com.dolvocab.app.entity.ReadingPassage;
import com.dolvocab.app.entity.User;
import com.dolvocab.app.entity.enums.QuestionType;
import com.dolvocab.app.exception.ResourceNotFoundException;
import com.dolvocab.app.repository.NoteListRepository;
import com.dolvocab.app.security.SecurityUtils;
import com.dolvocab.app.service.ReadingQuestionService;
import com.dolvocab.app.utils.ObjectIdValidator;
import com.dolvocab.app.utils.ReadingQuestionParser;
import com.dolvocab.app.utils.ReadingQuestionValidator;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Service
@RequiredArgsConstructor
public class ReadingQuestionServiceImpl implements ReadingQuestionService {

    private final NoteListRepository noteListRepository;
    private final SecurityUtils securityUtils;

    @Override
    @Transactional(readOnly = true)
    public ReadingQuestionSetResponse getQuestions(String listId, String passageId) {
        User currentUser = securityUtils.getCurrentUser();
        NoteList list = findOwnedList(listId, currentUser.getId());
        return toResponse(findPassage(list, passageId));
    }

    @Override
    @Transactional
    public ReadingQuestionSetResponse saveQuestions(String listId, String passageId, ReadingQuestionSetRequest request) {
        User currentUser = securityUtils.getCurrentUser();
        NoteList list = findOwnedList(listId, currentUser.getId());
        ReadingPassage passage = findPassage(list, passageId);

        List<QuestionGroup> groups = ReadingQuestionValidator.toEntities(request.getGroups());
        passage.setQuestionStartNumber(request.getQuestionStartNumber() != null ? request.getQuestionStartNumber() : 1);
        passage.setQuestionGroups(groups);
        passage.setParagraphLabels(Boolean.TRUE.equals(request.getParagraphLabels()));
        passage.setUpdatedAt(LocalDateTime.now());
        noteListRepository.save(list);
        return toResponse(passage);
    }

    @Override
    public ParsedQuestionsResponse parse(ParseQuestionsRequest request) {
        QuestionType type;
        try {
            type = QuestionType.valueOf(request.getType().trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Dạng câu hỏi không hợp lệ.");
        }
        ReadingQuestionParser.Result result = ReadingQuestionParser.parse(type, request.getText());
        return ParsedQuestionsResponse.builder()
                .group(result.group())
                .suggestedStartNumber(result.firstNumber())
                .build();
    }

    private NoteList findOwnedList(String listId, String userId) {
        ObjectIdValidator.validate(listId, "danh sách");
        return noteListRepository.findByIdAndUserId(listId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy danh sách với ID: " + listId));
    }

    private ReadingPassage findPassage(NoteList list, String passageId) {
        if (list.getPassages() != null) {
            for (ReadingPassage p : list.getPassages()) {
                if (p.getId() != null && p.getId().equals(passageId)) return p;
            }
        }
        throw new ResourceNotFoundException("Không tìm thấy bài đọc với ID: " + passageId);
    }

    private ReadingQuestionSetResponse toResponse(ReadingPassage passage) {
        return ReadingQuestionSetResponse.builder()
                .passageId(passage.getId())
                .questionStartNumber(passage.getQuestionStartNumber() != null ? passage.getQuestionStartNumber() : 1)
                .paragraphLabels(Boolean.TRUE.equals(passage.getParagraphLabels()))
                .groups(passage.getQuestionGroups() != null ? passage.getQuestionGroups() : new ArrayList<>())
                .build();
    }
}
