package com.dolvocab.app.dto.request;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class NoteListCreateRequest {

    @NotBlank(message = "Tiêu đề không được để trống")
    @Size(max = 200, message = "Tiêu đề không được vượt quá 200 ký tự")
    private String title;

    @Size(max = 30, message = "Mã danh sách không được vượt quá 30 ký tự")
    // [INPUT] Chặn ký tự điều khiển và < > (mã cũ có thể chứa ký tự khác nên không siết hơn để không chặn sửa danh sách cũ)
    @Pattern(regexp = "^[^<>\\p{Cntrl}]*$", message = "Mã danh sách không được chứa ký tự < > hoặc ký tự điều khiển")
    private String code;

    @Size(max = 300, message = "Nguồn tham khảo không được vượt quá 300 ký tự")
    private String sourceReference;

    @Size(max = 200000, message = "Nội dung bài đọc không được vượt quá 200.000 ký tự")
    private String passage;

    @Size(max = 5000, message = "Ghi chú không được vượt quá 5.000 ký tự")
    private String note;

    @Size(max = 64, message = "Mã thư mục không hợp lệ")
    private String folderId;

    @Valid
    @Size(max = 50, message = "Mỗi danh sách tối đa 50 bài đọc")
    private List<ReadingPassageRequest> passages;
}
