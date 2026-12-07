package com.dolvocab.app.service;

import com.dolvocab.app.dto.request.RedeemShareCodeRequest;
import com.dolvocab.app.dto.response.RedeemShareCodeResponse;
import com.dolvocab.app.dto.response.ShareCodeResponse;
import com.dolvocab.app.dto.response.SharedPassagePreviewResponse;

/** Chia sẻ bài đọc bằng mã. zdocument/reading.md mục 14 */
public interface ReadingShareService {

    /** Mã đang hiệu lực của bài đọc, null nếu chưa có */
    ShareCodeResponse getShareCode(String listId, String passageId);

    /** Tạo mã (đã có mã hiệu lực thì trả lại mã đó) */
    ShareCodeResponse createShareCode(String listId, String passageId);

    /** Thu hồi mã hiện tại và tạo mã mới */
    ShareCodeResponse regenerateShareCode(String listId, String passageId);

    void revokeShareCode(String listId, String passageId);

    SharedPassagePreviewResponse preview(String rawCode);

    RedeemShareCodeResponse redeem(RedeemShareCodeRequest request);
}
