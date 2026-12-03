package com.dolvocab.app.controller;

import com.dolvocab.app.dto.request.WordFamilyCreateRequest;
import com.dolvocab.app.dto.request.WordFamilyGroupRequest;
import com.dolvocab.app.dto.request.WordFamilyUpdateRequest;
import com.dolvocab.app.dto.response.ApiResponse;
import com.dolvocab.app.dto.response.WordFamilyResponse;
import com.dolvocab.app.service.WordFamilyService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/word-families")
@RequiredArgsConstructor
public class WordFamilyController {

    private final WordFamilyService wordFamilyService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<WordFamilyResponse>>> getAllWordFamilies(
            @RequestParam(required = false) String keyword
    ) {
        List<WordFamilyResponse> list = wordFamilyService.searchWordFamilies(keyword);
        return ResponseEntity.ok(ApiResponse.success(list));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<WordFamilyResponse>> getWordFamilyById(@PathVariable String id) {
        WordFamilyResponse res = wordFamilyService.getWordFamilyById(id);
        return ResponseEntity.ok(ApiResponse.success(res));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<WordFamilyResponse>> createWordFamily(
            @Valid @RequestBody WordFamilyCreateRequest request
    ) {
        WordFamilyResponse res = wordFamilyService.createWordFamily(request.getRootWord(), request.getDescription());
        return ResponseEntity.ok(ApiResponse.success(res));
    }

    @PostMapping("/group")
    public ResponseEntity<ApiResponse<WordFamilyResponse>> groupVocabsIntoWordFamily(
            @Valid @RequestBody WordFamilyGroupRequest request
    ) {
        WordFamilyResponse res = wordFamilyService.groupVocabsIntoWordFamily(
                request.getRootWord(),
                request.getDescription(),
                request.getVocabIds()
        );
        return ResponseEntity.ok(ApiResponse.success(res));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<WordFamilyResponse>> updateWordFamily(
            @PathVariable String id,
            @Valid @RequestBody WordFamilyUpdateRequest request
    ) {
        WordFamilyResponse res = wordFamilyService.updateWordFamily(
                id,
                request.getRootWord(),
                request.getDescription(),
                request.getMemberOrder()
        );
        return ResponseEntity.ok(ApiResponse.success(res));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteWordFamily(@PathVariable String id) {
        wordFamilyService.deleteWordFamily(id);
        return ResponseEntity.ok(ApiResponse.success(null));
    }
}
