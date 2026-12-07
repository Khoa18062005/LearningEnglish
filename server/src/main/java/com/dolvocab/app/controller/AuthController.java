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
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.time.Duration;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;
    private final SecurityUtils securityUtils;
    private final GoogleTokenVerifier googleTokenVerifier;

    // ==================== [INPUT] Refresh token trong cookie HttpOnly (zdocument/input.md mục 7.2) ====================
    // JavaScript không đọc được refresh token nữa: dù trang có lỗi XSS, kẻ tấn công cũng không lấy được phiên 30 ngày.
    static final String REFRESH_COOKIE = "lexicon_rt";
    private static final String REFRESH_COOKIE_PATH = "/api/v1/auth";

    /** Bật khi chạy HTTPS (production). Để false khi chạy http://localhost hoặc http://IP-LAN lúc phát triển */
    @Value("${app.auth.refresh-cookie-secure:false}")
    private boolean refreshCookieSecure;

    @Value("${app.jwt.refresh-expiration-days:30}")
    private long refreshExpirationDays;

    private ResponseCookie refreshCookie(String token, Duration maxAge) {
        return ResponseCookie.from(REFRESH_COOKIE, token == null ? "" : token)
                .httpOnly(true)
                .secure(refreshCookieSecure)
                .sameSite("Strict")
                .path(REFRESH_COOKIE_PATH)
                .maxAge(maxAge)
                .build();
    }

    /** Đặt refresh token vào cookie và bỏ khỏi body trả về */
    private ResponseEntity<ApiResponse<AuthResponse>> withSession(HttpStatus status, String message, AuthResponse response) {
        ResponseEntity.BodyBuilder builder = ResponseEntity.status(status);
        if (response != null && response.getRefreshToken() != null) {
            builder.header(HttpHeaders.SET_COOKIE, refreshCookie(response.getRefreshToken(), Duration.ofDays(refreshExpirationDays)).toString());
            response.setRefreshToken(null);
        }
        return builder.body(ApiResponse.success(message, response));
    }

    /** Refresh token: ưu tiên cookie; body chỉ để tương thích phiên cũ còn lưu token ở localStorage */
    private static String pickRefreshToken(String cookieToken, RefreshTokenRequest body) {
        String token = cookieToken != null && !cookieToken.isBlank() ? cookieToken
                : body != null ? body.getRefreshToken() : null;
        if (token != null && token.length() > 1024) return null;
        return token == null || token.isBlank() ? null : token;
    }

    /** IP của client; nếu chạy sau reverse proxy cần bật server.forward-headers-strategy */
    private static String clientIp(HttpServletRequest httpRequest) {
        return httpRequest.getRemoteAddr();
    }

    @PostMapping("/send-registration-otp")
    public ResponseEntity<ApiResponse<Void>> sendRegistrationOtp(
            @Valid @RequestBody SendOtpRequest request, HttpServletRequest httpRequest) {
        authService.sendRegistrationOtp(request.getEmail(), clientIp(httpRequest));
        return ResponseEntity.ok(ApiResponse.success("Mã xác thực OTP đã được gửi về email của bạn. Vui lòng kiểm tra hộp thư (hiệu lực 3 phút). Nếu email đã có tài khoản, bạn sẽ nhận thư hướng dẫn đăng nhập thay cho mã.", null));
    }

    @PostMapping("/verify-registration-otp")
    public ResponseEntity<ApiResponse<Void>> verifyRegistrationOtp(@Valid @RequestBody VerifyOtpRequest request) {
        authService.verifyRegistrationOtp(request.getEmail(), request.getOtpCode());
        return ResponseEntity.ok(ApiResponse.success("Mã OTP hợp lệ.", null));
    }

    @PostMapping("/register")
    public ResponseEntity<ApiResponse<AuthResponse>> register(@Valid @RequestBody RegisterRequest request) {
        AuthResponse response = authService.register(request);
        return withSession(HttpStatus.CREATED, "Đăng ký tài khoản thành công", response);
    }

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<AuthResponse>> login(
            @Valid @RequestBody LoginRequest request, HttpServletRequest httpRequest) {
        AuthResponse response = authService.login(request, clientIp(httpRequest));
        return withSession(HttpStatus.OK, "Đăng nhập thành công", response);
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
        return withSession(HttpStatus.OK, "Đăng nhập Google thành công", response);
    }

    @PostMapping("/refresh")
    public ResponseEntity<ApiResponse<AuthResponse>> refresh(
            @CookieValue(name = REFRESH_COOKIE, required = false) String cookieToken,
            @RequestBody(required = false) RefreshTokenRequest request) {
        String token = pickRefreshToken(cookieToken, request);
        if (token == null) throw new BadCredentialsException("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
        return withSession(HttpStatus.OK, "Làm mới phiên đăng nhập thành công", authService.refresh(token));
    }

    @PostMapping("/logout")
    public ResponseEntity<ApiResponse<Void>> logout(
            @CookieValue(name = REFRESH_COOKIE, required = false) String cookieToken,
            @RequestBody(required = false) RefreshTokenRequest request) {
        authService.logout(pickRefreshToken(cookieToken, request));
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, refreshCookie("", Duration.ZERO).toString())
                .body(ApiResponse.success("Đăng xuất thành công", null));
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

    @PostMapping(value = "/avatar", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<UserResponse>> uploadAvatar(@RequestParam("file") MultipartFile file) {
        User currentUser = securityUtils.getCurrentUser();
        UserResponse response = authService.updateAvatar(currentUser.getEmail(), file);
        return ResponseEntity.ok(ApiResponse.success("Cập nhật ảnh đại diện thành công", response));
    }

    @DeleteMapping("/avatar")
    public ResponseEntity<ApiResponse<UserResponse>> deleteAvatar() {
        User currentUser = securityUtils.getCurrentUser();
        UserResponse response = authService.deleteAvatar(currentUser.getEmail());
        return ResponseEntity.ok(ApiResponse.success("Đã xóa ảnh đại diện", response));
    }
}
