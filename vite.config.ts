import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { attachDataApiMiddleware } from './server/fileStore.mjs';

function schedulusFileStoragePlugin(): Plugin {
  return {
    name: 'schedulus-file-storage',
    configureServer(server) {
      const dataFilePath =
        process.env.SCHEDULUS_DATA_FILE ||
        path.resolve(process.cwd(), 'schedulus-data.json');

      server.middlewares.use((req, res, next) => {
        if (attachDataApiMiddleware(req, res, dataFilePath)) {
          return;
        }
        next();
      });
    },
  };
}

const emptyStub = fileURLToPath(new URL('./src/utils/emptyStub.ts', import.meta.url));

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), schedulusFileStoragePlugin()],
  resolve: {
    alias: {
      canvg: emptyStub,
      html2canvas: emptyStub,
      dompurify: emptyStub,
    },
  },
});
