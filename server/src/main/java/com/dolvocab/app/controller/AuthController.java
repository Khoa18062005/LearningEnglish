package com.dolvocab.app.controller;

import com.dolvocab.app.dto.request.GoogleLoginRequest;
import com.dolvocab.app.dto.request.LoginRequest;
import com.dolvocab.app.dto.request.RefreshTokenRequest;
import com.dolvocab.app.dto.request.RegisterRequest;
import com.dolvocab.app.dto.request.ResetPasswordRequest;
import com.dolvocab.app.dto.request.SendOtpRequest;
import com.dolvocab.app.dto.request.UpdateProfileRequest;
import com.dolvocab.app.dto.request.VerifyOtpRequest;
import com.dolvocab.app.dto.response.ApiResponse;
import com.dolvocab.app.dto.response.AuthResponse;
import com.dolvocab.app.dto.response.UserResponse;
import com.dolvocab.app.entity.User;
import com.dolvocab.app.security.SecurityUtils;
import com.dolvocab.app.service.AuthService;
import com.dolvocab.app.service.GoogleTokenVerifier;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;
    private final SecurityUtils securityUtils;
    private final GoogleTokenVerifier googleTokenVerifier;

    /** IP của client; nếu chạy sau reverse proxy cần bật server.forward-headers-strategy */
    private static String clientIp(HttpServletRequest httpRequest) {
        return httpRequest.getRemoteAddr();
    }

    @PostMapping("/send-registration-otp")
    public ResponseEntity<ApiResponse<Void>> sendRegistrationOtp(
            @Valid @RequestBody SendOtpRequest request, HttpServletRequest httpRequest) {
        authService.sendRegistrationOtp(request.getEmail(), clientIp(httpRequest));
        return ResponseEntity.ok(ApiResponse.success("Mã xác thực OTP đã được gửi về email của bạn. Vui lòng kiểm tra hộp thư (hiệu lực 3 phút).", null));
    }

    @PostMapping("/verify-registration-otp")
    public ResponseEntity<ApiResponse<Void>> verifyRegistrationOtp(@Valid @RequestBody VerifyOtpRequest request) {
        authService.verifyRegistrationOtp(request.getEmail(), request.getOtpCode());
        return ResponseEntity.ok(ApiResponse.success("Mã OTP hợp lệ.", null));
    }

    @PostMapping("/register")
    public ResponseEntity<ApiResponse<AuthResponse>> register(@Valid @RequestBody RegisterRequest request) {
        AuthResponse response = authService.register(request);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.success("Đăng ký tài khoản thành công", response));
    }

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<AuthResponse>> login(
            @Valid @RequestBody LoginRequest request, HttpServletRequest httpRequest) {
        AuthResponse response = authService.login(request, clientIp(httpRequest));
        return ResponseEntity.ok(ApiResponse.success("Đăng nhập thành công", response));
    }

    @GetMapping("/google/config")
    public ResponseEntity<ApiResponse<Map<String, Object>>> googleConfig() {
        return ResponseEntity.ok(ApiResponse.success(Map.of(
                "enabled", googleTokenVerifier.isEnabled(),
                "clientId", googleTokenVerifier.getClientId())));
    }

    @PostMapping("/google")
    public ResponseEntity<ApiResponse<AuthResponse>> loginWithGoogle(
            @Valid @RequestBody GoogleLoginRequest request, HttpServletRequest httpRequest) {
        AuthResponse response = authService.loginWithGoogle(request.getIdToken(), clientIp(httpRequest));
        return ResponseEntity.ok(ApiResponse.success("Đăng nhập Google thành công", response));
    }

    @PostMapping("/refresh")
    public ResponseEntity<ApiResponse<AuthResponse>> refresh(@Valid @RequestBody RefreshTokenRequest request) {
        return ResponseEntity.ok(ApiResponse.success("Làm mới phiên đăng nhập thành công", authService.refresh(request.getRefreshToken())));
    }

    @PostMapping("/logout")
    public ResponseEntity<ApiResponse<Void>> logout(@RequestBody(required = false) RefreshTokenRequest request) {
        authService.logout(request != null ? request.getRefreshToken() : null);
        return ResponseEntity.ok(ApiResponse.success("Đăng xuất thành công", null));
    }

    @PostMapping("/forgot-password/send-otp")
    public ResponseEntity<ApiResponse<Void>> sendPasswordResetOtp(
            @Valid @RequestBody SendOtpRequest request, HttpServletRequest httpRequest) {
        authService.sendPasswordResetOtp(request.getEmail(), clientIp(httpRequest));
        return ResponseEntity.ok(ApiResponse.success(
                "Nếu email đã đăng ký tài khoản, mã OTP sẽ được gửi tới hộp thư của bạn (hiệu lực 3 phút).", null));
    }

    @PostMapping("/forgot-password/verify-otp")
    public ResponseEntity<ApiResponse<Void>> verifyPasswordResetOtp(@Valid @RequestBody VerifyOtpRequest request) {
        authService.verifyPasswordResetOtp(request.getEmail(), request.getOtpCode());
        return ResponseEntity.ok(ApiResponse.success("Mã OTP hợp lệ.", null));
    }

    @PostMapping("/forgot-password/reset")
    public ResponseEntity<ApiResponse<Void>> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        authService.resetPassword(request);
        return ResponseEntity.ok(ApiResponse.success("Đặt lại mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới.", null));
    }

    @GetMapping("/me")
    public ResponseEntity<ApiResponse<UserResponse>> getCurrentUser() {
        User currentUser = securityUtils.getCurrentUser();
        UserResponse response = authService.getCurrentUser(currentUser.getEmail());
        return ResponseEntity.ok(ApiResponse.success("Lấy thông tin người dùng thành công", response));
    }

    @PutMapping("/profile")
    public ResponseEntity<ApiResponse<UserResponse>> updateProfile(@Valid @RequestBody UpdateProfileRequest request) {
        User currentUser = securityUtils.getCurrentUser();
        UserResponse response = authService.updateProfile(currentUser.getEmail(), request);
        return ResponseEntity.ok(ApiResponse.success("Cập nhật thông tin cá nhân thành công", response));
    }
}
