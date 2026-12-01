// HTTP client gọi Spring Boot (dùng fetch), chuẩn ApiResponse<T> và JWT Bearer Token.
// Access token hết hạn (401) → tự làm mới bằng refresh token rồi gửi lại request một lần;
// làm mới thất bại → xóa phiên và phát sự kiện 'auth:expired' để App chuyển về trang đăng nhập.

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

// Các API xác thực công khai: 401 ở đây là lỗi nghiệp vụ (sai mật khẩu...), không phải hết phiên
const PUBLIC_AUTH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
  '/auth/google',
  '/auth/send-registration-otp',
  '/auth/verify-registration-otp',
  '/auth/forgot-password',
];

const isPublicAuthPath = (endpoint) => PUBLIC_AUTH_PATHS.some((p) => endpoint.startsWith(p));

const safeStorage = {
  get: (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* bộ nhớ trình duyệt không khả dụng */
    }
  },
  remove: (key) => {
    try {
      localStorage.removeItem(key);
    } catch {
      /* bộ nhớ trình duyệt không khả dụng */
    }
  },
};

/** Lưu phiên đăng nhập từ AuthResponse của server */
export const saveAuthSession = (authResponse) => {
  if (!authResponse) return;
  if (authResponse.accessToken) safeStorage.set('access_token', authResponse.accessToken);
  if (authResponse.refreshToken) safeStorage.set('refresh_token', authResponse.refreshToken);
  if (authResponse.user) safeStorage.set('current_user', JSON.stringify(authResponse.user));
};

export const clearAuthSession = () => {
  safeStorage.remove('access_token');
  safeStorage.remove('refresh_token');
  safeStorage.remove('current_user');
};

export const getRefreshToken = () => safeStorage.get('refresh_token');

// Chỉ một lần làm mới tại một thời điểm, các request cùng lúc dùng chung kết quả
let refreshPromise = null;

const refreshSession = () => {
  if (!refreshPromise) {
    const refreshToken = getRefreshToken();
    refreshPromise = (async () => {
      if (!refreshToken) throw new Error('Không có refresh token');
      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!response.ok) throw new Error('Làm mới phiên thất bại');
      const json = await response.json();
      saveAuthSession(json.data);
      return json.data?.accessToken;
    })().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
};

const expireSession = () => {
  clearAuthSession();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('auth:expired'));
  }
};

export const request = async (endpoint, options = {}, isRetry = false) => {
  const token = safeStorage.get('access_token');
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  if (response.status === 401 && token && !isPublicAuthPath(endpoint) && !isRetry) {
    // Một request khác vừa làm mới token trong lúc chờ: gửi lại luôn với token mới
    if (safeStorage.get('access_token') !== token) {
      return request(endpoint, options, true);
    }
    try {
      await refreshSession();
      return request(endpoint, options, true);
    } catch {
      expireSession();
    }
  } else if (response.status === 401 && token && !isPublicAuthPath(endpoint)) {
    expireSession();
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || `Lỗi HTTP: ${response.status}`);
  }

  return response.json();
};

export default {
  get: (endpoint, options) => request(endpoint, { ...options, method: 'GET' }),
  post: (endpoint, body, options) => request(endpoint, { ...options, method: 'POST', body: JSON.stringify(body) }),
  put: (endpoint, body, options) => request(endpoint, { ...options, method: 'PUT', body: JSON.stringify(body) }),
  delete: (endpoint, options) => request(endpoint, { ...options, method: 'DELETE' }),
};
