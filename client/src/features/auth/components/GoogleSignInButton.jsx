import { useEffect, useRef, useState } from 'react';
import { authApi } from '../../../api/authApi';

// Tải script Google Identity Services một lần cho cả ứng dụng
let gsiScriptPromise = null;
const loadGoogleIdentityScript = () => {
  if (typeof window !== 'undefined' && window.google?.accounts?.id) return Promise.resolve();
  if (!gsiScriptPromise) {
    gsiScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => {
        gsiScriptPromise = null;
        reject(new Error('Không tải được dịch vụ đăng nhập Google'));
      };
      document.head.appendChild(script);
    });
  }
  return gsiScriptPromise;
};

const GoogleLogo = () => (
  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
  </svg>
);

/**
 * Nút "Đăng nhập bằng Google" (Google Identity Services).
 * Client ID lấy từ server (GOOGLE_CLIENT_ID trong server/.env); chưa cấu hình thì hiện nút thay thế
 * và báo lỗi rõ ràng khi bấm.
 *
 * Props:
 * - onCredential(idToken): nhận Google ID token sau khi người dùng chọn tài khoản
 * - onError(message): báo lỗi lên trang
 * - text: 'signin_with' | 'signup_with' | 'continue_with'
 * - label: chữ trên nút thay thế
 */
export default function GoogleSignInButton({ onCredential, onError, text = 'signin_with', label = 'Đăng nhập bằng Google' }) {
  const containerRef = useRef(null);
  const onCredentialRef = useRef(onCredential);
  const [status, setStatus] = useState('loading'); // loading | ready | disabled | error

  useEffect(() => {
    onCredentialRef.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const config = await authApi.getGoogleConfig();
        if (cancelled) return;
        if (!config?.enabled || !config.clientId) {
          setStatus('disabled');
          return;
        }
        await loadGoogleIdentityScript();
        if (cancelled || !containerRef.current) return;
        window.google.accounts.id.initialize({
          client_id: config.clientId,
          callback: (response) => onCredentialRef.current?.(response.credential),
          ux_mode: 'popup',
        });
        const width = Math.min(400, Math.max(240, containerRef.current.parentElement?.offsetWidth || 360));
        window.google.accounts.id.renderButton(containerRef.current, {
          theme: 'outline',
          size: 'large',
          text,
          shape: 'rectangular',
          logo_alignment: 'center',
          width,
          locale: 'vi',
        });
        setStatus('ready');
      } catch {
        if (!cancelled) setStatus('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [text]);

  const handleFallbackClick = () => {
    if (status === 'disabled') {
      // Chưa cấu hình GOOGLE_CLIENT_ID: tính năng chưa mở cho người dùng
      onError?.('Tính năng đăng nhập bằng Google đang được cập nhật. Vui lòng sử dụng email và mật khẩu.');
    } else if (status === 'error') {
      onError?.('Không tải được dịch vụ đăng nhập Google. Vui lòng kiểm tra kết nối mạng và thử lại.');
    }
  };

  return (
    <div className="w-full">
      <div ref={containerRef} className={status === 'ready' ? 'flex justify-center min-h-[44px]' : 'hidden'} />
      {status !== 'ready' && (
        <button
          type="button"
          onClick={handleFallbackClick}
          disabled={status === 'loading'}
          className="w-full h-11 rounded-xl border border-slate-200 hover:border-slate-300 bg-white hover:bg-slate-50 text-text-body font-semibold text-xs transition-all flex items-center justify-center gap-3 shadow-xs disabled:opacity-60"
        >
          <GoogleLogo />
          <span>{label}</span>
        </button>
      )}
    </div>
  );
}
