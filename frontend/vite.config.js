import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const { VITE_BACKEND_URL } = loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)));
  const target = VITE_BACKEND_URL || 'http://localhost:4000';
  const proxy = Object.fromEntries(['/api', '/admin', '/uploads', '/demo-products'].map((path) => [path, { target }]));
  return { plugins: [react()], server: { port: 5173, proxy } };
})
