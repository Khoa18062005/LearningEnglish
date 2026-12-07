package com.dolvocab.app.controller;

import com.dolvocab.app.dto.request.ParseQuestionsRequest;
import com.dolvocab.app.dto.request.ReadingQuestionSetRequest;
import com.dolvocab.app.dto.response.ApiResponse;
import com.dolvocab.app.dto.response.ParsedQuestionsResponse;
import com.dolvocab.app.dto.response.ReadingQuestionSetResponse;
import com.dolvocab.app.service.ReadingQuestionService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** Câu hỏi đọc hiểu của bài đọc. zdocument/reading.md mục 6 */
@RestController
@RequestMapping("/api/v1/note-lists/{listId}/passages/{passageId}/questions")
@RequiredArgsConstructor
public class ReadingQuestionController {

    private final ReadingQuestionService readingQuestionService;

    @GetMapping
    public ResponseEntity<ApiResponse<ReadingQuestionSetResponse>> getQuestions(
            @PathVariable String listId, @PathVariable String passageId) {
        return ResponseEntity.ok(ApiResponse.success(readingQuestionService.getQuestions(listId, passageId)));
    }

    @PutMapping
    public ResponseEntity<ApiResponse<ReadingQuestionSetResponse>> saveQuestions(
            @PathVariable String listId, @PathVariable String passageId,
            @Valid @RequestBody ReadingQuestionSetRequest request) {
        return ResponseEntity.ok(ApiResponse.success("Đã lưu câu hỏi",
                readingQuestionService.saveQuestions(listId, passageId, request)));
    }

    @PostMapping("/parse")
    public ResponseEntity<ApiResponse<ParsedQuestionsResponse>> parse(
            @PathVariable String listId, @PathVariable String passageId,
            @Valid @RequestBody ParseQuestionsRequest request) {
        return ResponseEntity.ok(ApiResponse.success(readingQuestionService.parse(request)));
    }
}
