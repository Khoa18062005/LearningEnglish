package com.dolvocab.app.utils;

import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;
import org.jsoup.safety.Safelist;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Làm sạch HTML bài đọc từ trình soạn thảo TipTap trước khi lưu MongoDB,
 * giữ lại các thẻ định dạng văn bản học thuật và loại bỏ script/iframe/event handler chống XSS lưu trữ.
 */
public final class HtmlSanitizer {

    private static final Safelist TIPTAP_SAFELIST = new Safelist()
            .addTags(
                    "p", "br", "strong", "b", "em", "i", "u", "s", "strike",
                    "sub", "sup", "h1", "h2", "h3", "h4",
                    "ul", "ol", "li", "blockquote", "pre", "code",
                    "mark", "span", "div", "hr", "a", "img",
                    "table", "thead", "tbody", "tfoot", "tr", "th", "td", "colgroup", "col"
            )
            .addAttributes("p", "style")
            .addAttributes("h1", "style")
            .addAttributes("h2", "style")
            .addAttributes("h3", "style")
            .addAttributes("h4", "style")
            .addAttributes("span", "style")
            .addAttributes("mark", "style", "data-color")
            .addAttributes("table", "style")
            .addAttributes("col", "style")
            .addAttributes("th", "colspan", "rowspan", "colwidth", "style")
            .addAttributes("td", "colspan", "rowspan", "colwidth", "style")
            .addAttributes("a", "href", "target", "rel")
            .addAttributes("img", "src", "alt", "title")
            .addProtocols("a", "href", "http", "https")
            // [INPUT] Ảnh chỉ https: tránh mixed content và ảnh theo dõi qua http (zdocument/input.md mục 2.2)
            .addProtocols("img", "src", "https");

    private static final Pattern SAFE_CSS_COLOR =
            Pattern.compile("^(#[0-9a-fA-F]{3,8}|rgb\\(\\s*\\d{1,3}\\s*,\\s*\\d{1,3}\\s*,\\s*\\d{1,3}\\s*\\)|rgba\\(\\s*\\d{1,3}\\s*,\\s*\\d{1,3}\\s*,\\s*\\d{1,3}\\s*,\\s*(0|1|0?\\.\\d+)\\s*\\)|[a-zA-Z]{3,20})$");
    private static final Pattern SAFE_TEXT_ALIGN =
            Pattern.compile("^(left|right|center|justify)$", Pattern.CASE_INSENSITIVE);
    private static final Pattern SAFE_FONT_SIZE =
            Pattern.compile("^(1[0-9]|[2-4][0-9]|5[0-6])px$", Pattern.CASE_INSENSITIVE);
    private static final Pattern SAFE_CSS_LENGTH =
            Pattern.compile("^\\d{1,4}(\\.\\d{1,2})?(px|%)$", Pattern.CASE_INSENSITIVE);

    private HtmlSanitizer() {
    }

    public static String sanitizeTipTapHtml(String rawHtml) {
        if (rawHtml == null) return null;
        String trimmed = rawHtml.trim();
        if (trimmed.isEmpty()) return "";

        Document.OutputSettings outputSettings = new Document.OutputSettings().prettyPrint(false);
        String cleaned = Jsoup.clean(trimmed, "", TIPTAP_SAFELIST, outputSettings);

        Document doc = Jsoup.parseBodyFragment(cleaned);
        doc.outputSettings(outputSettings);
        for (Element el : doc.body().getAllElements()) {
            if (el.hasAttr("style")) {
                String safeStyle = filterSafeStyle(el.attr("style"));
                if (safeStyle.isEmpty()) {
                    el.removeAttr("style");
                } else {
                    el.attr("style", safeStyle);
                }
            }
            if ("a".equalsIgnoreCase(el.tagName())) {
                el.attr("rel", "noopener noreferrer");
            }
        }
        return doc.body().html();
    }

    /**
     * Gỡ thẻ &lt;mark&gt; (giữ nguyên chữ bên trong) để bỏ toàn bộ highlight — dùng khi sao chép bài đọc được chia sẻ
     * (zdocument/reading.md mục 14.6).
     */
    public static String stripHighlights(String html) {
        if (html == null) return null;
        Document doc = Jsoup.parseBodyFragment(html);
        doc.outputSettings(new Document.OutputSettings().prettyPrint(false));
        doc.select("mark").unwrap();
        return doc.body().html();
    }

    /**
     * [INPUT] Chỉ giữ ảnh có địa chỉ bắt đầu bằng một trong các tiền tố cho phép (ảnh tải lên Cloudinary của dự án);
     * ảnh khác bị bỏ. Dùng khi sao chép bài đọc được chia sẻ để người nhận không tải ảnh từ máy chủ lạ
     * (lộ IP, ảnh theo dõi). zdocument/input.md mục 2.2
     */
    public static String keepImagesFrom(String html, List<String> allowedPrefixes) {
        if (html == null) return null;
        Document doc = Jsoup.parseBodyFragment(html);
        doc.outputSettings(new Document.OutputSettings().prettyPrint(false));
        for (Element img : doc.select("img")) {
            String src = img.attr("src");
            boolean allowed = allowedPrefixes != null && allowedPrefixes.stream().anyMatch(p -> !p.isBlank() && src.startsWith(p));
            if (!allowed) img.remove();
        }
        return doc.body().html();
    }

    /** Chữ thuần (bỏ thẻ HTML, gộp khoảng trắng) */
    public static String toPlainText(String html) {
        if (html == null) return "";
        return Jsoup.parseBodyFragment(html).text().replace('\u00A0', ' ').trim();
    }

    private static String filterSafeStyle(String rawStyle) {
        if (rawStyle == null || rawStyle.isBlank()) return "";
        List<String> allowedDeclarations = new ArrayList<>();
        String[] parts = rawStyle.split(";");
        for (String part : parts) {
            int colonIdx = part.indexOf(':');
            if (colonIdx <= 0) continue;
            String prop = part.substring(0, colonIdx).trim().toLowerCase();
            String val = part.substring(colonIdx + 1).trim();
            if (val.isEmpty()) continue;

            if (("color".equals(prop) || "background-color".equals(prop)) && SAFE_CSS_COLOR.matcher(val).matches()) {
                allowedDeclarations.add(prop + ": " + val);
            } else if ("text-align".equals(prop) && SAFE_TEXT_ALIGN.matcher(val).matches()) {
                allowedDeclarations.add(prop + ": " + val.toLowerCase());
            } else if ("font-size".equals(prop) && SAFE_FONT_SIZE.matcher(val).matches()) {
                allowedDeclarations.add("font-size: " + val.toLowerCase());
            } else if (("width".equals(prop) || "min-width".equals(prop)) && SAFE_CSS_LENGTH.matcher(val).matches()) {
                allowedDeclarations.add(prop + ": " + val.toLowerCase());
            }
        }
        return String.join("; ", allowedDeclarations);
    }
}
