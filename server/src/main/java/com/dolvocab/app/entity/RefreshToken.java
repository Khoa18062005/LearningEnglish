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
 * Mỗi lần làm mới sẽ xoay vòng trong cùng một familyId; nếu token đã dùng bị gửi lại (dấu hiệu bị đánh cắp)
 * toàn bộ chuỗi familyId sẽ bị thu hồi.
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

    private String familyId;

    private String tokenHash;

    /** Thời điểm token này đã được tiêu thụ để xoay vòng; khác null nghĩa là token cũ đã dùng */
    private LocalDateTime usedAt;

    private LocalDateTime expiresAt;

    @CreatedDate
    private LocalDateTime createdAt;
}
