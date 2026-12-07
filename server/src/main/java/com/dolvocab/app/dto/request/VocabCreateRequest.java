package com.dolvocab.app.dto.request;

import jakarta.validation.constraints.Pattern;
import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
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
    @Size(max = 150, message = "Từ vựng không được vượt quá 150 ký tự")
    private String word;

    @Size(max = 150, message = "Phiên âm không được vượt quá 150 ký tự")
    private String phonetic;

    @Size(max = 2000, message = "Đường dẫn âm thanh không được vượt quá 2.000 ký tự")
    @Pattern(regexp = "^(https?://\\S+)?$", flags = Pattern.Flag.CASE_INSENSITIVE, message = "Đường dẫn âm thanh phải bắt đầu bằng http:// hoặc https://")
    private String audioUrl;

    @Size(max = 2000, message = "Đường dẫn ảnh minh họa không được vượt quá 2.000 ký tự")
    @Pattern(regexp = "^(https?://\\S+)?$", flags = Pattern.Flag.CASE_INSENSITIVE, message = "Đường dẫn ảnh phải bắt đầu bằng http:// hoặc https://")
    private String imageUrl;

    @Size(max = 2000, message = "Ghi chú chung không được vượt quá 2.000 ký tự")
    private String generalNote;

    @JsonAlias({"meaning", "generalMeaning", "wordMeaning"})
    @Size(max = 2000, message = "Nghĩa tiếng Việt không được vượt quá 2.000 ký tự")
    private String meaning;

    @Size(max = 1000, message = "Danh sách nghĩa tương đương không được vượt quá 1.000 ký tự")
    private String closeMeanings;

    @Size(max = 1000, message = "Danh sách từ đồng nghĩa không được vượt quá 1.000 ký tự")
    private String synonyms;

    @Size(max = 50000, message = "Dữ liệu chi tiết nét nghĩa vượt quá giới hạn cho phép")
    private String meaningDetailsJson;

    @Builder.Default
    @Size(max = 30, message = "Tối đa 30 nét nghĩa cho mỗi từ")
    private List<@Size(max = 500, message = "Mỗi nét nghĩa không vượt quá 500 ký tự") String> meanings = new ArrayList<>();

    @Valid
    @Builder.Default
    @Size(max = 30, message = "Tối đa 30 chi tiết nét nghĩa cho mỗi từ")
    private List<MeaningDetailItemRequest> meaningDetails = new ArrayList<>();

    // Word Family
    @Size(max = 64, message = "ID gia đình từ không hợp lệ")
    private String wordFamilyId;

    @Size(max = 100, message = "Từ gốc gia đình từ không được vượt quá 100 ký tự")
    private String rootWord;

    @Builder.Default
    @Size(max = 50, message = "Tối đa 50 từ trong một gia đình từ")
    private List<@Size(max = 100, message = "Mỗi từ thành viên không vượt quá 100 ký tự") String> wordFamily = new ArrayList<>();

    // Primary POS & countability
    @Size(max = 40, message = "Từ loại không hợp lệ")
    private String pos;

    @Size(max = 50, message = "Nhãn từ loại không hợp lệ")
    private String posLabel;

    @Size(max = 30, message = "Tính đếm không hợp lệ")
    private String countability;

    // Categories
    @Builder.Default
    @Size(max = 30, message = "Tối đa 30 chủ đề cho mỗi từ")
    private List<@Size(max = 64) String> categoryIds = new ArrayList<>();

    @Builder.Default
    @Size(max = 30, message = "Tối đa 30 chủ đề cho mỗi từ")
    private List<@Size(max = 100) String> categories = new ArrayList<>();

    // Reading Note list
    @JsonAlias({"readingListId", "noteListId"})
    private Object noteListId; // Can be Long or String (e.g. 'reading-list-cambridge-18')

    @Size(max = 200, message = "Tên danh sách bài đọc không được vượt quá 200 ký tự")
    private String readingListName;

    /**
     * Toàn bộ danh sách bài đọc chứa từ này (một từ thuộc được nhiều danh sách).
     * null = client cũ, dùng noteListId đơn lẻ; [] = gỡ khỏi mọi danh sách.
     */
    @Size(max = 50, message = "Một từ chỉ thuộc tối đa 50 danh sách bài đọc")
    private List<@Size(max = 64) String> noteListIds;

    // Forms list (accepts both dynamic compiled forms or nested forms)
    @Valid
    @Builder.Default
    @Size(max = 30, message = "Tối đa 30 cấu trúc (pattern/collocation/phrasal verb) cho mỗi từ")
    private List<VocabFormItemRequest> forms = new ArrayList<>();

    // Từ đồng nghĩa / nét nghĩa tương đương chưa có thẻ: server tự tạo thẻ mới cho từng từ
    @Valid
    @Builder.Default
    @Size(max = 20, message = "Tối đa 20 từ liên quan được tạo kèm trong một lần lưu")
    private List<NewRelatedVocabRequest> newRelatedVocabs = new ArrayList<>();

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class VocabFormItemRequest {
        @Size(max = 40)
        private String type; // 'pattern' or 'collocation'
        @Size(max = 40)
        private String pos; // 'n', 'v', 'adj', 'adv'
        @Size(max = 50)
        private String posLabel;
        @Size(max = 30)
        private String countability;
        @Size(max = 300, message = "Pattern không được vượt quá 300 ký tự")
        private String pattern;
        @Size(max = 300, message = "Collocation không được vượt quá 300 ký tự")
        private String collocation;
        @JsonAlias({"phrase", "phrasalVerb"})
        @Size(max = 300, message = "Cụm từ không được vượt quá 300 ký tự")
        private String phrase;
        @Size(max = 1000)
        private String synonym;
        @Size(max = 1000)
        private String synonyms;
        @JsonAlias({"closeMeanings", "nearSynonyms", "closeMeaningWords"})
        @Size(max = 1000)
        private String closeMeanings;

        @JsonAlias({"meaning", "vietnameseMeaning"})
        @Size(max = 1000, message = "Nghĩa không được vượt quá 1.000 ký tự")
        private String meaning;

        @Size(max = 1000, message = "Ví dụ không được vượt quá 1.000 ký tự")
        private String example;
        @Size(max = 1000, message = "Ghi chú không được vượt quá 1.000 ký tự")
        private String note;
        @Size(max = 1000, message = "Ghi chú sử dụng không được vượt quá 1.000 ký tự")
        private String usageNote;

        // Nested senses support
        @Valid
        @Builder.Default
        @Size(max = 30, message = "Tối đa 30 senses cho mỗi form")
        private List<VocabSenseItemRequest> senses = new ArrayList<>();
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class VocabSenseItemRequest {
        @Size(max = 300)
        private String pattern;
        @Size(max = 300)
        private String collocation;
        @Size(max = 1000)
        private String synonyms;
        @JsonAlias({"closeMeanings", "nearSynonyms", "closeMeaningWords"})
        @Size(max = 1000)
        private String closeMeanings;
        @Size(max = 1000)
        private String vietnameseMeaning;
        @Size(max = 1000)
        private String usageNote;
        @Builder.Default
        @Size(max = 20)
        private List<@Size(max = 1000) String> examples = new ArrayList<>();
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class MeaningDetailItemRequest {
        private Object id;
        @Size(max = 1000)
        private String text;
        @Size(max = 1000)
        private String meaning;
        @Size(max = 1000)
        private String example;
        @Size(max = 1000)
        private String note;
        /** Nhiều ví dụ / ghi chú cho một nét nghĩa; example, note giữ mục đầu tiên để tương thích dữ liệu cũ */
        @Size(max = 20)
        private List<@Size(max = 1000) String> exampleList;
        @Size(max = 20)
        private List<@Size(max = 1000) String> noteList;
        @Size(max = 1000)
        private String synonyms;
        @JsonAlias({"closeMeanings", "nearSynonyms", "closeMeaningWords"})
        @Size(max = 1000)
        private String closeMeanings;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class NewRelatedVocabRequest {
        @Size(max = 150)
        private String word;
        @Size(max = 40)
        private String pos;
        /** SYNONYM hoặc CLOSE_MEANING */
        @Size(max = 40)
        private String relation;
        /** Nét nghĩa tiếng Việt của từ gốc mà từ này đồng nghĩa / gần nghĩa */
        @Size(max = 1000)
        private String meaning;
    }
}
