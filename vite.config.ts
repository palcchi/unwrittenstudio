import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react()],
  resolve: {
    alias: [{ find: /^react-native$/, replacement: 'react-native-web' }],
    // Preserve the browser-specific canvas, sidebar, menus, and color picker.
    extensions: ['.web.mjs', '.mjs', '.web.js', '.js', '.web.ts', '.ts', '.web.tsx', '.tsx', '.json'],
  },
  server: { host: '0.0.0.0', port: 8081, strictPort: true },
  preview: { host: '0.0.0.0', port: 4173, strictPort: true },
});
