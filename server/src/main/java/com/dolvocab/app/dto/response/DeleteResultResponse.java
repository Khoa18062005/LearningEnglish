package com.dolvocab.app.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Kết quả xóa thư mục / danh sách, dùng để client hiển thị thông báo và cập nhật số liệu.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class DeleteResultResponse {

    /** Số danh sách bị xóa. */
    private long deletedListCount;

    /** Số danh sách được tách ra thành danh sách riêng lẻ (chế độ chỉ xóa thư mục). */
    private long releasedListCount;

    /** Số từ vựng bị xóa hẳn. */
    private long deletedVocabCount;

    /** Số từ vựng được giữ lại nhưng gỡ khỏi các danh sách bị xóa. */
    private long keptVocabCount;
}
