import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const targetDir = path.join(rootDir, 'public', 'tesseract');
const coreTargetDir = path.join(targetDir, 'core');
const langTargetDir = path.join(targetDir, 'lang');

fs.mkdirSync(coreTargetDir, { recursive: true });
fs.mkdirSync(langTargetDir, { recursive: true });

// 1. Copy tesseract.js worker
const workerSrc = path.join(rootDir, 'node_modules', 'tesseract.js', 'dist', 'worker.min.js');
if (fs.existsSync(workerSrc)) {
  fs.copyFileSync(workerSrc, path.join(targetDir, 'worker.min.js'));
  console.log('[OCR] Copied worker.min.js');
} else {
  console.warn('[OCR] worker.min.js not found at', workerSrc);
}

// 2. Copy tesseract.js-core WASM files (only LSTM + SIMD-LSTM needed for v5, keep bundle lean)
const coreSrcDir = path.join(rootDir, 'node_modules', 'tesseract.js-core');
if (fs.existsSync(coreSrcDir)) {
  const coreFiles = fs.readdirSync(coreSrcDir).filter((f) =>
    /^tesseract-core-(simd-)?lstm\.wasm(\.js)?$/.test(f) ||
    /^tesseract-core(-simd)?\.wasm(\.js)?$/.test(f)
  );
  for (const file of coreFiles) {
    fs.copyFileSync(path.join(coreSrcDir, file), path.join(coreTargetDir, file));
  }
  console.log(`[OCR] Copied ${coreFiles.length} core files`);
} else {
  console.warn('[OCR] tesseract.js-core directory not found');
}

// 3. Copy local eng.traineddata.gz from @tesseract.js-data/eng
const engPkgDir = path.join(rootDir, 'node_modules', '@tesseract.js-data', 'eng');
function findTrainedData(dir) {
  if (!fs.existsSync(dir)) return null;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  // Prefer fast/int versions for speed and size
  const priority = ['4.0.0_fast', '4.0.0', '4.0.0_best_int', '4.0.0_best'];
  for (const p of priority) {
    const candidate = path.join(dir, p, 'eng.traineddata.gz');
    if (fs.existsSync(candidate)) return candidate;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isFile() && entry.name === 'eng.traineddata.gz') return full;
    if (entry.isDirectory()) {
      const found = findTrainedData(full);
      if (found) return found;
    }
  }
  return null;
}

const engSrc = findTrainedData(engPkgDir);
if (engSrc) {
  fs.copyFileSync(engSrc, path.join(langTargetDir, 'eng.traineddata.gz'));
  const sizeMB = (fs.statSync(engSrc).size / 1024 / 1024).toFixed(2);
  console.log(`[OCR] Copied eng.traineddata.gz (${sizeMB} MB) from ${path.relative(rootDir, engSrc)}`);
} else {
  console.warn('[OCR] eng.traineddata.gz not found in @tesseract.js-data/eng');
}
