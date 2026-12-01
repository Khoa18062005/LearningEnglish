package com.dolvocab.app.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class WordFamilyResponse {
    private String id;
    private String rootWord;
    private String description;
    private String memberOrder;
    private LocalDateTime createdAt;
    @Builder.Default
    private List<String> words = new java.util.ArrayList<>();
    @Builder.Default
    private List<MemberVocabResponse> memberVocabs = new java.util.ArrayList<>();

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class MemberVocabResponse {
        private String id;
        private String word;
        private String pos;
        private String posLabel;
        private String meaning;
        private String phonetic;
        private String imageUrl;
    }
}
