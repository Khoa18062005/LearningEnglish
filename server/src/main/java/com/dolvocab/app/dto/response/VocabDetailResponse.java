package com.dolvocab.app.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class VocabDetailResponse {

    private String id;
    private String word;
    private String phonetic;
    private String audioUrl;
    private String imageUrl;
    private String generalNote;
    private String meaning;
    private String closeMeanings;
    private String synonyms;
    private String meaningDetailsJson;

    @Builder.Default
    private List<String> meanings = new ArrayList<>();

    @Builder.Default
    private List<MeaningDetailResponse> meaningDetails = new ArrayList<>();

    // Word family information
    private String wordFamilyId;
    private String rootWord;
    @Builder.Default
    private List<String> wordFamily = new ArrayList<>();

    // Primary pos and countability for badge rendering
    private String pos;
    private String posLabel;
    private String countability;

    // Categories
    @Builder.Default
    private List<String> categories = new ArrayList<>();
    @Builder.Default
    private List<CategoryResponse> categoryObjects = new ArrayList<>();

    // Reading lists
    private String readingListId;
    private String readingListName;
    @Builder.Default
    private List<NoteListResponse> noteLists = new ArrayList<>();

    // Domain forms hierarchy
    @Builder.Default
    private List<VocabFormResponse> domainForms = new ArrayList<>();

    // Flattened forms for table rendering (rowspan compatibility)
    @Builder.Default
    private List<FlatFormResponse> forms = new ArrayList<>();

    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class VocabFormResponse {
        private String id;
        private String partOfSpeech;
        private String countability;
        private Integer displayOrder;
        @Builder.Default
        private List<VocabSenseResponse> senses = new ArrayList<>();
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class VocabSenseResponse {
        private String id;
        private String pattern;
        private String collocation;
        private String synonyms;
        private String closeMeanings;
        private String vietnameseMeaning;
        private String usageNote;
        private Integer displayOrder;
        @Builder.Default
        private List<String> examples = new ArrayList<>();
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class FlatFormResponse {
        private String type; // 'pattern' or 'collocation'
        private String pos; // 'n', 'v', 'adj', 'adv'
        private String posLabel;
        private String countability;
        private String pattern;
        private String collocation;
        private String phrase;
        private String synonym;
        private String closeMeanings;
        private String meaning;
        private String example;
        private String note;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    @com.fasterxml.jackson.annotation.JsonIgnoreProperties(ignoreUnknown = true)
    public static class MeaningDetailResponse {
        private Object id;
        private String text;
        private String meaning;
        private String example;
        private String note;
        private List<String> exampleList;
        private List<String> noteList;
        private String synonyms;
        private String closeMeanings;
    }
}
