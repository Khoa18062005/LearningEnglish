package com.dolvocab.app.utils;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/** Lọc nội dung bài đọc. zdocument/input.md mục 2 */
class HtmlSanitizerTest {

    @Test
    @DisplayName("style chỉ giữ màu chữ, màu nền, căn lề; bỏ position, url(), z-index")
    void filtersStyle() {
        String out = HtmlSanitizer.sanitizeTipTapHtml(
                "<p style=\"position:fixed;inset:0;z-index:9999;color:#ff0000\">x</p>"
                        + "<span style=\"background-image:url(https://evil.example/t.png);background-color:#fef08a\">y</span>");
        assertFalse(out.contains("position"));
        assertFalse(out.contains("z-index"));
        assertFalse(out.contains("url("));
        assertTrue(out.contains("color: #ff0000"));
        assertTrue(out.contains("background-color: #fef08a"));
    }

    @Test
    @DisplayName("script, sự kiện và javascript: bị bỏ; link luôn có rel=noopener")
    void removesScriptsAndForcesRel() {
        String out = HtmlSanitizer.sanitizeTipTapHtml(
                "<p onclick=\"alert(1)\">a<script>alert(1)</script></p>"
                        + "<a href=\"javascript:alert(1)\">b</a><a href=\"https://example.com\" target=\"_blank\">c</a>");
        assertFalse(out.contains("onclick"));
        assertFalse(out.contains("<script"));
        assertFalse(out.contains("javascript:"));
        assertTrue(out.contains("rel=\"noopener noreferrer\""));
    }

    @Test
    @DisplayName("Ảnh chỉ nhận https; bài chia sẻ chỉ giữ ảnh Cloudinary")
    void images() {
        String out = HtmlSanitizer.sanitizeTipTapHtml(
                "<img src=\"http://evil.example/p.gif\"><img src=\"https://res.cloudinary.com/demo/a.webp\"><img src=\"https://evil.example/q.gif\">");
        assertFalse(out.contains("http://evil.example"));
        assertTrue(out.contains("https://evil.example/q.gif"));

        String shared = HtmlSanitizer.keepImagesFrom(out, List.of("https://res.cloudinary.com/"));
        assertFalse(shared.contains("evil.example"));
        assertTrue(shared.contains("https://res.cloudinary.com/demo/a.webp"));
    }
}
