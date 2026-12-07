package com.dolvocab.app.service;

import com.dolvocab.app.dto.request.ParseQuestionsRequest;
import com.dolvocab.app.dto.request.ReadingQuestionSetRequest;
import com.dolvocab.app.dto.response.ParsedQuestionsResponse;
import com.dolvocab.app.dto.response.ReadingQuestionSetResponse;

/** Câu hỏi đọc hiểu gắn với bài đọc. zdocument/reading.md mục 6 */
public interface ReadingQuestionService {

    ReadingQuestionSetResponse getQuestions(String listId, String passageId);

    ReadingQuestionSetResponse saveQuestions(String listId, String passageId, ReadingQuestionSetRequest request);

    ParsedQuestionsResponse parse(ParseQuestionsRequest request);
}
