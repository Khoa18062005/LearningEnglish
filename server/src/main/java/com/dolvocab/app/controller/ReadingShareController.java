package com.dolvocab.app.controller;

import com.dolvocab.app.dto.request.PreviewShareCodeRequest;
import com.dolvocab.app.dto.request.RedeemShareCodeRequest;
import com.dolvocab.app.dto.response.ApiResponse;
import com.dolvocab.app.dto.response.RedeemShareCodeResponse;
import com.dolvocab.app.dto.response.ShareCodeResponse;
import com.dolvocab.app.dto.response.SharedPassagePreviewResponse;
import com.dolvocab.app.service.ReadingShareService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** Chia sẻ bài đọc bằng mã. zdocument/reading.md mục 14.7 */
@RestController
@RequiredArgsConstructor
public class ReadingShareController {

    private static final String OWNER_PATH = "/api/v1/note-lists/{listId}/passages/{passageId}/share-code";

    private final ReadingShareService readingShareService;

    @GetMapping(OWNER_PATH)
    public ResponseEntity<ApiResponse<ShareCodeResponse>> getShareCode(
            @PathVariable String listId, @PathVariable String passageId) {
        return ResponseEntity.ok(ApiResponse.success(readingShareService.getShareCode(listId, passageId)));
    }

    @PostMapping(OWNER_PATH)
    public ResponseEntity<ApiResponse<ShareCodeResponse>> createShareCode(
            @PathVariable String listId, @PathVariable String passageId) {
        return ResponseEntity.ok(ApiResponse.success("Đã tạo mã chia sẻ",
                readingShareService.createShareCode(listId, passageId)));
    }

    @PostMapping(OWNER_PATH + "/regenerate")
    public ResponseEntity<ApiResponse<ShareCodeResponse>> regenerateShareCode(
            @PathVariable String listId, @PathVariable String passageId) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success("Đã tạo mã chia sẻ mới",
                readingShareService.regenerateShareCode(listId, passageId)));
    }

    @DeleteMapping(OWNER_PATH)
    public ResponseEntity<ApiResponse<Void>> revokeShareCode(
            @PathVariable String listId, @PathVariable String passageId) {
        readingShareService.revokeShareCode(listId, passageId);
        return ResponseEntity.ok(ApiResponse.success("Đã thu hồi mã chia sẻ", null));
    }

    @PostMapping("/api/v1/shared-passages/preview")
    public ResponseEntity<ApiResponse<SharedPassagePreviewResponse>> preview(
            @Valid @RequestBody PreviewShareCodeRequest request) {
        return ResponseEntity.ok(ApiResponse.success(readingShareService.preview(request.getCode())));
    }

    @PostMapping("/api/v1/shared-passages/redeem")
    public ResponseEntity<ApiResponse<RedeemShareCodeResponse>> redeem(
            @Valid @RequestBody RedeemShareCodeRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success("Đã thêm bài đọc",
                readingShareService.redeem(request)));
    }
}
