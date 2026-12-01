package com.dolvocab.app.entity;

import lombok.*;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;
import org.springframework.data.mongodb.core.mapping.Field;
import org.springframework.data.mongodb.core.mapping.FieldType;

import java.time.LocalDateTime;

/**
 * Refresh token dùng để cấp lại access token. Chỉ lưu mã băm SHA-256, không lưu token gốc.
 * Mỗi lần làm mới, token cũ bị xóa và cấp token mới (xoay vòng).
 */
@Document(collection = "refresh_tokens")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RefreshToken {

    @Id
    private String id;

    @Field(targetType = FieldType.OBJECT_ID)
    private String userId;

    private String tokenHash;

    private LocalDateTime expiresAt;

    @CreatedDate
    private LocalDateTime createdAt;
}
