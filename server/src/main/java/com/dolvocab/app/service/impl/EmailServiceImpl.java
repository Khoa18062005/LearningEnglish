package com.dolvocab.app.service.impl;

import com.dolvocab.app.service.EmailService;
import jakarta.mail.internet.MimeMessage;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;

@Slf4j
@Service
public class EmailServiceImpl implements EmailService {

    private final JavaMailSender mailSender;

    @Value("${spring.mail.username:no-reply@lexiconvocab.com}")
    private String fromEmail;

    @Value("${app.name:LexiconVocab LMS}")
    private String appName;

    public EmailServiceImpl(@Autowired(required = false) JavaMailSender mailSender) {
        this.mailSender = mailSender;
    }

    @Async
    @Override
    public void sendOtpEmail(String toEmail, String otpCode) {
        sendOtp(toEmail, otpCode,
                "Mã xác thực đăng ký tài khoản",
                "Bạn vừa yêu cầu mã xác thực OTP để tiến hành đăng ký tài khoản trên hệ thống <strong>LexiconVocab LMS</strong>.");
    }

    @Async
    @Override
    public void sendPasswordResetOtpEmail(String toEmail, String otpCode) {
        sendOtp(toEmail, otpCode,
                "Mã xác thực đặt lại mật khẩu",
                "Bạn vừa yêu cầu đặt lại mật khẩu cho tài khoản <strong>LexiconVocab LMS</strong> gắn với email này.");
    }

    @Async
    @Override
    public void sendAccountExistsEmail(String toEmail) {
        if (mailSender == null) {
            log.warn("JavaMailSender chưa được cấu hình. Bỏ qua thư báo email đã có tài khoản cho {}", toEmail);
            return;
        }
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, MimeMessageHelper.MULTIPART_MODE_MIXED_RELATED, StandardCharsets.UTF_8.name());
            helper.setFrom(fromEmail, appName);
            helper.setTo(toEmail);
            helper.setSubject("[" + appName + "] Email của bạn đã có tài khoản");
            helper.setText("""
                <!DOCTYPE html>
                <html lang="vi"><head><meta charset="UTF-8"></head>
                <body style="font-family: 'Segoe UI', Tahoma, sans-serif; background:#F8FAFC; padding:24px; color:#1E293B;">
                  <div style="max-width:520px; margin:0 auto; background:#FFFFFF; border:1px solid #E2E8F0; border-radius:18px; padding:24px;">
                    <p>Ai đó (có thể là bạn) vừa dùng email này để đăng ký tài khoản mới trên <strong>LexiconVocab LMS</strong>.</p>
                    <p>Email này <strong>đã có tài khoản</strong>, nên không có mã đăng ký nào được tạo. Bạn có thể đăng nhập,
                       hoặc dùng chức năng <strong>Quên mật khẩu</strong> nếu không nhớ mật khẩu.</p>
                    <p style="color:#64748B; font-size:13px;">Nếu không phải bạn, hãy bỏ qua thư này — tài khoản của bạn không bị thay đổi gì.</p>
                  </div>
                </body></html>
                """, true);
            mailSender.send(message);
        } catch (Exception e) {
            log.error("Không thể gửi thư báo email đã có tài khoản tới {}: {}", toEmail, e.getMessage());
        }
    }

    private void sendOtp(String toEmail, String otpCode, String subject, String introHtml) {
        if (mailSender == null) {
            // Chỉ in mã ra log khi chưa cấu hình gửi mail (môi trường dev), để vẫn thử nghiệm được
            log.warn("JavaMailSender chưa được cấu hình. Mã OTP cho {} ({}): [ {} ]", toEmail, subject, otpCode);
            return;
        }

        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, MimeMessageHelper.MULTIPART_MODE_MIXED_RELATED, StandardCharsets.UTF_8.name());

            helper.setFrom(fromEmail, appName);
            helper.setTo(toEmail);
            helper.setSubject("[" + appName + "] " + subject);
            helper.setText(buildOtpEmailHtml(otpCode, introHtml), true);

            mailSender.send(message);
            log.info("Đã gửi email OTP ({}) tới: {}", subject, toEmail);
        } catch (Exception e) {
            log.error("Không thể gửi email OTP tới {}: {}. Chi tiết lỗi:", toEmail, e.getMessage(), e);
            // Không rethrow để tránh crash async worker
        }
    }

    private String buildOtpEmailHtml(String otpCode, String introHtml) {
        return """
            <!DOCTYPE html>
            <html lang="vi">
            <head>
              <meta charset="UTF-8">
              <style>
                body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #F8FAFC; margin: 0; padding: 24px; color: #1E293B; }
                .card { max-width: 520px; margin: 0 auto; background: #FFFFFF; border-radius: 18px; border: 1px solid #E2E8F0; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0,0,0,0.05); }
                .header { background: linear-gradient(135deg, #B91C1C, #E31E24); padding: 28px 24px; text-align: center; color: #FFFFFF; }
                .header h1 { margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.5px; }
                .header p { margin: 6px 0 0 0; font-size: 13px; opacity: 0.9; }
                .body { padding: 32px 28px; text-align: center; }
                .body p { font-size: 14px; line-height: 1.6; color: #475569; margin: 0 0 18px 0; }
                .otp-box { margin: 24px auto; padding: 18px 24px; background: #FEF2F2; border: 2px dashed #FCA5A5; border-radius: 14px; display: inline-block; }
                .otp-code { font-size: 34px; font-weight: 800; letter-spacing: 8px; color: #E31E24; font-family: 'Courier New', monospace; }
                .expiry-note { font-size: 13px; color: #DC2626; font-weight: 600; margin-top: 10px; }
                .footer { padding: 18px 24px; background: #F1F5F9; border-top: 1px solid #E2E8F0; text-align: center; font-size: 12px; color: #94A3B8; }
              </style>
            </head>
            <body>
              <div class="card">
                <div class="header">
                  <h1>LexiconVocab LMS</h1>
                  <p>Hệ thống Học & Quản lý Từ vựng Tiếng Anh Tư Duy</p>
                </div>
                <div class="body">
                  <p>Xin chào bạn,<br>""" + introHtml + """
                  </p>
                  <p>Vui lòng sử dụng mã xác thực gồm 6 chữ số dưới đây:</p>
                  
                  <div class="otp-box">
                    <div class="otp-code">""" + otpCode + """
                    </div>
                  </div>
                  
                  <div class="expiry-note">⏱ Mã OTP có hiệu lực trong vòng 3 phút (180 giây).</div>
                  <p style="margin-top: 20px; font-size: 12px; color: #64748B;">Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email. Tuyệt đối không chia sẻ mã này cho bất kỳ ai.</p>
                </div>
                <div class="footer">
                  © 2026 LexiconVocab LMS. Mọi quyền được bảo lưu.
                </div>
              </div>
            </body>
            </html>
            """;
    }
}
