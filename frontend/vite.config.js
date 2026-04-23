import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // Чтобы cookies сессии работали без CORS-танцев, фронт ходит на свой же origin:
      // /api -> backend:8080/api
      '/api': {
        target: 'http://backend:8080',
        changeOrigin: true
      },
      '/files': {
        target: 'http://backend:8080',
        changeOrigin: true
      },
      '/docs': {
        target: 'http://backend:8080',
        changeOrigin: true
      }
    }
  }
});

