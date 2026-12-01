package com.dolvocab.app.exception;

/** Vượt giới hạn số lần thử (đăng nhập sai, gửi OTP...) → HTTP 429 */
public class TooManyRequestsException extends RuntimeException {
    public TooManyRequestsException(String message) {
        super(message);
    }
}
