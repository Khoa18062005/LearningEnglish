import { useCallback, useEffect, useRef, useState } from 'react';
import ErrorPopup from '../../../components/ErrorPopup';
import { authApi } from '../../../api/authApi';
import AuthBanner from '../components/AuthBanner';
import OtpBlackHoleVerifier from '../components/OtpBlackHoleVerifier';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_TTL_SECONDS = 180;
const RESEND_COOLDOWN_SECONDS = 60;

const PASSWORD_RULES = [
  { id: 'length', label: 'Tối thiểu 8 ký tự', test: (p) => p.length >= 8 },
  { id: 'upper', label: 'Có chữ cái viết hoa', test: (p) => /[A-Z]/.test(p) },
  { id: 'digit', label: 'Có chữ số', test: (p) => /[0-9]/.test(p) },
  { id: 'special', label: 'Có ký tự đặc biệt', test: (p) => /[^a-zA-Z0-9]/.test(p) },
];

const OTP_LENGTH = 6;
const EMPTY_OTP = Array(OTP_LENGTH).fill('');

const formatSeconds = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

const STEP_TITLES = {
  email: { title: 'Quên mật khẩu', subtitle: 'Nhập email đã đăng ký, chúng tôi sẽ gửi mã OTP để đặt lại mật khẩu.' },
  otp: { title: 'Nhập mã xác thực', subtitle: '' },
  password: { title: 'Tạo mật khẩu mới', subtitle: 'Mật khẩu mới cần khác mật khẩu hiện tại.' },
  done: { title: 'Đặt lại mật khẩu thành công', subtitle: 'Bạn có thể đăng nhập bằng mật khẩu mới.' },
};

/**
 * Trang quên mật khẩu 3 bước: nhập email → nhập OTP gửi qua email → đặt mật khẩu mới.
 */
export default function ForgotPasswordPage({ initialEmail = '', onBackToLogin, onNavigateHome }) {
  const [step, setStep] = useState('email');
  const [email, setEmail] = useState(initialEmail);
  const [otpDigits, setOtpDigits] = useState(EMPTY_OTP);
  const otpRefs = useRef([]);
  const otpCode = otpDigits.join('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const clearErrorMessage = useCallback(() => setErrorMessage(''), []);
  const [expiresIn, setExpiresIn] = useState(0);
  const [resendIn, setResendIn] = useState(0);
  const [otpVerifyFlow, setOtpVerifyFlow] = useState(null); // null | { digits, status, errorMessage }
  const pendingOtpErrorRef = useRef('');

  // Đếm ngược thời hạn mã OTP và thời gian chờ gửi lại
  useEffect(() => {
    if (expiresIn <= 0 && resendIn <= 0) return undefined;
    const timer = setInterval(() => {
      setExpiresIn((s) => (s > 0 ? s - 1 : 0));
      setResendIn((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [expiresIn, resendIn]);

  const normalizedEmail = email.trim().toLowerCase();

  const sendOtp = async () => {
    setErrorMessage('');
    if (!EMAIL_REGEX.test(normalizedEmail)) {
      setErrorMessage('Định dạng email không hợp lệ');
      return;
    }
    setLoading(true);
    try {
      await authApi.sendPasswordResetOtp(normalizedEmail);
      setOtpDigits(EMPTY_OTP);
      setExpiresIn(OTP_TTL_SECONDS);
      setResendIn(RESEND_COOLDOWN_SECONDS);
      setStep('otp');
      setTimeout(() => otpRefs.current[0]?.focus(), 0);
    } catch (err) {
      setErrorMessage(err.message || 'Không thể gửi mã OTP. Vui lòng thử lại sau.');
    } finally {
      setLoading(false);
    }
  };

  // Ghi các chữ số vào ô từ vị trí `start` (gõ 1 số, hoặc dán / tự điền cả mã)
  const fillOtpFrom = (start, rawValue) => {
    const digits = (rawValue || '').replace(/\D/g, '').slice(0, OTP_LENGTH - start).split('');
    if (digits.length === 0) return;
    setOtpDigits((prev) => {
      const next = [...prev];
      digits.forEach((d, i) => {
        next[start + i] = d;
      });
      return next;
    });
    if (errorMessage) setErrorMessage('');
    const focusIndex = Math.min(start + digits.length, OTP_LENGTH - 1);
    otpRefs.current[focusIndex]?.focus();
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      if (otpDigits[index]) {
        setOtpDigits((prev) => prev.map((d, i) => (i === index ? '' : d)));
      } else if (index > 0) {
        setOtpDigits((prev) => prev.map((d, i) => (i === index - 1 ? '' : d)));
        otpRefs.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      otpRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      e.preventDefault();
      otpRefs.current[index + 1]?.focus();
    }
  };

  const verifyOtp = async () => {
    setErrorMessage('');
    if (!/^[0-9]{6}$/.test(otpCode)) {
      setErrorMessage('Mã OTP phải gồm đúng 6 chữ số');
      return;
    }
    if (expiresIn <= 0) {
      setErrorMessage('Mã OTP đã hết thời gian hiệu lực (3 phút). Vui lòng nhấn "Gửi lại mã".');
      return;
    }
    setLoading(true);
    pendingOtpErrorRef.current = '';
    setOtpVerifyFlow({
      digits: [...otpDigits],
      status: 'verifying',
      errorMessage: '',
    });
    try {
      await authApi.verifyPasswordResetOtp(normalizedEmail, otpCode);
      setOtpVerifyFlow((prev) => (prev ? { ...prev, status: 'success' } : null));
    } catch (err) {
      const msg = err.message || 'Mã OTP không chính xác.';
      pendingOtpErrorRef.current = msg;
      setOtpVerifyFlow((prev) => (prev ? { ...prev, status: 'error', errorMessage: msg } : null));
    } finally {
      setLoading(false);
    }
  };

  const handleOtpBlackHoleFinish = useCallback((result) => {
    setOtpVerifyFlow(null);
    if (result === 'success') {
      setStep('password');
    } else {
      if (pendingOtpErrorRef.current) {
        setErrorMessage(pendingOtpErrorRef.current);
        pendingOtpErrorRef.current = '';
      }
      setTimeout(() => otpRefs.current[0]?.focus(), 50);
    }
  }, []);

  const resetPassword = async () => {
    setErrorMessage('');
    if (!PASSWORD_RULES.every((r) => r.test(newPassword))) {
      setErrorMessage('Mật khẩu chưa đáp ứng đủ các yêu cầu bên dưới.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage('Mật khẩu xác nhận không khớp.');
      return;
    }
    setLoading(true);
    try {
      await authApi.resetPassword({ email: normalizedEmail, otpCode, newPassword });
      setStep('done');
    } catch (err) {
      setErrorMessage(err.message || 'Không thể đặt lại mật khẩu. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (loading) return;
    if (step === 'email') sendOtp();
    else if (step === 'otp') verifyOtp();
    else if (step === 'password') resetPassword();
    else onBackToLogin?.(normalizedEmail);
  };

  const inputClass =
    'w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-white text-sm text-text-high-contrast placeholder:text-text-disabled focus:outline-none focus:ring-2 focus:ring-crimson-primary/20 focus:border-crimson-primary transition-all';

  const primaryLabel = {
    email: 'Gửi mã OTP',
    otp: 'Xác nhận mã',
    password: 'Đặt lại mật khẩu',
    done: 'Đăng nhập ngay',
  }[step];

  const stepIndex = { email: 0, otp: 1, password: 2, done: 3 }[step];

  return (
    <div /* [MOBILE] max-lg:h-dvh: chiều cao theo màn hình thật, không bị thanh địa chỉ che */ className="h-screen max-lg:h-dvh w-full overflow-hidden bg-white lg:bg-[linear-gradient(to_right,#ffffff_50%,#B91C1C_50%)] flex flex-col lg:flex-row selection:bg-surface-crimson-soft selection:text-crimson-dark">
      <div className="w-full lg:w-1/2 h-full overflow-y-auto overscroll-contain flex flex-col items-center justify-center py-8 px-6 sm:px-10 lg:px-12 bg-white">
        <div className="max-w-[420px] w-full my-auto">
          <div className="text-center mb-7">
            <div className="flex justify-center mb-3">
              <div className="w-12 h-12 rounded-2xl bg-crimson-primary text-white flex items-center justify-center shadow-[0_6px_18px_rgba(227,30,36,0.25)]">
                <span className="material-symbols-outlined text-[26px]">{step === 'done' ? 'task_alt' : 'lock_reset'}</span>
              </div>
            </div>
            <h2 className="text-crimson-primary font-black text-xl sm:text-2xl tracking-tight uppercase font-sans">
              Lexicon Vocab LMS
            </h2>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-text-high-contrast tracking-tight font-sans mt-3.5">
              {STEP_TITLES[step].title}
            </h1>
            {STEP_TITLES[step].subtitle && <p className="mt-2 text-sm text-text-muted">{STEP_TITLES[step].subtitle}</p>}

            {/* Thanh tiến trình 3 bước */}
            <div className="mt-5 flex items-center justify-center gap-2">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className={`h-1.5 rounded-full transition-all ${
                    i < stepIndex ? 'w-8 bg-crimson-primary' : i === stepIndex ? 'w-8 bg-crimson-primary/60' : 'w-8 bg-slate-200'
                  }`}
                />
              ))}
            </div>
          </div>

          <ErrorPopup title="Đặt lại mật khẩu thất bại" message={errorMessage} onClose={clearErrorMessage} />

          <form onSubmit={handleSubmit} className="space-y-4">
            {step === 'email' && (
              <div>
                <label className="block text-xs font-bold text-text-body mb-1.5">
                  Email <span className="text-crimson-primary">*</span>
                </label>
                <input
                  type="email"
                  value={email}
                  maxLength={254} // [INPUT] trùng giới hạn server
                  autoFocus
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="username@example.com"
                  className={inputClass}
                  required
                />
              </div>
            )}

            {step === 'otp' && (
              <div>
                <p className="text-sm text-slate-600 text-center leading-relaxed">
                  Nếu <span className="font-semibold text-slate-900">{normalizedEmail}</span> đã đăng ký tài khoản,
                  mã gồm 6 chữ số đã được gửi tới hộp thư. Hãy kiểm tra cả mục Thư rác.
                </p>

                <div
                  className="mt-6 flex items-center justify-center gap-2 sm:gap-3"
                  onPaste={(e) => {
                    e.preventDefault();
                    fillOtpFrom(0, e.clipboardData.getData('text'));
                  }}
                >
                  {otpDigits.map((digit, index) => (
                    <input
                      key={index}
                      ref={(el) => {
                        otpRefs.current[index] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      autoComplete={index === 0 ? 'one-time-code' : 'off'}
                      aria-label={`Chữ số thứ ${index + 1} của mã OTP`}
                      value={digit}
                      onChange={(e) => fillOtpFrom(index, e.target.value.replace(digit, '') || e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(index, e)}
                      onFocus={(e) => e.target.select()}
                      className={`w-11 h-14 sm:w-12 rounded-xl border-2 bg-white text-center text-2xl font-bold text-slate-900 outline-none transition-colors caret-crimson-primary focus:border-crimson-primary ${
                        digit ? 'border-slate-900' : 'border-slate-200'
                      }`}
                    />
                  ))}
                </div>

                <div className="mt-5 flex items-center justify-between text-xs">
                  <span className={`font-medium ${expiresIn > 0 ? 'text-slate-500' : 'text-crimson-primary'}`}>
                    {expiresIn > 0 ? (
                      <>
                        Mã hết hạn sau <span className="font-bold text-slate-900 tabular-nums">{formatSeconds(expiresIn)}</span>
                      </>
                    ) : (
                      'Mã đã hết hạn'
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={sendOtp}
                    disabled={loading || resendIn > 0}
                    className="font-bold text-crimson-primary hover:text-crimson-dark transition-colors disabled:text-slate-400 disabled:font-semibold disabled:cursor-not-allowed"
                  >
                    {resendIn > 0 ? `Gửi lại mã sau ${resendIn}s` : 'Gửi lại mã'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setStep('email');
                    setErrorMessage('');
                  }}
                  className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]">arrow_back</span>
                  Đổi email khác
                </button>
              </div>
            )}

            {step === 'password' && (
              <>
                <div>
                  <label className="block text-xs font-bold text-text-body mb-1.5">
                    Mật khẩu mới <span className="text-crimson-primary">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={newPassword}
                      maxLength={72} // [INPUT] trùng giới hạn server
                      autoFocus
                      autoComplete="new-password"
                      onChange={(e) => {
                        setNewPassword(e.target.value);
                        if (errorMessage) setErrorMessage('');
                      }}
                      placeholder="••••••••"
                      className={`${inputClass} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-high-contrast"
                      tabIndex={-1}
                      title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        {showPassword ? 'visibility' : 'visibility_off'}
                      </span>
                    </button>
                  </div>
                  <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
                    {PASSWORD_RULES.map((rule) => {
                      const ok = rule.test(newPassword);
                      return (
                        <li
                          key={rule.id}
                          className={`flex items-center gap-1.5 text-[11px] ${ok ? 'text-emerald-700' : 'text-text-muted'}`}
                        >
                          <span className="material-symbols-outlined text-[14px]">
                            {ok ? 'check_circle' : 'radio_button_unchecked'}
                          </span>
                          {rule.label}
                        </li>
                      );
                    })}
                  </ul>
                </div>
                <div>
                  <label className="block text-xs font-bold text-text-body mb-1.5">
                    Nhập lại mật khẩu mới <span className="text-crimson-primary">*</span>
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    maxLength={72} // [INPUT] trùng giới hạn server
                    autoComplete="new-password"
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (errorMessage) setErrorMessage('');
                    }}
                    placeholder="••••••••"
                    className={inputClass}
                  />
                  {confirmPassword && confirmPassword !== newPassword && (
                    <p className="mt-1.5 text-[11px] text-crimson-primary">Mật khẩu xác nhận chưa khớp.</p>
                  )}
                </div>
              </>
            )}

            {step === 'done' && (
              <div className="text-sm text-slate-600 text-center leading-relaxed">
                Mật khẩu của <strong>{normalizedEmail}</strong> đã được cập nhật. Các phiên đăng nhập cũ trên thiết bị khác
                đã được đăng xuất.
              </div>
            )}

            <div className="pt-2">
              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 rounded-xl bg-crimson-primary hover:bg-crimson-dark text-white font-bold text-sm shadow-[0_4px_14px_rgba(227,30,36,0.3)] active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {loading && <span className="material-symbols-outlined animate-spin text-[18px]">progress_activity</span>}
                <span>{primaryLabel}</span>
              </button>
            </div>
          </form>

          {step !== 'done' && (
            <div className="mt-8 text-center text-xs text-text-muted">
              Đã nhớ mật khẩu?{' '}
              <button
                type="button"
                onClick={() => onBackToLogin?.(normalizedEmail)}
                className="font-bold text-crimson-primary hover:text-crimson-dark transition-colors ml-1"
              >
                Quay lại đăng nhập
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="hidden lg:flex lg:w-1/2 h-full overflow-hidden shrink-0">
        <AuthBanner
          className="w-full h-full"
          title="LexiconVocab LMS"
          onNavigateHome={onNavigateHome}
          description={
            <>
              Đặt lại mật khẩu an toàn bằng mã OTP gửi qua email,
              <br />
              để tiếp tục hành trình học từ vựng tư duy của bạn.
            </>
          }
        />
      </div>

      {/* Hiệu ứng 2D Vector Hố đen vũ trụ hút 6 số OTP */}
      {otpVerifyFlow && (
        <OtpBlackHoleVerifier
          digits={otpVerifyFlow.digits}
          status={otpVerifyFlow.status}
          errorMessage={otpVerifyFlow.errorMessage}
          successSubtitle="Đang mở giao diện tạo mật khẩu mới..."
          onFinish={handleOtpBlackHoleFinish}
        />
      )}
    </div>
  );
}
