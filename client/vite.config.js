import { defineConfig } from 'vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import babel from '@rolldown/plugin-babel';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] })
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
        secure: false,
        // [MOBILE] Khi mở từ điện thoại (http://<IP-máy-tính>:5173), trình duyệt gửi kèm Origin là địa chỉ IP đó.
        // Spring chỉ cho phép origin localhost:5173 nên trả 403 "Invalid CORS request".
        // Request đi qua proxy này là cùng nguồn với trang, nên bỏ header Origin trước khi chuyển tới server (chỉ ảnh hưởng môi trường dev).
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq) => {
            proxyReq.removeHeader('origin');
          });
        },
      },
    },
  },
});
