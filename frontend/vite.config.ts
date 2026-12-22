import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const REPO_ROOT = path.resolve(__dirname, '..');

const MIME_TYPES: Record<string, string> = {
  '.js': 'application/javascript; charset=utf-8',
  '.geojson': 'application/geo+json; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

function copyRecursive(src: string, dest: string) {
  if (!fs.existsSync(src)) return;
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

/**
 * Reuses untouched root campus assets (js/data.js, geoJson/*, images)
 * without duplicating them inside frontend/.
 */
function lpunavixAssetsPlugin(): Plugin {
  const staticFiles: Array<{ urlPath: string; diskPath: string }> = [
    { urlPath: '/js/data.js', diskPath: path.join(REPO_ROOT, 'js', 'data.js') },
    { urlPath: '/LPUNavix.png', diskPath: path.join(REPO_ROOT, 'LPUNavix.png') },
    { urlPath: '/kar.png', diskPath: path.join(REPO_ROOT, 'kar.png') },
  ];

  const geoJsonDir = path.join(REPO_ROOT, 'geoJson');

  return {
    name: 'lpunavix-root-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const cleanUrl = (req.url || '').split('?')[0];

        const exact = staticFiles.find((f) => f.urlPath === cleanUrl);
        if (exact && fs.existsSync(exact.diskPath)) {
          const ext = path.extname(exact.diskPath).toLowerCase();
          res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
          fs.createReadStream(exact.diskPath).pipe(res);
          return;
        }

        if (cleanUrl.startsWith('/geoJson/')) {
          const rel = path.basename(decodeURIComponent(cleanUrl));
          const target = path.join(geoJsonDir, rel);
          if (target.startsWith(geoJsonDir) && fs.existsSync(target) && fs.statSync(target).isFile()) {
            const ext = path.extname(target).toLowerCase();
            res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
            fs.createReadStream(target).pipe(res);
            return;
          }
        }

        next();
      });
    },
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist');
      for (const file of staticFiles) {
        const dest = path.join(distDir, file.urlPath.replace(/^\/+/, ''));
        copyRecursive(file.diskPath, dest);
      }
      copyRecursive(geoJsonDir, path.join(distDir, 'geoJson'));
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), lpunavixAssetsPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true,
      },
      '/health': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true,
      },
    },
  },
});
