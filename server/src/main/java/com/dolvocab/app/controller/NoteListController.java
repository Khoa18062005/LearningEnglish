package com.dolvocab.app.controller;

import com.dolvocab.app.dto.request.NoteListCreateRequest;
import com.dolvocab.app.dto.request.NoteListDeleteMode;
import com.dolvocab.app.dto.request.ReadingPassageRequest;
import com.dolvocab.app.dto.request.ReorderRequest;
import com.dolvocab.app.dto.response.ApiResponse;
import com.dolvocab.app.dto.response.DeleteResultResponse;
import com.dolvocab.app.dto.response.NoteListResponse;
import com.dolvocab.app.dto.response.ReadingPassageResponse;
import com.dolvocab.app.service.NoteListService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/note-lists")
@RequiredArgsConstructor
public class NoteListController {

    private final NoteListService noteListService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<NoteListResponse>>> getAllNoteLists() {
        List<NoteListResponse> list = noteListService.getAllNoteLists();
        return ResponseEntity.ok(ApiResponse.success(list));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<NoteListResponse>> getNoteListById(@PathVariable String id) {
        NoteListResponse response = noteListService.getNoteListById(id);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<NoteListResponse>> createNoteList(
            @Valid @RequestBody NoteListCreateRequest request) {
        NoteListResponse created = noteListService.createNoteList(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Tạo thẻ ghi chú bài đọc thành công", created));
    }

    @PutMapping("/reorder")
    public ResponseEntity<ApiResponse<Void>> reorderNoteLists(@Valid @RequestBody ReorderRequest request) {
        noteListService.reorderNoteLists(request.getIds());
        return ResponseEntity.ok(ApiResponse.success("Cập nhật thứ tự danh sách thành công", null));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<NoteListResponse>> updateNoteList(
            @PathVariable String id,
            @Valid @RequestBody NoteListCreateRequest request) {
        NoteListResponse updated = noteListService.updateNoteList(id, request);
        return ResponseEntity.ok(ApiResponse.success("Cập nhật danh sách bài đọc thành công", updated));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<DeleteResultResponse>> deleteNoteList(
            @PathVariable String id,
            @RequestParam(required = false) String mode) {
        DeleteResultResponse result = noteListService.deleteNoteList(id, NoteListDeleteMode.from(mode));
        return ResponseEntity.ok(ApiResponse.success("Xóa danh sách bài đọc thành công", result));
    }

    @PostMapping("/{listId}/passages")
    public ResponseEntity<ApiResponse<ReadingPassageResponse>> addPassage(
            @PathVariable String listId,
            @Valid @RequestBody ReadingPassageRequest request) {
        ReadingPassageResponse created = noteListService.addPassage(listId, request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Thêm bài đọc thành công", created));
    }

    @PutMapping("/{listId}/passages/order")
    public ResponseEntity<ApiResponse<Void>> reorderPassages(
            @PathVariable String listId,
            @Valid @RequestBody ReorderRequest request) {
        noteListService.reorderPassages(listId, request.getIds());
        return ResponseEntity.ok(ApiResponse.success("Cập nhật thứ tự bài đọc thành công", null));
    }

    @PutMapping("/{listId}/passages/{passageId}")
    public ResponseEntity<ApiResponse<ReadingPassageResponse>> updatePassage(
            @PathVariable String listId,
            @PathVariable String passageId,
            @Valid @RequestBody ReadingPassageRequest request) {
        ReadingPassageResponse updated = noteListService.updatePassage(listId, passageId, request);
        return ResponseEntity.ok(ApiResponse.success("Cập nhật bài đọc thành công", updated));
    }

    @DeleteMapping("/{listId}/passages/{passageId}")
    public ResponseEntity<ApiResponse<Void>> deletePassage(
            @PathVariable String listId,
            @PathVariable String passageId) {
        noteListService.deletePassage(listId, passageId);
        return ResponseEntity.ok(ApiResponse.success("Xóa bài đọc thành công", null));
    }
}
