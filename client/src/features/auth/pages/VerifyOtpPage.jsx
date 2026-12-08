import { useState, useEffect, useRef, useCallback } from 'react';
import ErrorPopup from '../../../components/ErrorPopup';
import { authApi } from '../../../api/authApi';
import { saveAuthSession } from '../../../api/axiosClient';
import AuthBanner from '../components/AuthBanner';
import OtpBlackHoleVerifier from '../components/OtpBlackHoleVerifier';
import brandLogo from '../../../assets/Avatar.png';

export default function VerifyOtpPage({
  registrationData,
  onRegisterSuccess,
  onNavigateHome,
}) {
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [timeLeft, setTimeLeft] = useState(180); // 3 phút = 180 giây
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendNotice, setResendNotice] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const clearErrorMessage = useCallback(() => setErrorMessage(''), []);
  const [otpVerifyFlow, setOtpVerifyFlow] = useState(null); // null | { digits, status, errorMessage }
  const pendingAuthResRef = useRef(null);
  const pendingErrMsgRef = useRef('');

  const inputRefs = useRef([]);
  const email = registrationData?.email || '';
  const fullName = registrationData?.fullName || '';

  // Khóa nút điều hướng trình duyệt (nút Back/Forward) không cho quay lại trang đăng ký cũ
  useEffect(() => {
    window.history.pushState(null, '', window.location.href);

    const handlePopState = (e) => {
      e.preventDefault();
      window.history.pushState(null, '', window.location.href);
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  // Đếm ngược 3 phút
  useEffect(() => {
    if (timeLeft <= 0) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [timeLeft]);

  // Focus ô đầu tiên khi mở trang
  useEffect(() => {
    if (inputRefs.current[0]) {
      inputRefs.current[0].focus();
    }
  }, []);

  // Định dạng thời gian mm:ss
  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  // Xử lý thay đổi từng ô ký tự
  const handleChange = (index, value) => {
    // Chỉ cho phép nhập số
    const cleanValue = value.replace(/\D/g, '');
    if (!cleanValue && value !== '') return;

    const newOtp = [...otp];

    if (cleanValue.length > 1) {
      // Trường hợp người dùng paste hoặc gõ nhanh chuỗi
      const pastedChars = cleanValue.slice(0, 6).split('');
      for (let i = 0; i < 6; i++) {
        newOtp[i] = pastedChars[i] || '';
      }
      setOtp(newOtp);
      const nextIndex = Math.min(pastedChars.length, 5);
      if (inputRefs.current[nextIndex]) {
        inputRefs.current[nextIndex].focus();
      }
      return;
    }

    newOtp[index] = cleanValue;
    setOtp(newOtp);
    if (errorMessage) setErrorMessage('');

    // Tự động nhảy sang ô tiếp theo
    if (cleanValue && index < 5 && inputRefs.current[index + 1]) {
      inputRefs.current[index + 1].focus();
    }
  };

  // Xử lý phím lùi Backspace & di chuyển mũi tên
  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace') {
      if (!otp[index] && index > 0 && inputRefs.current[index - 1]) {
        inputRefs.current[index - 1].focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1].focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputRefs.current[index + 1].focus();
    }
  };

  // Hỗ trợ sự kiện Paste từ clipboard
  const handlePaste = (e) => {
    e.preventDefault();
    const pasteData = e.clipboardData.getData('text').trim();
    const digitsOnly = pasteData.replace(/\D/g, '').slice(0, 6);
    if (!digitsOnly) return;

    const newOtp = [...otp];
    for (let i = 0; i < 6; i++) {
      newOtp[i] = digitsOnly[i] || '';
    }
    setOtp(newOtp);
    if (errorMessage) setErrorMessage('');

    const targetFocus = Math.min(digitsOnly.length, 5);
    if (inputRefs.current[targetFocus]) {
      inputRefs.current[targetFocus].focus();
    }
  };

  // Gửi lại mã OTP mới và reset thời gian 3 phút
  const handleResendOtp = async () => {
    if (!email) {
      setErrorMessage('Không tìm thấy thông tin email. Vui lòng thử lại.');
      return;
    }

    setResending(true);
    setErrorMessage('');
    setResendNotice(false);

    try {
      await authApi.sendRegistrationOtp(email);

      // Reset OTP inputs & reset timer về đúng 180 giây (3 phút)
      setOtp(['', '', '', '', '', '']);
      setTimeLeft(180);
      setResendNotice(true);
      setTimeout(() => setResendNotice(false), 4000);

      if (inputRefs.current[0]) {
        inputRefs.current[0].focus();
      }
    } catch (err) {
      console.error('Lỗi khi gửi lại OTP:', err);
      setErrorMessage(err.message || 'Không thể gửi lại mã OTP. Vui lòng thử lại sau.');
    } finally {
      setResending(false);
    }
  };

  // Xác nhận OTP và hoàn tất đăng ký
  const handleVerify = async (e) => {
    if (e) e.preventDefault();
    setErrorMessage('');

    const otpCode = otp.join('');
    if (otpCode.length !== 6) {
      setErrorMessage('Vui lòng nhập đầy đủ 6 chữ số mã xác thực.');
      return;
    }

    if (timeLeft <= 0) {
      setErrorMessage('Mã OTP đã hết thời gian hiệu lực (3 phút). Vui lòng nhấn "Gửi lại mã" để nhận mã mới.');
      return;
    }

    if (!registrationData) {
      setErrorMessage('Thiếu thông tin đăng ký. Vui lòng quay lại trang đăng ký và thử lại.');
      return;
    }

    setLoading(true);
    pendingAuthResRef.current = null;
    pendingErrMsgRef.current = '';
    setOtpVerifyFlow({
      digits: [...otp],
      status: 'verifying',
      errorMessage: '',
    });

    try {
      const payload = {
        fullName: registrationData.fullName,
        email: registrationData.email,
        password: registrationData.password,
        dateOfBirth: registrationData.dateOfBirth,
        gender: registrationData.gender,
        provinceCode: registrationData.provinceCode,
        provinceName: registrationData.provinceName,
        wardCode: registrationData.wardCode,
        wardName: registrationData.wardName,
        addressDetail: registrationData.addressDetail,
        otpCode,
      };

      const res = await authApi.register(payload);

      if (res && res.accessToken) {
        pendingAuthResRef.current = res;
        setOtpVerifyFlow((prev) => (prev ? { ...prev, status: 'success' } : null));
      } else {
        const msg = 'Xác thực thất bại. Vui lòng kiểm tra lại mã OTP.';
        pendingErrMsgRef.current = msg;
        setOtpVerifyFlow((prev) => (prev ? { ...prev, status: 'error', errorMessage: msg } : null));
      }
    } catch (err) {
      console.error('Lỗi xác thực đăng ký:', err);
      const msg = err.message || 'Xác thực thất bại. Vui lòng kiểm tra lại mã OTP.';
      pendingErrMsgRef.current = msg;
      setOtpVerifyFlow((prev) => (prev ? { ...prev, status: 'error', errorMessage: msg } : null));
    } finally {
      setLoading(false);
    }
  };

  const handleOtpBlackHoleFinish = useCallback(
    (result) => {
      setOtpVerifyFlow(null);
      if (result === 'success' && pendingAuthResRef.current) {
        const res = pendingAuthResRef.current;
        pendingAuthResRef.current = null;
        saveAuthSession(res);
        localStorage.setItem('current_user', JSON.stringify(res.user));
        onRegisterSuccess(
          res.user,
          'Xác thực OTP và đăng ký tài khoản thành công! Chào mừng bạn đến với LexiconVocab LMS.'
        );
      } else {
        if (pendingErrMsgRef.current) {
          setErrorMessage(pendingErrMsgRef.current);
          pendingErrMsgRef.current = '';
        }
        setTimeout(() => inputRefs.current[0]?.focus(), 50);
      }
    },
    [onRegisterSuccess]
  );

  return (
    <div /* [MOBILE] max-lg:h-dvh: chiều cao theo màn hình thật, không bị thanh địa chỉ che */ className="h-screen max-lg:h-dvh w-full overflow-hidden bg-white lg:bg-[linear-gradient(to_right,#ffffff_50%,#B91C1C_50%)] flex flex-col lg:flex-row selection:bg-surface-crimson-soft selection:text-crimson-dark">
      {/* Left Form Column */}
      <div className="w-full lg:w-1/2 h-full overflow-y-auto overscroll-contain flex flex-col items-center justify-center py-8 px-6 sm:px-10 lg:px-12 bg-white">
        <div className="max-w-[460px] w-full my-auto">

            {/* Header Section */}
            <div className="text-center mb-6">
              <div className="flex justify-center mb-3.5">
                <img
                  src={brandLogo}
                  alt="LexiconVocab"
                  className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl object-cover shadow-[0_8px_22px_rgba(227,30,36,0.25)] transition-transform hover:scale-105"
                />
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-text-high-contrast tracking-tight font-sans">
                Xác thực mã OTP
              </h1>
              {fullName && (
                <p className="mt-2.5 text-sm sm:text-base font-semibold text-text-body">
                  Xin chào <span className="font-bold text-crimson-primary">{fullName}</span>,
                </p>
              )}
              <p className="mt-1 text-xs sm:text-sm text-text-muted leading-relaxed">
                Chúng tôi đã gửi mã xác thực 6 số đến địa chỉ email:
                <br />
                <span className="font-bold text-crimson-primary text-sm sm:text-base mt-1 inline-block">
                  {email || 'email_cua_ban@example.com'}
                </span>
              </p>
            </div>

            {/* Error Message Box */}
            <ErrorPopup title="Xác thực thất bại" message={errorMessage} onClose={clearErrorMessage} />

            {/* OTP Form */}
            <form onSubmit={handleVerify} className="space-y-6">
              
              {/* 6 OTP Input Boxes */}
              <div>
                <label className="block text-center text-xs font-bold text-text-body mb-3 uppercase tracking-wider">
                  Nhập mã 6 chữ số
                </label>
                <div className="flex items-center justify-center gap-2 sm:gap-3 on-paste" onPaste={handlePaste}>
                  {otp.map((digit, idx) => (
                    <input
                      key={idx}
                      ref={(el) => (inputRefs.current[idx] = el)}
                      type="text"
                      inputMode="numeric"
                      // [MOBILE] iOS/Android tự gợi ý điền mã OTP nhận từ email/SMS vào ô đầu tiên
                      autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                      maxLength={1}
                      value={digit}
                      onChange={(e) => handleChange(idx, e.target.value)}
                      onKeyDown={(e) => handleKeyDown(idx, e)}
                      className={`w-12 h-12 sm:w-16 sm:h-16 aspect-square text-center text-2xl sm:text-3xl font-black rounded-2xl border bg-white focus:outline-none transition-all shadow-sm ${
                        digit
                          ? 'border-crimson-primary ring-4 ring-crimson-primary/15 bg-rose-50/20 text-crimson-primary'
                          : 'border-slate-200 hover:border-slate-300 focus:border-crimson-primary focus:ring-4 focus:ring-crimson-primary/15 text-text-high-contrast'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* Countdown Timer Display */}
              <div className="flex items-center justify-center gap-2 text-xs font-medium">
                <span className="material-symbols-outlined text-[18px] text-crimson-primary animate-pulse">
                  timer
                </span>
                <span className="text-text-muted">Mã hiệu lực trong:</span>
                <span
                  className={`font-mono font-bold text-sm ${
                    timeLeft <= 30 ? 'text-rose-600 animate-pulse' : 'text-crimson-primary'
                  }`}
                >
                  {formatTime(timeLeft)}
                </span>
              </div>

              {/* Action Buttons */}
              <div className="space-y-3 pt-2">
                <button
                  type="submit"
                  disabled={loading || otp.join('').length !== 6 || timeLeft <= 0}
                  className="w-full h-11 rounded-xl bg-crimson-primary hover:bg-crimson-dark text-white font-bold text-sm shadow-[0_4px_14px_rgba(227,30,36,0.3)] hover:shadow-[0_6px_20px_rgba(227,30,36,0.4)] active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {loading && (
                    <span className="material-symbols-outlined animate-spin text-[18px]">
                      progress_activity
                    </span>
                  )}
                  <span>Xác nhận & Hoàn tất đăng ký</span>
                </button>

                {/* Resend OTP Button */}
                <div className="text-center pt-2">
                  <span className="text-xs text-text-muted">Chưa nhận được mã OTP?</span>{' '}
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={resending}
                    className="text-xs font-bold text-crimson-primary hover:text-crimson-dark transition-colors inline-flex items-center gap-1 disabled:opacity-60 cursor-pointer ml-1"
                  >
                    {resending && (
                      <span className="material-symbols-outlined animate-spin text-[14px]">
                        progress_activity
                      </span>
                    )}
                    <span>Gửi lại mã mới</span>
                  </button>
                  {resendNotice && (
                    <div className="text-[11px] font-semibold text-emerald-600 mt-1.5 animate-in fade-in duration-200 flex items-center justify-center gap-1">
                      <span className="material-symbols-outlined text-[14px]">check_circle</span>
                      <span>Đã gửi mã OTP mới tới email của bạn!</span>
                    </div>
                  )}
                </div>
              </div>
            </form>

            {/* Note / Tip */}
            <div className="mt-8 p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] text-text-muted leading-relaxed text-center">
              💡 Mẹo: Nếu bạn không thấy email trong Hộp thư đến, vui lòng kiểm tra thêm mục <strong>Thư rác (Spam)</strong> hoặc <strong>Quảng cáo</strong>.
            </div>
          </div>
        </div>

        {/* Right Hero Card Column: Cố định 100% chiều cao nửa phải, không khoảng trắng dư thừa */}
        <div className="hidden lg:flex lg:w-1/2 h-full overflow-hidden shrink-0">
          <AuthBanner
            showLogo={true}
            className="w-full h-full"
            title="LexiconVocab LMS"
            onNavigateHome={onNavigateHome}
            description={
              <>
                Bảo vệ tài khoản an toàn với xác thực OTP 2 lớp.
                <br />
                Chỉ còn một bước nữa để bắt đầu hành trình nâng tầm vốn từ vựng tư duy!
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
            successSubtitle="Đang chuẩn bị cất cánh vào không gian học LexiconVocab..."
            onFinish={handleOtpBlackHoleFinish}
          />
        )}
      </div>
  );
}
