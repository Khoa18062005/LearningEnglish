package com.dolvocab.app.utils;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.HashSet;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/** zdocument/reading.md mục 14.4 */
class ShareCodeGeneratorTest {

    @Test
    @DisplayName("Sinh mã 12 ký tự trong bảng 31 ký tự, không trùng trong 1.000 lần")
    void generate() {
        Set<String> seen = new HashSet<>();
        for (int i = 0; i < 1000; i++) {
            String code = ShareCodeGenerator.generate();
            assertEquals(12, code.length());
            for (char c : code.toCharArray()) assertTrue(ShareCodeGenerator.ALPHABET.indexOf(c) >= 0);
            assertTrue(seen.add(code));
        }
    }

    @Test
    @DisplayName("Chuẩn hóa: hoa/thường, dấu gạch, khoảng trắng, có/không tiền tố LXR")
    void normalize() {
        assertEquals("7K3M9QPD2HXA", ShareCodeGenerator.normalize("LXR-7K3M-9QPD-2HXA"));
        assertEquals("7K3M9QPD2HXA", ShareCodeGenerator.normalize("lxr 7k3m 9qpd 2hxa"));
        assertEquals("7K3M9QPD2HXA", ShareCodeGenerator.normalize("7K3M-9QPD-2HXA"));
        assertEquals("7K3M9QPD2HXA", ShareCodeGenerator.normalize(" 7k3m9qpd2hxa\n"));
    }

    @Test
    @DisplayName("Sai định dạng trả null: sai độ dài, ký tự dễ nhầm 0/O/1/I/L")
    void normalizeInvalid() {
        assertNull(ShareCodeGenerator.normalize(null));
        assertNull(ShareCodeGenerator.normalize("LXR-7K3M-9QPD"));
        assertNull(ShareCodeGenerator.normalize("7K3M9QPD2HX0"));
        assertNull(ShareCodeGenerator.normalize("7K3M9QPD2HXO"));
        assertNull(ShareCodeGenerator.normalize("7K3M9QPD2HXL"));
    }

    @Test
    @DisplayName("Định dạng hiển thị LXR-XXXX-XXXX-XXXX")
    void format() {
        assertEquals("LXR-7K3M-9QPD-2HXA", ShareCodeGenerator.format("7K3M9QPD2HXA"));
    }
}
