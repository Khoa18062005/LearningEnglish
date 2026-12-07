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
import com.dolvocab.app.service.CloudinaryService;
import com.dolvocab.app.service.EmailService;
import com.dolvocab.app.service.GoogleTokenVerifier;
import com.dolvocab.app.service.RefreshTokenService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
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
    private final CloudinaryService cloudinaryService;
    private final MongoTemplate mongoTemplate;

    // Giới hạn chống dò mật khẩu và spam OTP
    private static final int LOGIN_MAX_FAILS_PER_EMAIL = 5;
    private static final int LOGIN_MAX_FAILS_PER_IP = 20;
    private static final Duration LOGIN_WINDOW = Duration.ofMinutes(15);
    private static final int OTP_MAX_SENDS_PER_IP = 10;
    private static final Duration OTP_IP_WINDOW = Duration.ofHours(1);
    private static final int OTP_MAX_SENDS_PER_EMAIL_DAY = 10;
    private static final Duration OTP_EMAIL_DAY_WINDOW = Duration.ofHours(24);

    // Hash BCrypt giả hợp lệ (60 ký tự) để giữ thời gian phản hồi đăng nhập đồng đều khi email không tồn tại (chống timing attack)
    private static final String DUMMY_BCRYPT_HASH =
            "$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private static final int OTP_TTL_MINUTES = 3;
    private static final int OTP_RESEND_COOLDOWN_SECONDS = 60;
    private static final int OTP_MAX_ATTEMPTS = 5;

    /** Cấp access token + refresh token cho user (tạo familyId mới khi đăng nhập) */
    private AuthResponse buildAuthResponse(User user) {
        return buildAuthResponse(user, null);
    }

    /** Cấp access token + refresh token trong cùng familyId (dùng khi xoay vòng refresh token) */
    private AuthResponse buildAuthResponse(User user, String familyId) {
        String refreshToken = (familyId != null && !familyId.isBlank())
                ? refreshTokenService.issueInFamily(user.getId(), familyId)
                : refreshTokenService.issue(user.getId());
        return AuthResponse.builder()
                .accessToken(jwtProvider.generateToken(user.getEmail()))
                .refreshToken(refreshToken)
                .expiresIn(jwtProvider.getExpirationSeconds())
                .tokenType("Bearer")
                .user(UserResponse.fromEntity(user))
                .build();
    }

    private void checkOtpSendLimit(String clientIp, String normalizedEmail) {
        String ipKey = "otp-send-ip:" + clientIp;
        String emailKey = "otp-send-email-day:" + normalizedEmail;
        rateLimiter.check(ipKey, OTP_MAX_SENDS_PER_IP, OTP_IP_WINDOW, "Bạn đã yêu cầu gửi mã OTP quá nhiều lần.");
        rateLimiter.check(emailKey, OTP_MAX_SENDS_PER_EMAIL_DAY, OTP_EMAIL_DAY_WINDOW,
                "Email này đã nhận quá số lượng mã OTP cho phép trong ngày. Vui lòng thử lại sau.");
        rateLimiter.record(ipKey, OTP_IP_WINDOW);
        rateLimiter.record(emailKey, OTP_EMAIL_DAY_WINDOW);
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
            // Tăng số lần thử nguyên tử ($inc) có điều kiện attempts < 5 để tránh vượt giới hạn khi gửi request song song
            Criteria attemptGuard = new Criteria().orOperator(
                    Criteria.where("attempts").lt(OTP_MAX_ATTEMPTS),
                    Criteria.where("attempts").is(null)
            );
            Query incQuery = Query.query(new Criteria().andOperator(
                    Criteria.where("_id").is(new ObjectId(otp.getId())),
                    attemptGuard
            ));
            OtpVerification updated = mongoTemplate.findAndModify(
                    incQuery,
                    new Update().inc("attempts", 1),
                    FindAndModifyOptions.options().returnNew(true),
                    OtpVerification.class
            );
            if (updated == null || (updated.getAttempts() != null && updated.getAttempts() >= OTP_MAX_ATTEMPTS)) {
                otpVerificationRepository.deleteById(otp.getId());
                throw new IllegalArgumentException("Mã OTP đã bị khóa do nhập sai quá 5 lần. Vui lòng yêu cầu gửi lại mã mới.");
            }
            throw new IllegalArgumentException("Mã OTP không chính xác. Vui lòng kiểm tra lại email (lần thử "
                    + updated.getAttempts() + "/" + OTP_MAX_ATTEMPTS + ").");
        }
    }

    @Override
    @Transactional
    public void sendRegistrationOtp(String rawEmail, String clientIp) {
        String normalizedEmail = normalizeEmail(rawEmail);
        checkOtpSendLimit(clientIp, normalizedEmail);

        // [INPUT] Không báo trên màn hình email đã có tài khoản (tránh dò danh sách email); gửi thư báo cho chủ email
        // thay cho mã OTP. Người dùng thật sẽ đọc thư và đăng nhập. zdocument/input.md mục 7.5
        if (userRepository.existsByEmail(normalizedEmail)) {
            emailService.sendAccountExistsEmail(normalizedEmail);
            return;
        }

        String otpCode = issueOtp(normalizedEmail, OtpPurpose.REGISTER);
        emailService.sendOtpEmail(normalizedEmail, otpCode);
    }

    @Override
    // Không rollback khi sai OTP: số lần thử / việc xóa mã phải được lưu lại, nếu không giới hạn 5 lần mất tác dụng
    @Transactional(noRollbackFor = IllegalArgumentException.class)
    public void verifyRegistrationOtp(String rawEmail, String rawOtpCode) {
        checkOtp(normalizeEmail(rawEmail), OtpPurpose.REGISTER, rawOtpCode);
    }

    @Override
    @Transactional(noRollbackFor = IllegalArgumentException.class)
    public AuthResponse register(RegisterRequest request) {
        String normalizedEmail = request.getEmail().trim().toLowerCase();

        // 1. Xác thực mã OTP 6 số trước (cùng giới hạn 5 lần thử như bước xác thực). Email đã có tài khoản thì không
        //    có mã nào được tạo nên luôn báo sai mã — không lộ email đã đăng ký (zdocument/input.md mục 7.5)
        checkOtp(normalizedEmail, OtpPurpose.REGISTER, request.getOtpCode());

        // 2. Kiểm tra email trùng (phòng trường hợp tài khoản được tạo trong lúc đang đăng ký)
        if (userRepository.existsByEmail(normalizedEmail)) {
            throw new IllegalArgumentException("Không thể đăng ký với email này. Vui lòng đăng nhập hoặc dùng chức năng Quên mật khẩu.");
        }

        // 3. Kiểm tra định dạng mật khẩu và giới hạn 72 byte UTF-8 của BCrypt (CVE-2025-22228)
        validatePasswordByteLength(request.getPassword());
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

        validatePasswordByteLength(request.getPassword());

        User user = userRepository.findByEmail(normalizedEmail).orElse(null);
        // Luôn chạy BCrypt kể cả khi email không tồn tại để thời gian phản hồi đồng đều (chống dò email theo thời gian)
        String hashToCheck = (user != null && user.getPassword() != null) ? user.getPassword() : DUMMY_BCRYPT_HASH;
        boolean passwordMatched = passwordEncoder.matches(request.getPassword(), hashToCheck);
        if (user == null || !passwordMatched) {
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
    // Không rollback khi refresh token bị từ chối: việc thu hồi chuỗi phiên (reuse detection) phải được lưu lại
    @Transactional(noRollbackFor = BadCredentialsException.class)
    public AuthResponse refresh(String rawRefreshToken) {
        RefreshTokenService.ConsumedToken consumed = refreshTokenService.consumeAndTrackFamily(rawRefreshToken);
        User user = userRepository.findById(consumed.userId())
                .orElseThrow(() -> new BadCredentialsException("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."));
        return buildAuthResponse(user, consumed.familyId());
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
        checkOtpSendLimit(clientIp, normalizedEmail);

        // Không báo email có tồn tại hay không, để tránh dò danh sách tài khoản
        if (!userRepository.existsByEmail(normalizedEmail)) {
            log.debug("Bỏ qua yêu cầu đặt lại mật khẩu cho địa chỉ email chưa tồn tại.");
            return;
        }

        String otpCode = issueOtp(normalizedEmail, OtpPurpose.RESET_PASSWORD);
        emailService.sendPasswordResetOtpEmail(normalizedEmail, otpCode);
    }

    @Override
    @Transactional(noRollbackFor = IllegalArgumentException.class)
    public void verifyPasswordResetOtp(String rawEmail, String rawOtpCode) {
        checkOtp(normalizeEmail(rawEmail), OtpPurpose.RESET_PASSWORD, rawOtpCode);
    }

    @Override
    @Transactional(noRollbackFor = IllegalArgumentException.class)
    public void resetPassword(ResetPasswordRequest request) {
        String normalizedEmail = normalizeEmail(request.getEmail());

        checkOtp(normalizedEmail, OtpPurpose.RESET_PASSWORD, request.getOtpCode());

        User user = userRepository.findByEmail(normalizedEmail)
                .orElseThrow(() -> new IllegalArgumentException("Mã OTP không tồn tại hoặc đã hết hạn. Vui lòng yêu cầu gửi mã mới."));

        validatePasswordByteLength(request.getNewPassword());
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

        if (request.getProvinceCode() != null) {
            user.setProvinceCode(request.getProvinceCode());
        }
        if (request.getProvinceName() != null) {
            user.setProvinceName(request.getProvinceName().trim());
        }
        if (request.getWardCode() != null) {
            user.setWardCode(request.getWardCode());
        }
        if (request.getWardName() != null) {
            user.setWardName(request.getWardName().trim());
        }
        if (request.getAddressDetail() != null) {
            user.setAddressDetail(request.getAddressDetail().trim());
        }

        User updatedUser = userRepository.save(user);
        return UserResponse.fromEntity(updatedUser);
    }

    @Override
    @Transactional
    public UserResponse updateAvatar(String email, MultipartFile file) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new UsernameNotFoundException("Không tìm thấy người dùng với email: " + email));

        String avatarUrl = cloudinaryService.uploadAvatar(user.getId(), file);
        user.setAvatarUrl(avatarUrl);
        User updatedUser = userRepository.save(user);
        return UserResponse.fromEntity(updatedUser);
    }

    @Override
    @Transactional
    public UserResponse deleteAvatar(String email) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new UsernameNotFoundException("Không tìm thấy người dùng với email: " + email));

        cloudinaryService.deleteAvatar(user.getId());
        user.setAvatarUrl(null);
        User updatedUser = userRepository.save(user);
        return UserResponse.fromEntity(updatedUser);
    }

    private void validatePasswordByteLength(String password) {
        if (password != null && password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new IllegalArgumentException("Mật khẩu không được vượt quá 72 byte UTF-8.");
        }
    }
}
