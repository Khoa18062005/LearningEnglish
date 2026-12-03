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
                    "mark", "span", "div", "hr", "a"
            )
            .addAttributes("p", "style")
            .addAttributes("h1", "style")
            .addAttributes("h2", "style")
            .addAttributes("h3", "style")
            .addAttributes("h4", "style")
            .addAttributes("span", "style")
            .addAttributes("mark", "style", "data-color")
            .addAttributes("a", "href", "target", "rel")
            .addProtocols("a", "href", "http", "https");

    private static final Pattern SAFE_CSS_COLOR =
            Pattern.compile("^(#[0-9a-fA-F]{3,8}|rgb\\(\\s*\\d{1,3}\\s*,\\s*\\d{1,3}\\s*,\\s*\\d{1,3}\\s*\\)|rgba\\(\\s*\\d{1,3}\\s*,\\s*\\d{1,3}\\s*,\\s*\\d{1,3}\\s*,\\s*(0|1|0?\\.\\d+)\\s*\\)|[a-zA-Z]{3,20})$");
    private static final Pattern SAFE_TEXT_ALIGN =
            Pattern.compile("^(left|right|center|justify)$", Pattern.CASE_INSENSITIVE);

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
            }
        }
        return String.join("; ", allowedDeclarations);
    }
}
