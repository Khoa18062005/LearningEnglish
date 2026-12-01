package com.dolvocab.app.dto.request;

import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.ArrayList;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class VocabCreateRequest {

    @NotBlank(message = "Từ vựng không được để trống")
    private String word;

    private String phonetic;
    private String audioUrl;
    private String imageUrl;
    private String generalNote;

    @JsonAlias({"meaning", "generalMeaning", "wordMeaning"})
    private String meaning;

    private String closeMeanings;
    private String synonyms;
    private String meaningDetailsJson;

    @Builder.Default
    private List<String> meanings = new ArrayList<>();

    @Builder.Default
    private List<MeaningDetailItemRequest> meaningDetails = new ArrayList<>();

    // Word Family
    private String wordFamilyId;
    private String rootWord;
    @Builder.Default
    private List<String> wordFamily = new ArrayList<>();

    // Primary POS & countability
    private String pos;
    private String posLabel;
    private String countability;

    // Categories
    @Builder.Default
    private List<String> categoryIds = new ArrayList<>();
    @Builder.Default
    private List<String> categories = new ArrayList<>();

    // Reading Note list
    @JsonAlias({"readingListId", "noteListId"})
    private Object noteListId; // Can be Long or String (e.g. 'reading-list-cambridge-18')

    private String readingListName;

    /**
     * Toàn bộ danh sách bài đọc chứa từ này (một từ thuộc được nhiều danh sách).
     * null = client cũ, dùng noteListId đơn lẻ; [] = gỡ khỏi mọi danh sách.
     */
    private List<String> noteListIds;

    // Forms list (accepts both dynamic compiled forms or nested forms)
    @Builder.Default
    private List<VocabFormItemRequest> forms = new ArrayList<>();

    // Từ đồng nghĩa / nét nghĩa tương đương chưa có thẻ: server tự tạo thẻ mới cho từng từ
    @Builder.Default
    private List<NewRelatedVocabRequest> newRelatedVocabs = new ArrayList<>();

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class VocabFormItemRequest {
        private String type; // 'pattern' or 'collocation'
        private String pos; // 'n', 'v', 'adj', 'adv'
        private String posLabel;
        private String countability;
        private String pattern;
        private String collocation;
        @JsonAlias({"phrase", "phrasalVerb"})
        private String phrase;
        private String synonym;
        private String synonyms;
        @JsonAlias({"closeMeanings", "nearSynonyms", "closeMeaningWords"})
        private String closeMeanings;

        @JsonAlias({"meaning", "vietnameseMeaning"})
        private String meaning;

        private String example;
        private String note;
        private String usageNote;

        // Nested senses support
        @Builder.Default
        private List<VocabSenseItemRequest> senses = new ArrayList<>();
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class VocabSenseItemRequest {
        private String pattern;
        private String collocation;
        private String synonyms;
        @JsonAlias({"closeMeanings", "nearSynonyms", "closeMeaningWords"})
        private String closeMeanings;
        private String vietnameseMeaning;
        private String usageNote;
        @Builder.Default
        private List<String> examples = new ArrayList<>();
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class MeaningDetailItemRequest {
        private Object id;
        private String text;
        private String meaning;
        private String example;
        private String note;
        /** Nhiều ví dụ / ghi chú cho một nét nghĩa; example, note giữ mục đầu tiên để tương thích dữ liệu cũ */
        private List<String> exampleList;
        private List<String> noteList;
        private String synonyms;
        @JsonAlias({"closeMeanings", "nearSynonyms", "closeMeaningWords"})
        private String closeMeanings;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class NewRelatedVocabRequest {
        private String word;
        private String pos;
        /** SYNONYM hoặc CLOSE_MEANING */
        private String relation;
        /** Nét nghĩa tiếng Việt của từ gốc mà từ này đồng nghĩa / gần nghĩa */
        private String meaning;
    }
}
