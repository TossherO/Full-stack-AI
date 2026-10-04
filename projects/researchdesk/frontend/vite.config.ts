import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const projectRoot = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig(({ mode }) => {
  const environment = loadEnv(mode, projectRoot, 'VITE_BACKEND_MODE');
  const backendMode = process.env.VITE_BACKEND_MODE ?? environment.VITE_BACKEND_MODE ?? 'learner';
  if (backendMode !== 'learner' && backendMode !== 'reference') {
    throw new Error('VITE_BACKEND_MODE 仅允许 learner 或 reference；不接受任意代理 URL。');
  }
  const proxy = { '/api': { target: `http://127.0.0.1:${backendMode === 'reference' ? 3001 : 3000}`, changeOrigin: true } };
  return {
  root: projectRoot,
  plugins: [react()],
  server: {
    host: '127.0.0.1', port: 5173, strictPort: true,
    fs: { strict: true, allow: [projectRoot] },
    proxy,
  },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true, proxy },
  build: {
    rolldownOptions: {
      input: {
        learner: fileURLToPath(new URL('index.html', import.meta.url)),
        reference: fileURLToPath(new URL('reference.html', import.meta.url)),
        integration: fileURLToPath(new URL('integration.html', import.meta.url)),
        integrationReference: fileURLToPath(new URL('integration-reference.html', import.meta.url)),
        data: fileURLToPath(new URL('data.html', import.meta.url)),
        dataReference: fileURLToPath(new URL('data-reference.html', import.meta.url)),
        ai: fileURLToPath(new URL('ai.html', import.meta.url)),
        aiReference: fileURLToPath(new URL('ai-reference.html', import.meta.url)),
      },
    },
  },
  };
});
