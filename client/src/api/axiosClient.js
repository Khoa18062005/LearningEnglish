// HTTP client gọi Spring Boot (dùng fetch), chuẩn ApiResponse<T> và JWT Bearer Token.
// Access token hết hạn (401) → tự làm mới bằng refresh token rồi gửi lại request một lần;
// đồng bộ đa tab (BroadcastChannel + kiểm tra storage) để tránh 2 tab tự làm văng phiên nhau;
// làm mới thất bại thật sự → xóa phiên và phát sự kiện 'auth:expired' để App chuyển về trang đăng nhập.

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';
const AUTH_CHANNEL_NAME = 'lexiconvocab_auth_sync';
const REFRESH_LOCK_KEY = 'auth_refresh_lock_until';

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

const broadcastAuthEvent = (payload) => {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
    channel.postMessage(payload);
    channel.close();
  } catch {
    /* bỏ qua nếu trình duyệt chặn BroadcastChannel */
  }
};

/** Lưu phiên đăng nhập từ AuthResponse của server */
export const saveAuthSession = (authResponse) => {
  if (!authResponse) return;
  if (authResponse.accessToken) safeStorage.set('access_token', authResponse.accessToken);
  if (authResponse.refreshToken) safeStorage.set('refresh_token', authResponse.refreshToken);
  if (authResponse.user) safeStorage.set('current_user', JSON.stringify(authResponse.user));
  broadcastAuthEvent({ type: 'SESSION_REFRESHED', accessToken: authResponse.accessToken || null });
};

export const clearAuthSession = () => {
  safeStorage.remove('access_token');
  safeStorage.remove('refresh_token');
  safeStorage.remove('current_user');
  safeStorage.remove(REFRESH_LOCK_KEY);
};

export const getRefreshToken = () => safeStorage.get('refresh_token');

// Chờ tối đa ~1.5s nếu một tab khác đang chạy refresh để dùng luôn token mới mà không gửi trùng refresh token cũ
const waitForOtherTabRefresh = (previousAccessToken, previousRefreshToken, timeoutMs = 1500) =>
  new Promise((resolve) => {
    const checkNow = () => {
      const latestAccess = safeStorage.get('access_token');
      const latestRefresh = safeStorage.get('refresh_token');
      if (latestAccess && (latestAccess !== previousAccessToken || latestRefresh !== previousRefreshToken)) {
        return latestAccess;
      }
      return null;
    };

    const immediate = checkNow();
    if (immediate) {
      resolve(immediate);
      return;
    }

    let settled = false;
    let channel = null;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', onStorage);
      }
      if (channel) {
        try {
          channel.close();
        } catch {
          /* bỏ qua */
        }
      }
      resolve(val);
    };

    const onStorage = () => {
      const updated = checkNow();
      if (updated) finish(updated);
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('storage', onStorage);
    }

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
        channel.onmessage = (e) => {
          if (e?.data?.type === 'SESSION_REFRESHED') {
            finish(e.data.accessToken || checkNow());
          }
        };
      } catch {
        channel = null;
      }
    }

    const timer = setTimeout(() => finish(checkNow()), timeoutMs);
  });

// Chỉ một lần làm mới tại một thời điểm trong tab hiện tại, kết hợp đồng bộ với các tab khác
let refreshPromise = null;

const refreshSession = (failedAccessToken) => {
  if (!refreshPromise) {
    const initialRefreshToken = getRefreshToken();
    refreshPromise = (async () => {
      if (!initialRefreshToken) throw new Error('Không có refresh token');

      // Nếu một tab khác đang giữ khóa refresh, chờ ngắn để nhận token mới
      const lockUntil = Number(safeStorage.get(REFRESH_LOCK_KEY) || 0);
      if (lockUntil > Date.now()) {
        const syncedToken = await waitForOtherTabRefresh(failedAccessToken, initialRefreshToken);
        if (syncedToken) return syncedToken;
      }

      // Kiểm tra lại trước khi gửi request phòng tab khác vừa xoay vòng xong
      const latestAccessBefore = safeStorage.get('access_token');
      const latestRefreshBefore = getRefreshToken();
      if (
        latestAccessBefore &&
        (latestAccessBefore !== failedAccessToken || latestRefreshBefore !== initialRefreshToken)
      ) {
        return latestAccessBefore;
      }

      safeStorage.set(REFRESH_LOCK_KEY, String(Date.now() + 5000));
      try {
        const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: latestRefreshBefore || initialRefreshToken }),
        });

        if (!response.ok) {
          // Trước khi kết luận hết phiên, kiểm tra xem tab khác có vừa xoay vòng thành công hay không
          const syncedToken = await waitForOtherTabRefresh(failedAccessToken, initialRefreshToken, 400);
          if (syncedToken) return syncedToken;
          throw new Error('Làm mới phiên thất bại');
        }

        const json = await response.json();
        saveAuthSession(json.data);
        return json.data?.accessToken;
      } finally {
        safeStorage.remove(REFRESH_LOCK_KEY);
      }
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
    // Một request hoặc tab khác vừa làm mới token trong lúc chờ: gửi lại luôn với token mới
    if (safeStorage.get('access_token') !== token) {
      return request(endpoint, options, true);
    }
    try {
      await refreshSession(token);
      return request(endpoint, options, true);
    } catch {
      // Kiểm tra lần cuối trước khi đăng xuất để tránh văng phiên oan khi tab khác vừa làm mới xong
      const latestAccess = safeStorage.get('access_token');
      if (latestAccess && latestAccess !== token) {
        return request(endpoint, options, true);
      }
      expireSession();
    }
  } else if (response.status === 401 && token && !isPublicAuthPath(endpoint)) {
    expireSession();
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    const err = new Error(errorData.message || `Lỗi HTTP: ${response.status}`);
    err.status = response.status;
    err.response = { status: response.status, data: errorData };
    throw err;
  }

  return response.json();
};

export default {
  get: (endpoint, options) => request(endpoint, { ...options, method: 'GET' }),
  post: (endpoint, body, options) => request(endpoint, { ...options, method: 'POST', body: JSON.stringify(body) }),
  put: (endpoint, body, options) => request(endpoint, { ...options, method: 'PUT', body: JSON.stringify(body) }),
  delete: (endpoint, options) => request(endpoint, { ...options, method: 'DELETE' }),
};
