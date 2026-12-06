import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    // gifski-wasm 的 wasm 需要由 Vite 原样处理，不能预打包
    exclude: ['gifski-wasm'],
  },
  server: {
    port: 5199,
    headers: {
      // 多线程 gifski 需要 SharedArrayBuffer
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'credentialless',
    },
  },
  preview: {
    port: 5199,
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'credentialless',
    },
  },
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
  },
  worker: {
    // gifski 多线程 Worker 需要 code-splitting，必须是 ES module 输出
    format: 'es',
  },
});