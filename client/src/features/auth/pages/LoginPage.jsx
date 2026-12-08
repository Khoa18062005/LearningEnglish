import { useState, useCallback } from 'react';
import ErrorPopup from '../../../components/ErrorPopup';
import { authApi } from '../../../api/authApi';
import { saveAuthSession } from '../../../api/axiosClient';
import AuthBanner from '../components/AuthBanner';
import AuthFormCosmicBackdrop2D from '../components/AuthFormCosmicBackdrop2D';
import GoogleSignInButton from '../components/GoogleSignInButton';
import brandLogo from '../../../assets/Avatar.png';

export default function LoginPage({
  onNavigateRegister,
  onLoginSuccess,
  onNavigateHome,
  onNavigateForgotPassword,
  initialEmail = '',
}) {
  // Điền sẵn email: email vừa đặt lại mật khẩu, hoặc email đã chọn "Ghi nhớ đăng nhập"
  const [email, setEmail] = useState(() => {
    if (initialEmail) return initialEmail;
    try {
      return localStorage.getItem('remembered_email') || '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const clearErrorMessage = useCallback(() => setErrorMessage(''), []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) {
      setErrorMessage('Email là bắt buộc');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      setErrorMessage('Định dạng email không hợp lệ');
      return;
    }

    if (!password) {
      setErrorMessage('Mật khẩu là bắt buộc');
      return;
    }

    setLoading(true);

    try {
      const res = await authApi.login({
        email: trimmedEmail,
        password,
      });

      if (res && res.accessToken) {
        saveAuthSession(res);
        localStorage.setItem('current_user', JSON.stringify(res.user));
        if (rememberMe) {
          localStorage.setItem('remembered_email', trimmedEmail);
        } else {
          localStorage.removeItem('remembered_email');
        }

        onLoginSuccess(res.user, 'Đăng nhập thành công! Chào mừng bạn quay lại.');
      }
    } catch (err) {
      console.error('Lỗi đăng nhập:', err);
      setErrorMessage(err.message || 'Email hoặc mật khẩu không chính xác.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleCredential = async (idToken) => {
    setErrorMessage('');
    setLoading(true);
    try {
      const res = await authApi.loginWithGoogle(idToken);
      if (res && res.accessToken) {
        saveAuthSession(res);
        onLoginSuccess(res.user, 'Đăng nhập bằng Google thành công! Chào mừng bạn quay lại.');
      }
    } catch (err) {
      setErrorMessage(err.message || 'Đăng nhập Google thất bại. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div /* [MOBILE] max-lg:h-dvh: chiều cao theo màn hình thật, không bị thanh địa chỉ che */ className="h-screen max-lg:h-dvh w-full overflow-hidden bg-white lg:bg-[linear-gradient(to_right,#ffffff_50%,#B91C1C_50%)] flex flex-col lg:flex-row selection:bg-surface-crimson-soft selection:text-crimson-dark">
      {/* Left Form Column */}
      <div className="relative w-full lg:w-1/2 h-full overflow-hidden bg-white">
        <AuthFormCosmicBackdrop2D />
        <div className="relative z-10 w-full h-full overflow-y-auto overscroll-contain flex flex-col items-center justify-center py-8 px-6 sm:px-10 lg:px-12">
          <div className="max-w-[420px] w-full my-auto">
            {/* Centered Brand & Header Section */}
            <div className="text-center mb-7">
              {/* Logo LexiconVocab */}
              <div className="flex justify-center mb-3.5">
                <img
                  src={brandLogo}
                  alt="LexiconVocab"
                  className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl object-cover shadow-[0_8px_22px_rgba(227,30,36,0.25)] transition-transform hover:scale-105"
                />
              </div>

              {/* Chữ Lexicon Vocab LMS màu đỏ */}
              <h2 className="text-crimson-primary font-black text-xl sm:text-2xl tracking-tight uppercase font-sans">
                Lexicon Vocab LMS
              </h2>

              {/* Tiêu đề Đăng nhập căn center */}
              <h1 className="text-2xl sm:text-3xl font-extrabold text-text-high-contrast tracking-tight font-sans mt-3.5">
                Đăng nhập
              </h1>

              {/* Dòng chữ chào mừng căn center */}
              <p className="mt-2 text-sm text-text-muted">
                Chào mừng quay trở lại! Hãy nhập thông tin đăng nhập của bạn
              </p>
            </div>

            {/* Error Message Box */}
            <ErrorPopup title="Đăng nhập thất bại" message={errorMessage} onClose={clearErrorMessage} />

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Email Input */}
              <div>
                <label className="block text-xs font-bold text-text-body mb-1.5">
                  Email <span className="text-crimson-primary">*</span>
                </label>
                <div className="relative">
                  <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted text-[18px] pointer-events-none">
                    mail
                  </span>
                  <input
                    type="email"
                    value={email}
                    maxLength={254} // [INPUT] trùng giới hạn server
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errorMessage) setErrorMessage('');
                    }}
                    placeholder="username@example.com"
                    className={`w-full h-11 pl-10 pr-3.5 rounded-xl border text-sm text-text-high-contrast placeholder:text-text-disabled focus:outline-none focus:ring-2 focus:ring-crimson-primary/20 transition-all ${
                      errorMessage && (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
                        ? 'border-crimson-primary bg-surface-crimson-subtle/30'
                        : 'border-slate-200 bg-white focus:border-crimson-primary'
                    }`}
                    required
                  />
                  {errorMessage && (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) && (
                    <span className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 text-crimson-primary text-[18px]">
                      info
                    </span>
                  )}
                </div>
              </div>

              {/* Password Input */}
              <div>
                <label className="block text-xs font-bold text-text-body mb-1.5">
                  Mật khẩu <span className="text-crimson-primary">*</span>
                </label>
                <div className="relative">
                  <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted text-[18px]">
                    lock
                  </span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    maxLength={72} // [INPUT] trùng giới hạn server
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errorMessage) setErrorMessage('');
                    }}
                    placeholder="••••••"
                    className="w-full h-11 pl-10 pr-10 rounded-xl border border-slate-200 bg-white text-sm text-text-high-contrast placeholder:text-text-disabled focus:outline-none focus:ring-2 focus:ring-crimson-primary/20 focus:border-crimson-primary transition-all"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-high-contrast"
                    tabIndex={-1}
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      {showPassword ? 'visibility' : 'visibility_off'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Remember Me & Forgot Password Row */}
              <div className="flex items-center justify-between text-xs pt-1">
                <label className="flex items-center gap-2 cursor-pointer text-text-body font-medium select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-crimson-primary focus:ring-crimson-primary/20 accent-crimson-primary cursor-pointer"
                  />
                  <span>Ghi nhớ đăng nhập</span>
                </label>

                <button
                  type="button"
                  onClick={() => onNavigateForgotPassword?.(email.trim().toLowerCase())}
                  className="font-bold text-crimson-primary hover:text-crimson-dark transition-colors"
                >
                  Quên mật khẩu?
                </button>
              </div>

              {/* Submit Button */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 rounded-xl bg-crimson-primary hover:bg-crimson-dark text-white font-bold text-sm shadow-[0_4px_14px_rgba(227,30,36,0.3)] hover:shadow-[0_6px_20px_rgba(227,30,36,0.4)] active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {loading && (
                    <span className="material-symbols-outlined animate-spin text-[18px]">
                      progress_activity
                    </span>
                  )}
                  <span>Đăng nhập</span>
                </button>
              </div>

              {/* Divider */}
              <div className="relative flex py-2 items-center">
                <div className="flex-grow border-t border-slate-200"></div>
                <span className="flex-shrink mx-4 text-[11px] font-bold text-text-muted uppercase tracking-wider">
                  HOẶC
                </span>
                <div className="flex-grow border-t border-slate-200"></div>
              </div>

              {/* Đăng nhập bằng Google (Google Identity Services) */}
              <GoogleSignInButton onCredential={handleGoogleCredential} onError={setErrorMessage} />
            </form>

            {/* Bottom Register Switch Link */}
            <div className="mt-8 text-center text-xs text-text-muted">
              Chưa có tài khoản?{' '}
              <button
                type="button"
                onClick={onNavigateRegister}
                className="font-bold text-crimson-primary hover:text-crimson-dark transition-colors ml-1"
              >
                Đăng ký ngay
              </button>
            </div>
          </div>
        </div>
      </div>

        {/* Right Hero Card Column: Cố định 100% chiều cao và chiều ngang nửa phải, không khoảng trắng dư thừa */}
        <div className="hidden lg:flex lg:w-1/2 h-full overflow-hidden shrink-0">
          <AuthBanner
            className="w-full h-full"
            title="LexiconVocab LMS"
            onNavigateHome={onNavigateHome}
            description={
              <>
                Tham gia chương trình học từ vựng tư duy để học hỏi từ các chuyên gia,
                <br />
                rèn luyện kỹ năng thực tế và chuẩn bị vững vàng cho tương lai.
              </>
            }
          />
        </div>
      </div>
  );
}
