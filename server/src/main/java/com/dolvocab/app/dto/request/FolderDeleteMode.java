package com.dolvocab.app.dto.request;

import java.util.Locale;

/**
 * Cách xóa một thư mục danh sách.
 */
public enum FolderDeleteMode {
    /** Chỉ xóa thư mục, các danh sách bên trong trở thành danh sách riêng lẻ. */
    FOLDER_ONLY,
    /** Xóa thư mục và mọi danh sách bên trong, giữ lại từ vựng. */
    LISTS,
    /** Xóa thư mục, mọi danh sách và các từ vựng chỉ thuộc những danh sách đó. */
    ALL;

    public static FolderDeleteMode from(String value) {
        if (value == null || value.isBlank()) return FOLDER_ONLY;
        try {
            return valueOf(value.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException("Chế độ xóa thư mục không hợp lệ: " + value);
        }
    }
}
