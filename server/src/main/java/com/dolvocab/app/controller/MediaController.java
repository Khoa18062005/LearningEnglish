package com.dolvocab.app.controller;

import com.dolvocab.app.dto.response.ApiResponse;
import com.dolvocab.app.entity.User;
import com.dolvocab.app.security.SecurityUtils;
import com.dolvocab.app.service.CloudinaryService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/media")
@RequiredArgsConstructor
public class MediaController {

    private final CloudinaryService cloudinaryService;
    private final SecurityUtils securityUtils;

    @PostMapping(value = "/passage-image", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<Map<String, String>>> uploadPassageImage(
            @RequestParam("file") MultipartFile file
    ) {
        User currentUser = securityUtils.getCurrentUser();
        String url = cloudinaryService.uploadPassageImage(currentUser.getId(), file);
        return ResponseEntity.ok(ApiResponse.success("Tải ảnh bài đọc thành công", Map.of("url", url)));
    }
}
