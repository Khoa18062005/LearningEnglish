package com.dolvocab.app.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ShareCodeResponse {
    /** Dạng hiển thị LXR-XXXX-XXXX-XXXX */
    private String code;
    private long redeemCount;
    private LocalDateTime createdAt;
}
