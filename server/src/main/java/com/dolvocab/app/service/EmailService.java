package com.dolvocab.app.service;

public interface EmailService {

    /**
     * Gửi mã OTP xác thực đăng ký tài khoản qua email.
     *
     * @param toEmail Email người nhận
     * @param otpCode Mã OTP 6 chữ số
     */
    void sendOtpEmail(String toEmail, String otpCode);

    /**
     * Gửi mã OTP đặt lại mật khẩu qua email.
     *
     * @param toEmail Email người nhận
     * @param otpCode Mã OTP 6 chữ số
     */
    void sendPasswordResetOtpEmail(String toEmail, String otpCode);

    /**
     * [INPUT] Có người dùng email này để đăng ký tài khoản mới nhưng email đã có tài khoản: báo cho chủ email
     * thay vì báo trên màn hình, để người khác không dò được email nào đã đăng ký (zdocument/input.md mục 7.5).
     */
    void sendAccountExistsEmail(String toEmail);
}
