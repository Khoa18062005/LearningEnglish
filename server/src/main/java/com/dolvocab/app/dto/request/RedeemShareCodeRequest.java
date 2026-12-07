package com.dolvocab.app.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/** Nhận bài đọc từ mã: chọn đúng một trong targetListId hoặc newList. zdocument/reading.md mục 14.7 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RedeemShareCodeRequest {
    @NotBlank(message = "Vui lòng nhập mã bài đọc")
    @Size(max = 64, message = "Mã không đúng định dạng.")
    private String code;

    @Size(max = 64)
    private String targetListId;

    @Valid
    private NewList newList;

    /** Tùy chọn: người nhận có thể cấu hình lại Phạm trù & Chủ đề ngay khi kéo bài về */
    @Size(max = 40, message = "Phạm trù không được vượt quá 40 ký tự")
    private String examCategory;

    @Size(max = 5, message = "Mỗi bài đọc chỉ được gắn tối đa 5 chủ đề")
    private java.util.List<@Size(max = 50, message = "Tên chủ đề không được vượt quá 50 ký tự") String> topics;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class NewList {
        @NotBlank(message = "Tên danh sách mới không được để trống")
        @Size(max = 200, message = "Tên danh sách không được vượt quá 200 ký tự")
        private String title;

        @Size(max = 64)
        private String folderId;
    }
}
