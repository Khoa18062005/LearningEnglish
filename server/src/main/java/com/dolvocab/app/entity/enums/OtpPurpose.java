package com.dolvocab.app.entity.enums;

/**
 * Mục đích của mã OTP. Mã của mục đích này không dùng được cho mục đích khác
 * (ví dụ mã đặt lại mật khẩu không dùng để đăng ký tài khoản).
 */
public enum OtpPurpose {
    REGISTER,
    RESET_PASSWORD
}
