package com.dolvocab.app.dto.request;

import java.util.Locale;

/**
 * Cách xóa một danh sách từ vựng (reading list).
 */
public enum NoteListDeleteMode {
    /** Chỉ xóa danh sách, giữ lại toàn bộ từ vựng. */
    LIST_ONLY,
    /** Xóa danh sách và các từ vựng chỉ thuộc danh sách này. */
    WITH_VOCAB;

    public static NoteListDeleteMode from(String value) {
        if (value == null || value.isBlank()) return LIST_ONLY;
        try {
            return valueOf(value.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException("Chế độ xóa danh sách không hợp lệ: " + value);
        }
    }
}
