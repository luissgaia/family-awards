import fs from 'node:fs';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

function readAmplifyApiUrl(): string {
  try {
    const raw = fs.readFileSync(path.resolve(process.cwd(), 'amplify_outputs.json'), 'utf8');
    const parsed = JSON.parse(raw) as { custom?: { apiUrl?: unknown } };
    return typeof parsed.custom?.apiUrl === 'string' ? parsed.custom.apiUrl : '';
  } catch {
    return '';
  }
}

export default defineConfig(() => {
  const amplifyApiUrl = readAmplifyApiUrl();
  return {
    plugins: [react()],
    define: {
      __AMPLIFY_API_URL__: JSON.stringify(amplifyApiUrl),
    },
    server: {
      port: 5173,
      strictPort: true,
      proxy: {
        '/api': {
          target: process.env.DEV_API_URL ?? 'http://127.0.0.1:8787',
          changeOrigin: true,
          rewrite: (requestPath) => requestPath.replace(/^\/api/, ''),
        },
      },
    },
    preview: {
      port: 4173,
      strictPort: true,
    },
    build: {
      outDir: 'dist',
      sourcemap: false,
    },
  };
});
