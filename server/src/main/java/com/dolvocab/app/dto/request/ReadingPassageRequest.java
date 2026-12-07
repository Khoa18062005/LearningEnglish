package com.dolvocab.app.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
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

    // [INPUT] Server luôn tính lại số từ và thứ tự; chỉ chặn giá trị vô lý
    @Min(0) @Max(1_000_000)
    private Integer wordCount;
    @Min(0) @Max(1000)
    private Integer sortOrder;

    @Size(max = 40, message = "Phạm trù không được vượt quá 40 ký tự")
    private String examCategory;

    @Size(max = 5, message = "Mỗi bài đọc chỉ được gắn tối đa 5 chủ đề")
    private java.util.List<@Size(max = 50, message = "Tên chủ đề không được vượt quá 50 ký tự") String> topics;
}
