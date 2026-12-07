package com.dolvocab.app.utils;

import java.security.SecureRandom;

/**
 * Sinh và chuẩn hóa mã chia sẻ bài đọc (zdocument/reading.md mục 14.4).
 * Lưu: 12 ký tự in hoa. Hiển thị: LXR-XXXX-XXXX-XXXX. Bảng 31 ký tự, bỏ 0 O 1 I L để khỏi nhầm.
 */
public final class ShareCodeGenerator {

    public static final String ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    public static final int LENGTH = 12;
    public static final String PREFIX = "LXR";

    private static final SecureRandom RANDOM = new SecureRandom();

    private ShareCodeGenerator() {}

    public static String generate() {
        StringBuilder sb = new StringBuilder(LENGTH);
        for (int i = 0; i < LENGTH; i++) {
            sb.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
        }
        return sb.toString();
    }

    /** Chuẩn hóa mã người dùng nhập; trả null nếu sai định dạng */
    public static String normalize(String raw) {
        if (raw == null) return null;
        StringBuilder sb = new StringBuilder();
        for (char c : raw.toUpperCase().toCharArray()) {
            if (Character.isLetterOrDigit(c)) sb.append(c);
        }
        String s = sb.toString();
        if (s.length() == LENGTH + PREFIX.length() && s.startsWith(PREFIX)) {
            s = s.substring(PREFIX.length());
        }
        if (s.length() != LENGTH) return null;
        for (char c : s.toCharArray()) {
            if (ALPHABET.indexOf(c) < 0) return null;
        }
        return s;
    }

    /** 7K3M9QPD2HXA -> LXR-7K3M-9QPD-2HXA */
    public static String format(String code) {
        if (code == null || code.length() != LENGTH) return code;
        return PREFIX + "-" + code.substring(0, 4) + "-" + code.substring(4, 8) + "-" + code.substring(8, 12);
    }
}
