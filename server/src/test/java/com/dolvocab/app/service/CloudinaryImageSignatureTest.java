package com.dolvocab.app.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;

import static org.junit.jupiter.api.Assertions.*;

/** Kiểm tra chữ ký đầu tệp ảnh. zdocument/input.md mục 3.1 */
class CloudinaryImageSignatureTest {

    private static byte[] bytes(int... v) {
        byte[] b = new byte[v.length];
        for (int i = 0; i < v.length; i++) b[i] = (byte) v[i];
        return b;
    }

    @Test
    @DisplayName("Nhận JPEG, PNG, GIF, WebP; từ chối tệp khác đổi tên thành ảnh")
    void signatures() {
        assertTrue(CloudinaryService.isImageSignature(bytes(0xFF, 0xD8, 0xFF, 0xE0), 4));
        assertTrue(CloudinaryService.isImageSignature(bytes(0x89, 'P', 'N', 'G'), 4));
        assertTrue(CloudinaryService.isImageSignature("GIF89a".getBytes(StandardCharsets.US_ASCII), 6));
        assertTrue(CloudinaryService.isImageSignature("RIFF\0\0\0\0WEBP".getBytes(StandardCharsets.US_ASCII), 12));
        assertFalse(CloudinaryService.isImageSignature("<svg xmlns=".getBytes(StandardCharsets.US_ASCII), 11));
        assertFalse(CloudinaryService.isImageSignature("%PDF-1.7".getBytes(StandardCharsets.US_ASCII), 8));
        assertFalse(CloudinaryService.isImageSignature(new byte[0], 0));
    }
}
