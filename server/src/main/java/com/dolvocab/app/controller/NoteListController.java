package com.dolvocab.app.controller;

import com.dolvocab.app.dto.request.NoteListCreateRequest;
import com.dolvocab.app.dto.request.NoteListDeleteMode;
import com.dolvocab.app.dto.request.ReorderRequest;
import com.dolvocab.app.dto.response.ApiResponse;
import com.dolvocab.app.dto.response.DeleteResultResponse;
import com.dolvocab.app.dto.response.NoteListResponse;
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
}
