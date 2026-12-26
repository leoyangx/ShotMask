import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const swPath = path.join(distDir, 'sw.js');

if (!fs.existsSync(swPath)) {
  console.warn('[PWA] dist/sw.js not found, skipping manifest injection');
  process.exit(0);
}

const urls = new Set([
  './',
  './index.html',
  './manifest.webmanifest',
  './favicon.png',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
]);

// Collect all built hashed JS/CSS assets from dist/assets/
const assetsDir = path.join(distDir, 'assets');
if (fs.existsSync(assetsDir)) {
  for (const file of fs.readdirSync(assetsDir)) {
    const full = path.join(assetsDir, file);
    if (fs.statSync(full).isFile()) {
      urls.add(`./assets/${file}`);
    }
  }
}

// Collect local OCR runtime & LSTM core files
const ocrFiles = [
  './tesseract/worker.min.js',
  './tesseract/lang/eng.traineddata.gz',
  './tesseract/core/tesseract-core-simd-lstm.wasm.js',
  './tesseract/core/tesseract-core-simd-lstm.wasm',
  './tesseract/core/tesseract-core-lstm.wasm.js',
  './tesseract/core/tesseract-core-lstm.wasm',
];
for (const rel of ocrFiles) {
  const full = path.join(distDir, rel.replace(/^\.\//, ''));
  if (fs.existsSync(full)) {
    urls.add(rel);
  }
}

const manifestList = Array.from(urls);
const buildTag = Date.now().toString(36);
let swCode = fs.readFileSync(swPath, 'utf8');
swCode = swCode.replace(
  /const CACHE_NAME = ['"][^'"]+['"];/,
  `const CACHE_NAME = 'shotmask-v2-${buildTag}';`
);
swCode = swCode.replace(
  /const PRECACHE_URLS = \[[\s\S]*?\];/,
  `const PRECACHE_URLS = ${JSON.stringify(manifestList, null, 2)};`
);

fs.writeFileSync(swPath, swCode, 'utf8');
console.log(`[PWA] Injected ${manifestList.length} precache URLs into dist/sw.js (cache: shotmask-v2-${buildTag})`);
