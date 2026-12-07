import api, { clearAuthSession, getRefreshToken } from './axiosClient';

export const authApi = {
  sendRegistrationOtp: async (email) => {
    const res = await api.post('/auth/send-registration-otp', { email });
    return res.data;
  },

  verifyRegistrationOtp: async (email, otpCode) => {
    const res = await api.post('/auth/verify-registration-otp', { email, otpCode });
    return res.data;
  },

  register: async (payload) => {
    const res = await api.post('/auth/register', payload);
    return res.data;
  },

  login: async (credentials) => {
    const res = await api.post('/auth/login', credentials);
    return res.data;
  },

  // Quên mật khẩu: gửi OTP → xác thực OTP → đặt mật khẩu mới
  sendPasswordResetOtp: async (email) => {
    const res = await api.post('/auth/forgot-password/send-otp', { email });
    return res.data;
  },

  verifyPasswordResetOtp: async (email, otpCode) => {
    const res = await api.post('/auth/forgot-password/verify-otp', { email, otpCode });
    return res.data;
  },

  resetPassword: async ({ email, otpCode, newPassword }) => {
    const res = await api.post('/auth/forgot-password/reset', { email, otpCode, newPassword });
    return res.data;
  },

  // Đăng nhập Google: server cho biết đã cấu hình Client ID chưa
  getGoogleConfig: async () => {
    const res = await api.get('/auth/google/config');
    return res.data || { enabled: false, clientId: '' };
  },

  loginWithGoogle: async (idToken) => {
    const res = await api.post('/auth/google', { idToken });
    return res.data;
  },

  getMe: async () => {
    const res = await api.get('/auth/me');
    return res.data;
  },

  updateProfile: async (payload) => {
    const res = await api.put('/auth/profile', payload);
    return res.data;
  },

  uploadAvatar: async (file) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await api.post('/auth/avatar', formData);
    return res.data;
  },

  deleteAvatar: async () => {
    const res = await api.delete('/auth/avatar');
    return res.data;
  },

  logout: () => {
    // Thu hồi refresh token trên server (không chờ kết quả)
    // [INPUT] Server đọc refresh token từ cookie HttpOnly và xóa cookie; phiên cũ thì gửi kèm token còn lưu
    const refreshToken = getRefreshToken();
    api.post('/auth/logout', refreshToken ? { refreshToken } : {}).catch(() => {});
    clearAuthSession();
    try {
      sessionStorage.removeItem('last_vocab_view');
      sessionStorage.removeItem('last_vocab_list_id');
      sessionStorage.removeItem('last_vocab_category');
      sessionStorage.clear();
    } catch (e) {
      console.warn('Lỗi khi dọn dẹp storage khi logout:', e);
    }
  },
};
