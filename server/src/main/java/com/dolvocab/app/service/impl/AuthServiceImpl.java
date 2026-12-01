package com.dolvocab.app.service.impl;

import com.dolvocab.app.dto.request.LoginRequest;
import com.dolvocab.app.dto.request.RegisterRequest;
import com.dolvocab.app.dto.request.ResetPasswordRequest;
import com.dolvocab.app.dto.request.UpdateProfileRequest;
import com.dolvocab.app.dto.response.AuthResponse;
import com.dolvocab.app.dto.response.UserResponse;
import com.dolvocab.app.entity.OtpVerification;
import com.dolvocab.app.entity.User;
import com.dolvocab.app.entity.enums.OtpPurpose;
import com.dolvocab.app.entity.enums.Role;
import com.dolvocab.app.repository.OtpVerificationRepository;
import com.dolvocab.app.repository.UserRepository;
import com.dolvocab.app.security.RequestRateLimiter;
import com.dolvocab.app.security.jwt.JwtProvider;
import com.dolvocab.app.service.AuthService;
import com.dolvocab.app.service.EmailService;
import com.dolvocab.app.service.GoogleTokenVerifier;
import com.dolvocab.app.service.RefreshTokenService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuthServiceImpl implements AuthService {

    private final UserRepository userRepository;
    private final OtpVerificationRepository otpVerificationRepository;
    private final EmailService emailService;
    private final PasswordEncoder passwordEncoder;
    private final JwtProvider jwtProvider;
    private final RefreshTokenService refreshTokenService;
    private final RequestRateLimiter rateLimiter;
    private final GoogleTokenVerifier googleTokenVerifier;

    // Giới hạn chống dò mật khẩu và spam OTP
    private static final int LOGIN_MAX_FAILS_PER_EMAIL = 5;
    private static final int LOGIN_MAX_FAILS_PER_IP = 20;
    private static final Duration LOGIN_WINDOW = Duration.ofMinutes(15);
    private static final int OTP_MAX_SENDS_PER_IP = 10;
    private static final Duration OTP_IP_WINDOW = Duration.ofHours(1);

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private static final int OTP_TTL_MINUTES = 3;
    private static final int OTP_RESEND_COOLDOWN_SECONDS = 60;
    private static final int OTP_MAX_ATTEMPTS = 5;

    /** Cấp access token + refresh token cho user */
    private AuthResponse buildAuthResponse(User user) {
        return AuthResponse.builder()
                .accessToken(jwtProvider.generateToken(user.getEmail()))
                .refreshToken(refreshTokenService.issue(user.getId()))
                .expiresIn(jwtProvider.getExpirationSeconds())
                .tokenType("Bearer")
                .user(UserResponse.fromEntity(user))
                .build();
    }

    private void checkOtpSendLimit(String clientIp) {
        String key = "otp-send-ip:" + clientIp;
        rateLimiter.check(key, OTP_MAX_SENDS_PER_IP, OTP_IP_WINDOW, "Bạn đã yêu cầu gửi mã OTP quá nhiều lần.");
        rateLimiter.record(key, OTP_IP_WINDOW);
    }

    private static String normalizeEmail(String rawEmail) {
        return rawEmail == null ? "" : rawEmail.trim().toLowerCase();
    }

    /**
     * Tạo mã OTP 6 số mới cho email theo mục đích, thay mã cũ cùng mục đích.
     * Chặn gửi lại trong vòng 60 giây để tránh spam email.
     */
    private String issueOtp(String email, OtpPurpose purpose) {
        otpVerificationRepository.findTopByEmailAndPurposeOrderByCreatedAtDesc(email, purpose).ifPresent(last -> {
            if (last.getCreatedAt() != null) {
                long elapsed = Duration.between(last.getCreatedAt(), LocalDateTime.now()).getSeconds();
                if (elapsed < OTP_RESEND_COOLDOWN_SECONDS) {
                    throw new IllegalArgumentException("Vui lòng chờ " + (OTP_RESEND_COOLDOWN_SECONDS - elapsed)
                            + " giây trước khi yêu cầu gửi lại mã OTP.");
                }
            }
        });

        String otpCode = String.valueOf(100000 + SECURE_RANDOM.nextInt(900000));
        otpVerificationRepository.deleteByEmailAndPurpose(email, purpose);
        otpVerificationRepository.save(OtpVerification.builder()
                .email(email)
                .otpCode(otpCode)
                .purpose(purpose)
                .expiresAt(LocalDateTime.now().plusMinutes(OTP_TTL_MINUTES))
                .build());
        return otpCode;
    }

    /**
     * Kiểm tra mã OTP theo mục đích: hết hạn, khóa sau 5 lần sai, sai mã thì tăng số lần thử.
     * Không xóa mã khi đúng (bước cuối tự xóa sau khi dùng).
     */
    private void checkOtp(String email, OtpPurpose purpose, String rawOtpCode) {
        String otpCode = rawOtpCode != null ? rawOtpCode.trim() : "";

        OtpVerification otp = otpVerificationRepository.findTopByEmailAndPurposeOrderByCreatedAtDesc(email, purpose)
                .orElseThrow(() -> new IllegalArgumentException("Mã OTP không tồn tại hoặc đã hết hạn. Vui lòng yêu cầu gửi mã mới."));

        if (otp.getExpiresAt().isBefore(LocalDateTime.now())) {
            otpVerificationRepository.delete(otp);
            throw new IllegalArgumentException("Mã OTP đã hết hiệu lực (quá thời hạn 3 phút). Vui lòng nhấn 'Gửi lại mã' để nhận mã mới.");
        }

        int attempts = otp.getAttempts() == null ? 0 : otp.getAttempts();
        if (attempts >= OTP_MAX_ATTEMPTS) {
            otpVerificationRepository.delete(otp);
            throw new IllegalArgumentException("Mã OTP đã bị khóa do nhập sai quá 5 lần. Vui lòng yêu cầu gửi lại mã mới.");
        }

        if (!otp.getOtpCode().equals(otpCode)) {
            otp.setAttempts(attempts + 1);
            otpVerificationRepository.save(otp);
            throw new IllegalArgumentException("Mã OTP không chính xác. Vui lòng kiểm tra lại email (lần thử "
                    + otp.getAttempts() + "/" + OTP_MAX_ATTEMPTS + ").");
        }
    }

    @Override
    @Transactional
    public void sendRegistrationOtp(String rawEmail, String clientIp) {
        String normalizedEmail = normalizeEmail(rawEmail);
        checkOtpSendLimit(clientIp);

        if (userRepository.existsByEmail(normalizedEmail)) {
            throw new IllegalArgumentException("Email '" + normalizedEmail + "' đã được sử dụng. Vui lòng chọn email khác.");
        }

        String otpCode = issueOtp(normalizedEmail, OtpPurpose.REGISTER);
        emailService.sendOtpEmail(normalizedEmail, otpCode);
    }

    @Override
    @Transactional
    public void verifyRegistrationOtp(String rawEmail, String rawOtpCode) {
        checkOtp(normalizeEmail(rawEmail), OtpPurpose.REGISTER, rawOtpCode);
    }

    @Override
    @Transactional
    public AuthResponse register(RegisterRequest request) {
        String normalizedEmail = request.getEmail().trim().toLowerCase();

        // 1. Kiểm tra email trùng
        if (userRepository.existsByEmail(normalizedEmail)) {
            throw new IllegalArgumentException("Email '" + normalizedEmail + "' đã được sử dụng. Vui lòng chọn email khác.");
        }

        // 2. Xác thực mã OTP 6 số (cùng giới hạn 5 lần thử như bước xác thực)
        checkOtp(normalizedEmail, OtpPurpose.REGISTER, request.getOtpCode());

        // 3. Kiểm tra định dạng mật khẩu
        if (request.getPassword() == null || request.getPassword().length() < 8
                || !request.getPassword().matches(".*[A-Z].*")
                || !request.getPassword().matches(".*[0-9].*")
                || !request.getPassword().matches(".*[^a-zA-Z0-9].*")) {
            throw new IllegalArgumentException("Mật khẩu phải có tối thiểu 8 ký tự, bao gồm chữ cái viết hoa, chữ số và ký tự đặc biệt.");
        }

        // 4. Tạo User kèm địa chỉ (cấu trúc 2 cấp sau sáp nhập)
        User.Address address = User.Address.builder()
                .provinceCode(request.getProvinceCode())
                .provinceName(request.getProvinceName() != null ? request.getProvinceName().trim() : null)
                .wardCode(request.getWardCode())
                .wardName(request.getWardName() != null ? request.getWardName().trim() : null)
                .detail(request.getAddressDetail() != null ? request.getAddressDetail().trim() : null)
                .build();

        User user = User.builder()
                .email(normalizedEmail)
                .password(passwordEncoder.encode(request.getPassword()))
                .fullName(request.getFullName().trim())
                .dateOfBirth(request.getDateOfBirth())
                .gender(request.getGender())
                .address(address)
                .role(Role.ROLE_USER)
                .build();

        User savedUser = userRepository.save(user);

        // 5. Xóa OTP sau khi đăng ký thành công
        otpVerificationRepository.deleteByEmailAndPurpose(normalizedEmail, OtpPurpose.REGISTER);

        // 6. Phát sinh access token + refresh token
        return buildAuthResponse(savedUser);
    }

    @Override
    @Transactional
    public AuthResponse login(LoginRequest request, String clientIp) {
        String normalizedEmail = normalizeEmail(request.getEmail());
        String emailKey = "login-email:" + normalizedEmail;
        String ipKey = "login-ip:" + clientIp;
        String limitMessage = "Bạn đã đăng nhập sai quá nhiều lần.";

        rateLimiter.check(emailKey, LOGIN_MAX_FAILS_PER_EMAIL, LOGIN_WINDOW, limitMessage);
        rateLimiter.check(ipKey, LOGIN_MAX_FAILS_PER_IP, LOGIN_WINDOW, limitMessage);

        User user = userRepository.findByEmail(normalizedEmail).orElse(null);
        if (user == null || !passwordEncoder.matches(request.getPassword(), user.getPassword())) {
            rateLimiter.record(emailKey, LOGIN_WINDOW);
            rateLimiter.record(ipKey, LOGIN_WINDOW);
            throw new BadCredentialsException("Email hoặc mật khẩu không chính xác");
        }

        rateLimiter.clear(emailKey);
        return buildAuthResponse(user);
    }

    @Override
    @Transactional
    public AuthResponse loginWithGoogle(String idToken, String clientIp) {
        String ipKey = "google-ip:" + clientIp;
        rateLimiter.check(ipKey, LOGIN_MAX_FAILS_PER_IP, LOGIN_WINDOW, "Bạn đã thử đăng nhập quá nhiều lần.");

        GoogleTokenVerifier.GoogleUser googleUser;
        try {
            googleUser = googleTokenVerifier.verify(idToken);
        } catch (BadCredentialsException e) {
            rateLimiter.record(ipKey, LOGIN_WINDOW);
            throw e;
        }

        // Email đã có tài khoản thì đăng nhập; chưa có thì tạo tài khoản mới
        // (mật khẩu ngẫu nhiên, người dùng có thể đặt mật khẩu qua "Quên mật khẩu")
        User user = userRepository.findByEmail(googleUser.email()).orElseGet(() -> {
            String fullName = googleUser.name() != null && !googleUser.name().isBlank()
                    ? googleUser.name()
                    : googleUser.email().substring(0, googleUser.email().indexOf('@'));
            return userRepository.save(User.builder()
                    .email(googleUser.email())
                    .password(passwordEncoder.encode(UUID.randomUUID() + "-" + UUID.randomUUID()))
                    .fullName(fullName)
                    .role(Role.ROLE_USER)
                    .build());
        });

        return buildAuthResponse(user);
    }

    @Override
    @Transactional
    public AuthResponse refresh(String rawRefreshToken) {
        String userId = refreshTokenService.consume(rawRefreshToken);
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BadCredentialsException("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."));
        return buildAuthResponse(user);
    }

    @Override
    @Transactional
    public void logout(String rawRefreshToken) {
        refreshTokenService.revoke(rawRefreshToken);
    }

    @Override
    @Transactional
    public void sendPasswordResetOtp(String rawEmail, String clientIp) {
        String normalizedEmail = normalizeEmail(rawEmail);
        checkOtpSendLimit(clientIp);

        // Không báo email có tồn tại hay không, để tránh dò danh sách tài khoản
        if (!userRepository.existsByEmail(normalizedEmail)) {
            log.info("Yêu cầu đặt lại mật khẩu cho email chưa đăng ký: {}", normalizedEmail);
            return;
        }

        String otpCode = issueOtp(normalizedEmail, OtpPurpose.RESET_PASSWORD);
        emailService.sendPasswordResetOtpEmail(normalizedEmail, otpCode);
    }

    @Override
    @Transactional
    public void verifyPasswordResetOtp(String rawEmail, String rawOtpCode) {
        checkOtp(normalizeEmail(rawEmail), OtpPurpose.RESET_PASSWORD, rawOtpCode);
    }

    @Override
    @Transactional
    public void resetPassword(ResetPasswordRequest request) {
        String normalizedEmail = normalizeEmail(request.getEmail());

        checkOtp(normalizedEmail, OtpPurpose.RESET_PASSWORD, request.getOtpCode());

        User user = userRepository.findByEmail(normalizedEmail)
                .orElseThrow(() -> new IllegalArgumentException("Mã OTP không tồn tại hoặc đã hết hạn. Vui lòng yêu cầu gửi mã mới."));

        if (passwordEncoder.matches(request.getNewPassword(), user.getPassword())) {
            throw new IllegalArgumentException("Mật khẩu mới phải khác mật khẩu hiện tại.");
        }

        user.setPassword(passwordEncoder.encode(request.getNewPassword()));
        // Đăng xuất mọi phiên cũ: token phát hành trước thời điểm này bị từ chối
        user.setPasswordChangedAt(LocalDateTime.now());
        userRepository.save(user);
        refreshTokenService.revokeAll(user.getId());

        otpVerificationRepository.deleteByEmailAndPurpose(normalizedEmail, OtpPurpose.RESET_PASSWORD);
    }

    @Override
    @Transactional(readOnly = true)
    public UserResponse getCurrentUser(String email) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new UsernameNotFoundException("Không tìm thấy người dùng với email: " + email));

        return UserResponse.fromEntity(user);
    }

    @Override
    @Transactional
    public UserResponse updateProfile(String email, UpdateProfileRequest request) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new UsernameNotFoundException("Không tìm thấy người dùng với email: " + email));

        if (request.getFullName() != null && !request.getFullName().trim().isEmpty()) {
            user.setFullName(request.getFullName().trim());
        }
        if (request.getDateOfBirth() != null) {
            user.setDateOfBirth(request.getDateOfBirth());
        }
        if (request.getGender() != null) {
            user.setGender(request.getGender());
        }

        user.setProvinceCode(request.getProvinceCode());
        user.setProvinceName(request.getProvinceName() != null ? request.getProvinceName().trim() : null);
        user.setWardCode(request.getWardCode());
        user.setWardName(request.getWardName() != null ? request.getWardName().trim() : null);
        if (request.getAddressDetail() != null) {
            user.setAddressDetail(request.getAddressDetail().trim());
        }

        User updatedUser = userRepository.save(user);
        return UserResponse.fromEntity(updatedUser);
    }
}
