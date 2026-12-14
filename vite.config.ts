import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// host: true 便于后续用手机真机在同一局域网内打开「单机全屏模式」演示
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
  },
});
