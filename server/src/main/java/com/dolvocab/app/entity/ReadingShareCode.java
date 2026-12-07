package com.dolvocab.app.entity;

import lombok.*;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;
import org.springframework.data.mongodb.core.mapping.Field;
import org.springframework.data.mongodb.core.mapping.FieldType;

import java.time.LocalDateTime;

/**
 * Mã chia sẻ một bài đọc (zdocument/reading.md mục 14.5).
 * Chỉ trỏ tới bài gốc; người nhập mã nhận bản sao độc lập, bản sao không lưu bất kỳ thông tin nào từ bản ghi này.
 */
@Document(collection = "reading_share_codes")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ReadingShareCode {

    @Id
    private String id;

    /** 12 ký tự đã chuẩn hóa, không dấu gạch, không tiền tố */
    private String code;

    @Field(targetType = FieldType.OBJECT_ID)
    private String ownerUserId;

    @Field(targetType = FieldType.OBJECT_ID)
    private String noteListId;

    /** id bài đọc (chuỗi hex, nhúng trong note_lists.passages) */
    private String passageId;

    private boolean active;

    private long redeemCount;

    private LocalDateTime lastRedeemedAt;

    @CreatedDate
    private LocalDateTime createdAt;

    private LocalDateTime revokedAt;
}
