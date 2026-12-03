package com.dolvocab.app.dto.request;

import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ReadingPassageRequest {

    @Size(max = 64, message = "ID bài đọc không hợp lệ")
    private String id;

    @Size(max = 200, message = "Tiêu đề bài đọc không được vượt quá 200 ký tự")
    private String title;

    @Size(max = 200000, message = "Nội dung bài đọc không được vượt quá 200.000 ký tự")
    private String content;

    private Integer wordCount;
    private Integer sortOrder;
}
