package com.dolvocab.app.service;

import com.dolvocab.app.dto.request.LoginRequest;
import com.dolvocab.app.dto.request.RegisterRequest;
import com.dolvocab.app.dto.request.ResetPasswordRequest;
import com.dolvocab.app.dto.request.UpdateProfileRequest;
import com.dolvocab.app.dto.response.AuthResponse;
import com.dolvocab.app.dto.response.UserResponse;
import org.springframework.web.multipart.MultipartFile;

public interface AuthService {

    /**
     * Tạo mã OTP 6 số ngẫu nhiên, lưu vào DB với hạn 3 phút và gửi qua email.
     * Nếu email đã tồn tại trong bảng users, ném ra ngoại lệ.
     * Nếu có mã cũ chưa hết hạn, sẽ xóa và reset lại thời gian 3 phút với mã mới.
     *
     * @param email Email người dùng đăng ký
     */
    void sendRegistrationOtp(String email, String clientIp);

    /**
     * Xác thực mã OTP 6 chữ số gửi qua email.
     *
     * @param email Email
     * @param otpCode Mã OTP 6 chữ số
     */
    void verifyRegistrationOtp(String email, String otpCode);

    AuthResponse register(RegisterRequest request);

    AuthResponse login(LoginRequest request, String clientIp);

    /** Đăng nhập / tạo tài khoản bằng Google ID token */
    AuthResponse loginWithGoogle(String idToken, String clientIp);

    /** Cấp access token + refresh token mới từ refresh token (token cũ bị thu hồi) */
    AuthResponse refresh(String refreshToken);

    /** Thu hồi refresh token của phiên hiện tại */
    void logout(String refreshToken);

    /** Gửi OTP đặt lại mật khẩu nếu email đã đăng ký (không báo email có tồn tại hay không). */
    void sendPasswordResetOtp(String email, String clientIp);

    /** Kiểm tra OTP đặt lại mật khẩu (không tiêu hao mã). */
    void verifyPasswordResetOtp(String email, String otpCode);

    /** Đặt mật khẩu mới bằng OTP; các phiên đăng nhập cũ bị vô hiệu. */
    void resetPassword(ResetPasswordRequest request);

    UserResponse getCurrentUser(String email);

    UserResponse updateProfile(String email, UpdateProfileRequest request);

    UserResponse updateAvatar(String email, MultipartFile file);

    UserResponse deleteAvatar(String email);
}
