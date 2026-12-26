import jsQR from 'jsqr';
import { createWorker, type Worker as TesseractWorker } from 'tesseract.js';
import type { MaskCategory, MaskItem, MaskStyle, NormalizedRect } from '../types';
import { MASK_CATEGORY_META } from '../constants/presets';

let sharedWorkerPromise: Promise<TesseractWorker> | null = null;

interface OcrLineBox {
  text: string;
  rect: NormalizedRect;
}

function getLocalAssetUrl(relPath: string): string {
  return new URL(relPath, window.location.href).href;
}

async function getOcrWorker(): Promise<TesseractWorker> {
  if (!sharedWorkerPromise) {
    sharedWorkerPromise = (async () => {
      const workerPath = getLocalAssetUrl('./tesseract/worker.min.js');
      const corePath = getLocalAssetUrl('./tesseract/core');
      const langPath = getLocalAssetUrl('./tesseract/lang');

      const worker = await createWorker('eng', 1, {
        workerPath,
        corePath,
        langPath,
        workerBlobURL: false,
        gzip: true,
        logger: () => {},
      });
      return worker;
    })().catch((err) => {
      sharedWorkerPromise = null;
      throw err;
    });
  }
  return sharedWorkerPromise;
}

function luhnCheck(digits: string): boolean {
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (d < 0 || d > 9) return false;
    if (shouldDouble) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

const VALID_PROVINCE_CODES = new Set([
  '11','12','13','14','15','21','22','23','31','32','33','34','35','36','37',
  '41','42','43','44','45','46','50','51','52','53','54','61','62','63','64','65',
  '71','81','82','91',
]);

const OCR_DIGIT_CONFUSIONS: Record<string, string[]> = {
  '0': ['8', '6', '9'],
  '1': ['7', '4'],
  '2': ['7', '3'],
  '3': ['8', '5', '2'],
  '4': ['1', '9'],
  '5': ['6', '8', '3'],
  '6': ['5', '8', '0'],
  '7': ['1', '2'],
  '8': ['0', '3', '6', '9'],
  '9': ['0', '8', '4'],
};

/**
 * Strict Chinese 18-digit Resident ID Card validation:
 * 1. Format & valid Chinese province prefix
 * 2. Real calendar date check (1920..currentYear, valid YYYY-MM-DD)
 * 3. Exact ISO 7064:1983.MOD 11-2 checksum digit verification
 */
export function isValidChineseId(raw: string): boolean {
  const s = raw.replace(/[\s-]/g, '').toUpperCase();
  if (!/^[1-9]\d{5}(19|20)\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])\d{3}[\dX]$/.test(s)) {
    return false;
  }
  if (!VALID_PROVINCE_CODES.has(s.slice(0, 2))) return false;
  const year = parseInt(s.slice(6, 10), 10);
  if (year < 1920 || year > 2029) return false;
  const month = parseInt(s.slice(10, 12), 10);
  const day = parseInt(s.slice(12, 14), 10);
  const dt = new Date(year, month - 1, day);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) {
    return false;
  }

  const weights = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2];
  const checkMap = ['1', '0', 'X', '9', '8', '7', '6', '5', '4', '3', '2'];
  let sum = 0;
  for (let i = 0; i < 17; i++) {
    sum += parseInt(s[i], 10) * weights[i];
  }
  return checkMap[sum % 11] === s[17];
}

/**
 * OCR-resilient ID validator: accepts exact MOD 11-2 match OR a structurally valid
 * province+birth-date ID where at most 1 OCR-confused digit repairs the exact MOD 11-2 checksum.
 */
function isValidOcrChineseId(raw: string): boolean {
  const s = raw.replace(/[\s-]/g, '').toUpperCase();
  if (isValidChineseId(s)) return true;
  if (!/^[1-9]\d{5}(19|20)\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])\d{3}[\dA-Z]$/.test(s)) {
    return false;
  }
  // Handle OCR misreading trailing 'X' as another uppercase letter (e.g. K/H/N/Y)
  if (/[A-Z]/.test(s[17]) && isValidChineseId(s.slice(0, 17) + 'X')) return true;
  // Try repairing at most 1 single OCR-confused digit in positions 0..17
  for (let i = 0; i < 18; i++) {
    const alts = OCR_DIGIT_CONFUSIONS[s[i]];
    if (!alts) continue;
    for (const alt of alts) {
      const candidate = s.slice(0, i) + alt + s.slice(i + 1);
      if (isValidChineseId(candidate)) return true;
    }
  }
  return false;
}

function redactSnippet(category: MaskCategory, text: string): string {
  const clean = text.trim();
  if (clean.length <= 4) return '****';
  if (category === 'phone') {
    const d = clean.replace(/[^\d+]/g, '');
    if (d.startsWith('+')) {
      return `${d.slice(0, 4)}****${d.slice(-4)}`;
    }
    return d.length >= 11 ? `${d.slice(0, 3)}****${d.slice(-4)}` : `${clean.slice(0, 3)}****`;
  }
  if (category === 'idcard' || category === 'bankcard') {
    return `${clean.slice(0, 4)}****${clean.slice(-4)}`;
  }
  if (category === 'email') {
    const [u, dom] = clean.split('@');
    return `${(u || '').slice(0, 2)}***@${dom || '***'}`;
  }
  if (category === 'username') {
    return `${clean.slice(0, 3)}***${clean.slice(-2)}`;
  }
  return clean.slice(0, 14);
}

function rectIoU(a: NormalizedRect, b: NormalizedRect): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  if (inter <= 0) return 0;
  const union = a.w * a.h + b.w * b.h - inter;
  return union > 0 ? inter / union : 0;
}

function clampRect(r: NormalizedRect): NormalizedRect {
  const x = Math.max(0, Math.min(0.99, r.x));
  const y = Math.max(0, Math.min(0.99, r.y));
  const w = Math.max(0.01, Math.min(1 - x, r.w));
  const h = Math.max(0.01, Math.min(1 - y, r.h));
  return { x, y, w, h };
}

/**
 * Multi-pass local QR code detector using jsQR (multiple scales + tiles)
 * plus a geometric 1:1:3:1:1 finder-pattern fallback for stylized QR codes
 * (e.g. Telegram/WeChat rounded-dot QR codes with center logos).
 */
export function detectQRCodes(
  source: HTMLImageElement | HTMLCanvasElement,
  defaultStyle: MaskStyle = 'mosaic'
): MaskItem[] {
  const srcW = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const srcH = source instanceof HTMLImageElement ? source.naturalHeight : source.height;

  const maxDim = 1400;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];
  ctx.drawImage(source, 0, 0, w, h);

  const found: MaskItem[] = [];

  const scanRegion = (
    targetCtx: CanvasRenderingContext2D,
    totalW: number,
    totalH: number,
    rx: number,
    ry: number,
    rw: number,
    rh: number,
    paintOut: boolean
  ) => {
    if (rw < 40 || rh < 40) return false;
    const imgData = targetCtx.getImageData(rx, ry, rw, rh);
    const qr = jsQR(imgData.data, rw, rh, { inversionAttempts: 'attemptBoth' });
    if (!qr || !qr.location) return false;

    const pts = [
      qr.location.topLeftCorner,
      qr.location.topRightCorner,
      qr.location.bottomLeftCorner,
      qr.location.bottomRightCorner,
    ];
    const minX = Math.min(...pts.map((p) => p.x)) + rx;
    const maxX = Math.max(...pts.map((p) => p.x)) + rx;
    const minY = Math.min(...pts.map((p) => p.y)) + ry;
    const maxY = Math.max(...pts.map((p) => p.y)) + ry;

    const bw = maxX - minX;
    const bh = maxY - minY;
    const padX = bw * 0.06;
    const padY = bh * 0.06;

    const rect = clampRect({
      x: (minX - padX) / totalW,
      y: (minY - padY) / totalH,
      w: (bw + padX * 2) / totalW,
      h: (bh + padY * 2) / totalH,
    });

    if (!found.some((f) => rectIoU(f.rect, rect) > 0.35)) {
      found.push({
        id: `auto-qr-${Date.now()}-${found.length}`,
        source: 'auto',
        category: 'qrcode',
        label: MASK_CATEGORY_META.qrcode.label,
        snippet: qr.data ? `${qr.data.slice(0, 14)}...` : '二维码',
        rect,
        enabled: true,
        style: defaultStyle,
        intensity: 65,
        solidColor: '#0f172a',
      });
    }

    if (paintOut) {
      targetCtx.fillStyle = '#ffffff';
      targetCtx.fillRect(minX - padX, minY - padY, bw + padX * 2, bh + padY * 2);
    }
    return true;
  };

  // Pass 1: Full image iterative scan (up to 4 QR codes)
  for (let i = 0; i < 4; i++) {
    if (!scanRegion(ctx, w, h, 0, 0, w, h, true)) break;
  }

  // Pass 2: Downscaled pass (helps jsQR decode stylized/large QR codes)
  if (found.length === 0 && Math.max(w, h) > 640) {
    const sw = Math.round(w * 0.5);
    const sh = Math.round(h * 0.5);
    const small = document.createElement('canvas');
    small.width = sw;
    small.height = sh;
    const sctx = small.getContext('2d', { willReadFrequently: true })!;
    sctx.drawImage(source, 0, 0, sw, sh);
    scanRegion(sctx, sw, sh, 0, 0, sw, sh, false);
  }

  // Pass 3: Overlapping 2x2 tiles for smaller QR codes in large screenshots
  const tileW = Math.round(w * 0.6);
  const tileH = Math.round(h * 0.6);
  const tiles = [
    [0, 0],
    [w - tileW, 0],
    [0, h - tileH],
    [w - tileW, h - tileH],
  ];
  for (const [tx, ty] of tiles) {
    scanRegion(ctx, w, h, Math.max(0, tx), Math.max(0, ty), Math.min(tileW, w), Math.min(tileH, h), true);
  }

  // Pass 4: Geometric QR finder-pattern fallback (for heavily stylized QR codes with center logos)
  if (found.length === 0) {
    const geomRect = detectStylizedQrByFinders(source);
    if (geomRect) {
      found.push({
        id: `auto-qr-geom-${Date.now()}`,
        source: 'auto',
        category: 'qrcode',
        label: MASK_CATEGORY_META.qrcode.label,
        snippet: '二维码（图形特征）',
        rect: geomRect,
        enabled: true,
        style: defaultStyle,
        intensity: 65,
        solidColor: '#0f172a',
      });
    }
  }

  return found;
}

/**
 * Detects stylized QR codes (e.g. Telegram/WeChat rounded-dot QR codes with center logos)
 * by locating the 3 classic 1:1:3:1:1 finder squares forming an orthogonal right triangle.
 */
function detectStylizedQrByFinders(
  source: HTMLImageElement | HTMLCanvasElement
): NormalizedRect | null {
  const srcW = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const srcH = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  const maxDim = 560;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;

  // Binary dark map
  const dark = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const lum = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    dark[i] = lum < 115 ? 1 : 0;
  }

  const checkRatio = (counts: number[]): boolean => {
    const total = counts[0] + counts[1] + counts[2] + counts[3] + counts[4];
    if (total < 14) return false;
    const mod = total / 7;
    const maxVar = mod * 0.65;
    return (
      Math.abs(counts[0] - mod) < maxVar &&
      Math.abs(counts[1] - mod) < maxVar &&
      Math.abs(counts[2] - 3 * mod) < 1.8 * maxVar &&
      Math.abs(counts[3] - mod) < maxVar &&
      Math.abs(counts[4] - mod) < maxVar
    );
  };

  const crossCheckVertical = (cx: number, cy: number, maxCount: number): { cy: number; size: number } | null => {
    const counts = [0, 0, 0, 0, 0];
    let y = cy;
    while (y >= 0 && dark[y * w + cx] === 1) { counts[2]++; y--; }
    if (y < 0) return null;
    while (y >= 0 && dark[y * w + cx] === 0 && counts[1] <= maxCount) { counts[1]++; y--; }
    if (y < 0 || counts[1] > maxCount) return null;
    while (y >= 0 && dark[y * w + cx] === 1 && counts[0] <= maxCount) { counts[0]++; y--; }
    if (counts[0] > maxCount) return null;

    y = cy + 1;
    while (y < h && dark[y * w + cx] === 1) { counts[2]++; y++; }
    if (y >= h) return null;
    while (y < h && dark[y * w + cx] === 0 && counts[3] <= maxCount) { counts[3]++; y++; }
    if (y >= h || counts[3] > maxCount) return null;
    while (y < h && dark[y * w + cx] === 1 && counts[4] <= maxCount) { counts[4]++; y++; }
    if (counts[4] > maxCount) return null;

    if (!checkRatio(counts)) return null;
    const total = counts[0] + counts[1] + counts[2] + counts[3] + counts[4];
    const centerY = y - counts[4] - counts[3] - counts[2] / 2;
    return { cy: centerY, size: total };
  };

  const clusters: { x: number; y: number; size: number; count: number }[] = [];

  for (let y = 0; y < h; y += 2) {
    const counts = [0, 0, 0, 0, 0];
    let state = 0;
    for (let x = 0; x < w; x++) {
      const isDark = dark[y * w + x] === 1;
      if (isDark) {
        if (state % 2 === 1) state++;
        counts[state]++;
      } else {
        if (state % 2 === 0) {
          if (state === 4) {
            if (checkRatio(counts)) {
              const total = counts[0] + counts[1] + counts[2] + counts[3] + counts[4];
              const cx = Math.round(x - counts[4] - counts[3] - counts[2] / 2);
              const v = crossCheckVertical(cx, y, counts[2]);
              if (v && Math.abs(v.size - total) < total * 0.4) {
                const avgSize = (total + v.size) / 2;
                let merged = false;
                for (const cl of clusters) {
                  if (Math.hypot(cl.x - cx, cl.y - v.cy) < Math.max(12, avgSize * 0.6)) {
                    cl.x = (cl.x * cl.count + cx) / (cl.count + 1);
                    cl.y = (cl.y * cl.count + v.cy) / (cl.count + 1);
                    cl.size = (cl.size * cl.count + avgSize) / (cl.count + 1);
                    cl.count++;
                    merged = true;
                    break;
                  }
                }
                if (!merged) clusters.push({ x: cx, y: v.cy, size: avgSize, count: 1 });
              }
            }
            counts[0] = counts[2];
            counts[1] = counts[3];
            counts[2] = counts[4];
            counts[3] = 1;
            counts[4] = 0;
            state = 3;
          } else {
            state++;
            counts[state]++;
          }
        } else {
          counts[state]++;
        }
      }
    }
  }

  const valid = clusters.filter((cl) => cl.count >= 2).sort((a, b) => b.count - a.count).slice(0, 8);
  if (valid.length < 3) return null;

  // Find a triplet forming a roughly right-angled isosceles triangle with similar finder sizes
  for (let i = 0; i < valid.length; i++) {
    for (let j = i + 1; j < valid.length; j++) {
      for (let k = j + 1; k < valid.length; k++) {
        const pts = [valid[i], valid[j], valid[k]];
        const sizes = pts.map((p) => p.size);
        const maxS = Math.max(...sizes);
        const minS = Math.min(...sizes);
        if (maxS / minS > 1.45) continue;

        const d01 = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        const d12 = Math.hypot(pts[1].x - pts[2].x, pts[1].y - pts[2].y);
        const d02 = Math.hypot(pts[0].x - pts[2].x, pts[0].y - pts[2].y);
        const dists = [d01, d12, d02].sort((a, b) => a - b);

        // Two legs roughly equal, hypotenuse roughly sqrt(2) * leg
        if (dists[0] < maxS * 1.4) continue;
        if (dists[1] / dists[0] > 1.2) continue;
        if (Math.abs(dists[2] / dists[0] - Math.SQRT2) > 0.25) continue;

        const halfFinder = maxS * 0.62;
        const minX = Math.min(...pts.map((p) => p.x)) - halfFinder;
        const maxX = Math.max(...pts.map((p) => p.x)) + halfFinder;
        const minY = Math.min(...pts.map((p) => p.y)) - halfFinder;
        const maxY = Math.max(...pts.map((p) => p.y)) + halfFinder;

        return clampRect({
          x: minX / w,
          y: minY / h,
          w: (maxX - minX) / w,
          h: (maxY - minY) / h,
        });
      }
    }
  }

  return null;
}

/**
 * Local adaptive contrast normalization for OCR:
 * Normalizes each horizontal strip against its local background luminance so
 * both dimmed modal headers (e.g. gray-on-gray) and bright cards become crisp black-on-white.
 */
function preprocessCanvasForOcr(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const lum = new Uint8Array(w * h);

  for (let i = 0; i < w * h; i++) {
    lum[i] = Math.round(0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]);
  }

  const bandH = 32;
  for (let by = 0; by < h; by += bandH) {
    const yEnd = Math.min(h, by + bandH);
    const hist = new Uint32Array(256);
    let total = 0;
    for (let y = by; y < yEnd; y++) {
      const rowOff = y * w;
      for (let x = 0; x < w; x += 2) {
        hist[lum[rowOff + x]]++;
        total++;
      }
    }

    // Find 85th percentile (local light background) and 2nd percentile (dark text)
    let acc = 0;
    let p02 = -1;
    let p85 = 255;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (p02 === -1 && acc >= total * 0.02) p02 = v;
      if (acc >= total * 0.85) {
        p85 = v;
        break;
      }
    }
    if (p02 === -1) p02 = 0;

    // 4 regimes:
    // 1. Dark-theme band (p85 < 95): invert for Tesseract
    // 2. Dimmed overlay band (95 <= p85 < 175, e.g. gray modal backdrop): stretch [low..p85] -> [0..255]
    // 3. Colored chat-bubble band (175 <= p85 < 245, e.g. WeChat #ededed / #95ec69): lift bubble bg (>165) to white
    // 4. Pure white document band (p85 >= 245): preserve smooth anti-aliased strokes (crucial for thin serif fonts)
    const isDarkBg = p85 < 95;
    const isDimmedBg = p85 >= 95 && p85 < 175;
    const isColoredBubbleBg = p85 >= 175 && p85 < 245;
    const lowClip = Math.min(p02, 65);
    const span = Math.max(30, p85 - lowClip);

    for (let y = by; y < yEnd; y++) {
      const rowOff = y * w;
      for (let x = 0; x < w; x++) {
        const idx = rowOff + x;
        let v = lum[idx];
        if (isDarkBg) {
          v = 255 - v;
        } else if (isDimmedBg) {
          v = Math.round(((v - lowClip) / span) * 255);
          v = Math.max(0, Math.min(255, v));
          if (v > 210) v = 255;
        } else if (isColoredBubbleBg) {
          v = v > 165 ? 255 : Math.max(0, Math.min(255, Math.round((v - 24) * 1.45)));
        }
        const p = idx * 4;
        d[p] = v;
        d[p + 1] = v;
        d[p + 2] = v;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
}

/**
 * Local OCR detection for Chinese/international phone numbers, strict ID cards,
 * bank cards, emails, and @usernames. Also returns tight OCR line bounding boxes
 * for downstream nickname/header tightening.
 */
export async function detectSensitiveTextOCR(
  source: HTMLImageElement | HTMLCanvasElement,
  defaultStyle: MaskStyle = 'mosaic',
  onProgress?: (msg: string) => void
): Promise<{ masks: MaskItem[]; ocrLines: OcrLineBox[] }> {
  onProgress?.('正在初始化本地 OCR 引擎…');
  const worker = await getOcrWorker();

  const srcW = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const srcH = source instanceof HTMLImageElement ? source.naturalHeight : source.height;

  let scale = 1;
  const maxSide = Math.max(srcW, srcH);
  if (maxSide < 900) {
    scale = Math.min(2, 1200 / maxSide);
  } else if (maxSide > 1800) {
    scale = 1800 / maxSide;
  }

  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));

  const ocrCanvas = document.createElement('canvas');
  ocrCanvas.width = w;
  ocrCanvas.height = h;
  const ctx = ocrCanvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(source, 0, 0, w, h);

  preprocessCanvasForOcr(ctx, w, h);
  const preprocessedData = ctx.getImageData(0, 0, w, h).data;

  // Extends a detected @username box rightwards over contiguous dark text ink
  // (handles faint underscores/suffixes like "@lucky_morrow" that OCR may truncate).
  const extendUsernameBoxRight = (rect: NormalizedRect): NormalizedRect => {
    const rx0 = Math.max(0, Math.floor(rect.x * w));
    const ry0 = Math.max(0, Math.floor(rect.y * h));
    const ry1 = Math.min(h - 1, Math.ceil((rect.y + rect.h) * h));
    const rx1 = Math.min(w - 1, Math.ceil((rect.x + rect.w) * w));
    const boxH = Math.max(8, ry1 - ry0);
    const maxGap = Math.max(6, Math.round(boxH * 0.85));
    const maxLimitX = Math.min(w - 1, rx0 + Math.round(w * 0.48));

    // Estimate local background luminance in this exact horizontal band (80th percentile)
    const bgVals: number[] = [];
    for (let y = ry0; y <= ry1; y += 2) {
      for (let x = rx1; x < maxLimitX; x += 4) {
        bgVals.push(preprocessedData[(y * w + x) * 4]);
      }
    }
    if (bgVals.length === 0) return rect;
    bgVals.sort((a, b) => a - b);
    const localBgLum = bgVals[Math.floor(bgVals.length * 0.8)];
    const inkThreshold = Math.min(200, localBgLum - 32);

    let gap = 0;
    let lastInkX = rx1;
    for (let x = rx1; x < maxLimitX; x++) {
      let darkPx = 0;
      for (let y = ry0; y <= ry1; y++) {
        if (preprocessedData[(y * w + x) * 4] < inkThreshold) {
          darkPx++;
        }
      }
      // Require at least 2 ink pixels in the column to ignore single-pixel noise
      if (darkPx >= 2) {
        lastInkX = x;
        gap = 0;
      } else {
        gap++;
        if (gap > maxGap) break;
      }
    }

    if (lastInkX > rx1 + 2) {
      return {
        x: rect.x,
        y: rect.y,
        w: (lastInkX - rx0 + 4) / w,
        h: rect.h,
      };
    }
    return rect;
  };

  onProgress?.('正在本地扫描手机号、身份证、银行卡、邮箱与 @用户名…');
  const result = await worker.recognize(ocrCanvas);
  const lines = result.data.lines || [];

  const detected: MaskItem[] = [];
  const ocrLines: OcrLineBox[] = [];

  const pushDetection = (category: MaskCategory, rawText: string, rect: NormalizedRect) => {
    const padded = clampRect({
      x: rect.x - 0.004,
      y: rect.y - 0.003,
      w: rect.w + 0.008,
      h: rect.h + 0.006,
    });
    if (detected.some((d) => rectIoU(d.rect, padded) > 0.45)) return;
    detected.push({
      id: `auto-${category}-${Date.now()}-${detected.length}`,
      source: 'auto',
      category,
      label: MASK_CATEGORY_META[category].label,
      snippet: redactSnippet(category, rawText),
      rect: padded,
      enabled: true,
      style: defaultStyle,
      intensity: 60,
      solidColor: '#0f172a',
    });
  };

  for (const line of lines) {
    const rawWords = (line.words || []).filter((wd) => wd.text && wd.text.trim().length > 0);
    if (rawWords.length === 0) continue;

    // Split a Tesseract line into visually contiguous horizontal segments so wide empty gaps
    // (e.g. between "+852 4 447 3550" and a far-right icon) never get merged into one match.
    const sortedWords = [...rawWords].sort((a, b) => a.bbox.x0 - b.bbox.x0);
    const segments: (typeof rawWords)[] = [[sortedWords[0]]];
    for (let i = 1; i < sortedWords.length; i++) {
      const prev = sortedWords[i - 1];
      const curr = sortedWords[i];
      const avgH = Math.max(10, ((prev.bbox.y1 - prev.bbox.y0) + (curr.bbox.y1 - curr.bbox.y0)) / 2);
      const gap = curr.bbox.x0 - prev.bbox.x1;
      if (gap > avgH * 2.8) {
        segments.push([curr]);
      } else {
        segments[segments.length - 1].push(curr);
      }
    }

    for (const words of segments) {
      // Collect tight segment bbox from words for nickname tightening
      let lx0 = Infinity, ly0 = Infinity, lx1 = -Infinity, ly1 = -Infinity;
      for (const wd of words) {
        if (wd.bbox.x0 < lx0) lx0 = wd.bbox.x0;
        if (wd.bbox.y0 < ly0) ly0 = wd.bbox.y0;
        if (wd.bbox.x1 > lx1) lx1 = wd.bbox.x1;
        if (wd.bbox.y1 > ly1) ly1 = wd.bbox.y1;
      }

      let joined = '';
      const charToWordIdx: number[] = [];
      words.forEach((wd, idx) => {
        if (idx > 0) {
          joined += ' ';
          charToWordIdx.push(idx);
        }
        const cleanWord = wd.text.trim();
        for (let c = 0; c < cleanWord.length; c++) {
          joined += cleanWord[c];
          charToWordIdx.push(idx);
        }
      });

      ocrLines.push({
        text: joined.trim(),
        rect: clampRect({
          x: lx0 / w,
          y: ly0 / h,
          w: Math.max(4, lx1 - lx0) / w,
          h: Math.max(4, ly1 - ly0) / h,
        }),
      });

      const computeMatchRect = (startIdx: number, endIdx: number): NormalizedRect => {
        const startWordIdx = charToWordIdx[Math.max(0, startIdx)] ?? 0;
        const endWordIdx = charToWordIdx[Math.min(charToWordIdx.length - 1, endIdx - 1)] ?? words.length - 1;

        let x0 = Infinity;
        let y0 = Infinity;
        let x1 = -Infinity;
        let y1 = -Infinity;

        for (let wi = startWordIdx; wi <= endWordIdx; wi++) {
          const b = words[wi].bbox;
          if (b.x0 < x0) x0 = b.x0;
          if (b.y0 < y0) y0 = b.y0;
          if (b.x1 > x1) x1 = b.x1;
          if (b.y1 > y1) y1 = b.y1;
        }

        if (startWordIdx === endWordIdx) {
          const wordText = words[startWordIdx].text.trim();
          const matchStr = joined.slice(startIdx, endIdx).trim();
          const subPos = wordText.indexOf(matchStr);
          if (subPos >= 0 && wordText.length > matchStr.length) {
            const fullW = x1 - x0;
            x0 = x0 + (subPos / wordText.length) * fullW;
            x1 = x0 + (matchStr.length / wordText.length) * fullW;
          }
        }

        return {
          x: x0 / w,
          y: y0 / h,
          w: Math.max(4, x1 - x0) / w,
          h: Math.max(4, y1 - y0) / h,
        };
      };

      const numFriendly = joined
        .replace(/[oO](?=\d)/g, '0')
        .replace(/(?<=\d)[oO]/g, '0')
        .replace(/(?<=\d)[lI|](?=\d)/g, '1');

      // 1. Chinese 18-digit ID Card (real MOD 11-2 checksum + 1-char OCR-confusion repair)
      const idRegex = /(?<!\d)[1-9]\d{5}[\s-]?(?:19|20)\d{2}[\s-]?(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])[\s-]?\d{3}[\s-]?[\dA-Za-z](?![\dA-Za-z])/g;
      for (const m of numFriendly.matchAll(idRegex)) {
        if (m.index !== undefined && isValidOcrChineseId(m[0])) {
          pushDetection('idcard', m[0], computeMatchRect(m.index, m.index + m[0].length));
        }
      }

      // 2. Bank Card (16-19 digits, Luhn or common BIN, excluding valid ID cards)
      const bankRegex = /(?<!\d)(?:\d[\s-]?){15,18}\d(?!\d)/g;
      for (const m of numFriendly.matchAll(bankRegex)) {
        if (m.index === undefined) continue;
        const digits = m[0].replace(/\D/g, '');
        if (digits.length < 16 || digits.length > 19) continue;
        if (digits.length === 18 && isValidChineseId(digits)) continue;
        const isCommonBin = /^(62|4|5[1-5]|3[47]|6011)/.test(digits);
        if (luhnCheck(digits) || isCommonBin) {
          pushDetection('bankcard', m[0], computeMatchRect(m.index, m.index + m[0].length));
        }
      }

      // 3a. International Phone Numbers (e.g. +852 4 447 3550, +86 138 1234 5678)
      const intlPhoneRegex = /\+\d{1,3}[\s-]?(?:\d[\s-]?){6,12}\d(?!\d)/g;
      for (const m of numFriendly.matchAll(intlPhoneRegex)) {
        if (m.index === undefined) continue;
        const digits = m[0].replace(/\D/g, '');
        if (digits.length >= 8 && digits.length <= 15) {
          pushDetection('phone', m[0], computeMatchRect(m.index, m.index + m[0].length));
        }
      }

      // 3b. Mainland Chinese Mobile Phone (11 digits: 13x-19x)
      const phoneRegex = /(?<!\d)1[3-9]\d[\s-]?\d{4}[\s-]?\d{4}(?!\d)/g;
      for (const m of numFriendly.matchAll(phoneRegex)) {
        if (m.index !== undefined) {
          pushDetection('phone', m[0], computeMatchRect(m.index, m.index + m[0].length));
        }
      }

      // 4. Email addresses (tolerate OCR spaces around '@' and '.' in CJK/monospace fonts)
      const emailRegex = /[a-zA-Z0-9._%+-]+\s*@\s*[a-zA-Z0-9-]+(?:\s*\.\s*[a-zA-Z0-9-]{2,})+/g;
      for (const m of joined.matchAll(emailRegex)) {
        if (m.index !== undefined) {
          const cleaned = m[0].replace(/\s+/g, '');
          pushDetection('email', cleaned, computeMatchRect(m.index, m.index + m[0].length));
        }
      }

      // 5. @username handles (@letters/digits/underscore; extend right over faint underscore/suffix ink)
      const trimmedSeg = joined.trim();
      if (/^@[A-Za-z0-9_]{2,}/.test(trimmedSeg) && words.length <= 3 && (lx1 - lx0) / w < 0.68) {
        const handleText = trimmedSeg.replace(/\s+/g, '_');
        if (handleText.length >= 4 && !handleText.includes('@', 1)) {
          const baseRect = {
            x: lx0 / w,
            y: ly0 / h,
            w: Math.max(4, lx1 - lx0) / w,
            h: Math.max(4, ly1 - ly0) / h,
          };
          pushDetection('username', handleText, extendUsernameBoxRight(baseRect));
        }
      } else {
        const usernameRegex = /(?<![A-Za-z0-9._%+-])@[A-Za-z0-9_]{3,32}(?![A-Za-z0-9_.])/g;
        for (const m of joined.matchAll(usernameRegex)) {
          if (m.index !== undefined) {
            const baseRect = computeMatchRect(m.index, m.index + m[0].length);
            pushDetection('username', m[0], extendUsernameBoxRight(baseRect));
          }
        }
      }
    }
  }

  return { masks: detected, ocrLines };
}

/**
 * Checks whether a candidate bounding box contains real avatar image content
 * (rejects blank areas, solid blocks, low-contrast buttons, and thin monochrome UI icons).
 */
function hasRichAvatarContent(
  img: Uint8ClampedArray,
  w: number,
  h: number,
  x0: number,
  y0: number,
  bw: number,
  bh: number,
  bgRgb: number[]
): boolean {
  const rx0 = Math.max(0, Math.floor(x0));
  const ry0 = Math.max(0, Math.floor(y0));
  const rx1 = Math.min(w - 1, Math.ceil(x0 + bw));
  const ry1 = Math.min(h - 1, Math.ceil(y0 + bh));
  const cw = rx1 - rx0;
  const ch = ry1 - ry0;
  if (cw < 16 || ch < 16) return false;

  // Inspect inner 74% core (works for both square and circular avatars)
  const ix0 = rx0 + Math.floor(cw * 0.13);
  const ix1 = rx1 - Math.floor(cw * 0.13);
  const iy0 = ry0 + Math.floor(ch * 0.13);
  const iy1 = ry1 - Math.floor(ch * 0.13);

  let count = 0;
  let nonBgCount = 0;
  let sumLum = 0;
  let sumLumSq = 0;
  let sumSat = 0;
  let edgeCount = 0;

  for (let y = iy0; y < iy1; y++) {
    for (let x = ix0; x < ix1; x++) {
      const i = (y * w + x) * 4;
      const r = img[i], g = img[i + 1], b = img[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      sumLum += lum;
      sumLumSq += lum * lum;
      sumSat += Math.max(r, g, b) - Math.min(r, g, b);
      if (Math.abs(r - bgRgb[0]) + Math.abs(g - bgRgb[1]) + Math.abs(b - bgRgb[2]) > 24) {
        nonBgCount++;
      }
      if (x + 1 < ix1) {
        const ni = i + 4;
        const diff = Math.abs(r - img[ni]) + Math.abs(g - img[ni + 1]) + Math.abs(b - img[ni + 2]);
        if (diff > 28) edgeCount++;
      }
      count++;
    }
  }

  if (count === 0) return false;
  const nonBgRatio = nonBgCount / count;
  const meanLum = sumLum / count;
  const stdLum = Math.sqrt(Math.max(0, sumLumSq / count - meanLum * meanLum));
  const avgSat = sumSat / count;
  const edgeRatio = edgeCount / count;

  // Reject blank/empty/hollow regions (like outline icons or blank background)
  if (nonBgRatio < 0.42) return false;
  // Reject flat solid rectangles (must have either internal texture/edges or rich photo/letter contrast)
  if (stdLum < 12 && avgSat < 18) return false;
  // Reject pure flat solid color circles/buttons with almost zero internal variation
  if (stdLum < 8 && edgeRatio < 0.02) return false;

  return true;
}

/**
 * Verifies whether a candidate left/right chat avatar row actually has a chat bubble next to it.
 */
function hasAdjacentChatBubble(
  img: Uint8ClampedArray,
  w: number,
  h: number,
  side: 'left' | 'right',
  ax0: number,
  ay0: number,
  aw: number,
  ah: number,
  bgRgb: number[],
  ocrLines: OcrLineBox[]
): boolean {
  // Check adjacent horizontal region where a chat bubble must start
  const bx0 = side === 'left' ? Math.min(w - 1, ax0 + aw + Math.round(w * 0.02)) : Math.max(0, ax0 - Math.round(w * 0.36));
  const bx1 = side === 'left' ? Math.min(w - 1, ax0 + aw + Math.round(w * 0.38)) : Math.max(0, ax0 - Math.round(w * 0.02));
  const by0 = Math.max(0, ay0);
  const by1 = Math.min(h - 1, ay0 + ah);
  if (bx1 - bx0 < 20 || by1 - by0 < 12) return false;

  // 1. Check if OCR detected text aligned with this chat row
  const normY0 = by0 / h;
  const normY1 = by1 / h;
  const normX0 = bx0 / w;
  const normX1 = bx1 / w;
  const hasAlignedOcr = ocrLines.some((line) => {
    const lyMid = line.rect.y + line.rect.h / 2;
    const lxMid = line.rect.x + line.rect.w / 2;
    return lyMid >= normY0 - 0.02 && lyMid <= normY1 + 0.06 && lxMid >= normX0 && lxMid <= normX1;
  });

  // 2. Check if there is a distinct bubble fill area compared to the LOCAL row background
  const sampleYTop = Math.max(0, ay0 - 6);
  const sampleYBot = Math.min(h - 1, ay0 + ah + 6);
  const rowBgSamples: number[][] = [];
  for (let x = bx0; x < bx1; x += 6) {
    const it = (sampleYTop * w + x) * 4;
    const ib = (sampleYBot * w + x) * 4;
    rowBgSamples.push([img[it], img[it + 1], img[it + 2]]);
    rowBgSamples.push([img[ib], img[ib + 1], img[ib + 2]]);
  }
  const localRowBg = [
    median(rowBgSamples.map((s) => s[0])),
    median(rowBgSamples.map((s) => s[1])),
    median(rowBgSamples.map((s) => s[2])),
  ];

  let total = 0;
  let bubbleFill = 0;
  for (let y = by0; y < by1; y += 2) {
    for (let x = bx0; x < bx1; x += 2) {
      const i = (y * w + x) * 4;
      const distLocal =
        Math.abs(img[i] - localRowBg[0]) +
        Math.abs(img[i + 1] - localRowBg[1]) +
        Math.abs(img[i + 2] - localRowBg[2]);
      const distGlobal =
        Math.abs(img[i] - bgRgb[0]) +
        Math.abs(img[i + 1] - bgRgb[1]) +
        Math.abs(img[i + 2] - bgRgb[2]);
      if (distLocal > 22 && distGlobal > 22) bubbleFill++;
      total++;
    }
  }
  const fillRatio = total > 0 ? bubbleFill / total : 0;

  return fillRatio > 0.35 || (fillRatio > 0.15 && hasAlignedOcr);
}

const GENERIC_HEADER_LABELS = /^(设置|settings?|profile|个人资料|账号|account|信息|info|返回|back|edit|编辑)$/i;

/**
 * Tightened avatar & nickname detector supporting:
 * 1. Chat screenshots (WeChat/QQ/Feishu): left/right avatar columns ONLY when chat bubbles exist,
 *    and tight top-bar nickname tightened to actual OCR/ink bounds.
 * 2. Profile / Settings pages (e.g. Telegram/WeChat profile): detects real textured avatar to the
 *    left of detected phone/@username/email, and tightens nickname to the exact OCR line above it.
 */
export function detectAvatarsAndNicknames(
  source: HTMLImageElement | HTMLCanvasElement,
  ocrMasks: MaskItem[],
  ocrLines: OcrLineBox[],
  qrMasks: MaskItem[] = [],
  defaultStyle: MaskStyle = 'mosaic'
): MaskItem[] {
  const srcW = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const srcH = source instanceof HTMLImageElement ? source.naturalHeight : source.height;

  const aspect = srcW / srcH;
  if (aspect > 1.35) return [];

  const w = 360;
  const h = Math.round((srcH / srcW) * w);
  if (h < 240) return [];

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];
  ctx.drawImage(source, 0, 0, w, h);

  const img = ctx.getImageData(0, 0, w, h).data;
  const getRgb = (x: number, y: number) => {
    const cx = Math.max(0, Math.min(w - 1, x));
    const cy = Math.max(0, Math.min(h - 1, y));
    const idx = (cy * w + cx) * 4;
    return [img[idx], img[idx + 1], img[idx + 2]];
  };

  const results: MaskItem[] = [];

  // Detect if this is clearly a Profile / QR card page (e.g. Telegram/WeChat profile or QR modal)
  // rather than a chat message list: large centered QR code (w > 30%) or identity line in top header band (y < 18%).
  const hasLargeQrModal = qrMasks.some((q) => q.rect.w > 0.3);
  const hasTopProfileIdentity = ocrMasks.some(
    (m) =>
      (m.category === 'phone' || m.category === 'username' || m.category === 'email') &&
      m.rect.y < 0.18 &&
      m.rect.x >= 0.2
  );
  const preferProfileMode = hasLargeQrModal || hasTopProfileIdentity;

  // --- Mode B: Chat-Bubble Row Avatars (ONLY when not a profile/QR card page) ---
  const samples: number[][] = [];
  for (let y = Math.round(h * 0.16); y < Math.round(h * 0.85); y += 6) {
    samples.push(getRgb(3, y));
    samples.push(getRgb(w - 4, y));
  }
  const medR = median(samples.map((s) => s[0]));
  const medG = median(samples.map((s) => s[1]));
  const medB = median(samples.map((s) => s[2]));
  const chatBg = [medR, medG, medB];

  let bgMatchCount = 0;
  for (const s of samples) {
    if (colorDist(s, chatBg) < 22) bgMatchCount++;
  }

  const chatAvatars: MaskItem[] = [];
  if (!preferProfileMode && bgMatchCount / samples.length >= 0.72) {
    const scanAvatarColumn = (xStartPct: number, xEndPct: number, side: 'left' | 'right') => {
      const x0 = Math.round(w * xStartPct);
      const x1 = Math.round(w * xEndPct);
      const colW = x1 - x0;

      const activeRow: boolean[] = new Array(h).fill(false);
      const yStart = Math.round(h * 0.11);
      const yEnd = Math.round(h * 0.9);

      for (let y = yStart; y < yEnd; y++) {
        let diffPx = 0;
        for (let x = x0; x < x1; x++) {
          if (colorDist(getRgb(x, y), chatBg) > 26) diffPx++;
        }
        if (diffPx / colW > 0.45) {
          activeRow[y] = true;
        }
      }

      let runStart = -1;
      for (let y = yStart; y <= yEnd; y++) {
        if (activeRow[y] && runStart === -1) {
          runStart = y;
        } else if ((!activeRow[y] || y === yEnd) && runStart !== -1) {
          const runH = y - runStart;
          if (runH >= colW * 0.6 && runH <= colW * 1.45) {
            let minX = x1;
            let maxX = x0;
            for (let ry = runStart; ry < y; ry++) {
              for (let rx = x0; rx < x1; rx++) {
                if (colorDist(getRgb(rx, ry), chatBg) > 26) {
                  if (rx < minX) minX = rx;
                  if (rx > maxX) maxX = rx;
                }
              }
            }
            const bw = maxX - minX + 1;
            if (
              bw >= colW * 0.58 &&
              Math.abs(bw - runH) <= Math.max(bw, runH) * 0.3 &&
              hasRichAvatarContent(img, w, h, minX, runStart, bw, runH, chatBg) &&
              hasAdjacentChatBubble(img, w, h, side, minX, runStart, bw, runH, chatBg, ocrLines)
            ) {
              const candRect = clampRect({
                x: (minX - 2) / w,
                y: (runStart - 2) / h,
                w: (bw + 4) / w,
                h: (runH + 4) / h,
              });
              chatAvatars.push({
                id: `auto-avatar-${side}-${chatAvatars.length}-${Date.now()}`,
                source: 'auto',
                category: 'avatar',
                label: MASK_CATEGORY_META.avatar.label,
                snippet: side === 'left' ? '左侧头像' : '右侧头像',
                rect: candRect,
                enabled: true,
                style: defaultStyle,
                intensity: 60,
                solidColor: '#0f172a',
              });
            }
          }
          runStart = -1;
        }
      }
    };

    scanAvatarColumn(0.02, 0.145, 'left');
    scanAvatarColumn(0.855, 0.98, 'right');
  }

  // If real chat-bubble avatars were found, emit them + tight top-bar chat nickname and return
  if (chatAvatars.length >= 1) {
    results.push(...chatAvatars);

    const headerOcrLine = ocrLines.find((line) => {
      const txt = line.text.trim();
      if (txt.length < 2 || GENERIC_HEADER_LABELS.test(txt)) return false;
      const cx = line.rect.x + line.rect.w / 2;
      const cy = line.rect.y + line.rect.h / 2;
      return cy >= 0.025 && cy <= 0.105 && cx >= 0.3 && cx <= 0.7 && line.rect.w < 0.55;
    });

    if (headerOcrLine) {
      results.unshift({
        id: `auto-nickname-header-${Date.now()}`,
        source: 'auto',
        category: 'nickname',
        label: MASK_CATEGORY_META.nickname.label,
        snippet: '顶部聊天昵称',
        rect: clampRect({
          x: headerOcrLine.rect.x - 0.006,
          y: headerOcrLine.rect.y - 0.004,
          w: headerOcrLine.rect.w + 0.012,
          h: headerOcrLine.rect.h + 0.008,
        }),
        enabled: true,
        style: defaultStyle,
        intensity: 60,
        solidColor: '#0f172a',
      });
    } else {
      const hx0 = Math.round(w * 0.25);
      const hx1 = Math.round(w * 0.75);
      const hy0 = Math.round(h * 0.025);
      const hy1 = Math.round(h * 0.105);
      const hBg = getRgb(Math.round(w * 0.18), hy0 + 4);
      let minX = hx1, maxX = hx0, minY = hy1, maxY = hy0, fgCount = 0;
      for (let y = hy0; y < hy1; y++) {
        for (let x = hx0; x < hx1; x++) {
          if (colorDist(getRgb(x, y), hBg) > 35) {
            fgCount++;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (fgCount > 25 && maxX > minX + 12 && maxY > minY + 5 && (maxX - minX) / w < 0.5) {
        results.unshift({
          id: `auto-nickname-header-${Date.now()}`,
          source: 'auto',
          category: 'nickname',
          label: MASK_CATEGORY_META.nickname.label,
          snippet: '顶部聊天昵称',
          rect: clampRect({
            x: (minX - 4) / w,
            y: (minY - 3) / h,
            w: (maxX - minX + 8) / w,
            h: (maxY - minY + 6) / h,
          }),
          enabled: true,
          style: defaultStyle,
          intensity: 60,
          solidColor: '#0f172a',
        });
      }
    }

    return results;
  }

  // --- Mode A: Profile / Settings Header Avatar + Tight OCR Nickname ---
  // Only runs when no chat-bubble list was detected (e.g. Telegram/WeChat profile or settings page)
  const upperIdentity = ocrMasks.filter(
    (m) =>
      (m.category === 'phone' || m.category === 'username' || m.category === 'email') &&
      m.rect.y < 0.4 &&
      m.rect.x >= 0.2
  );

  if (upperIdentity.length > 0) {
    const minIdY = Math.min(...upperIdentity.map((m) => m.rect.y));
    const maxIdY = Math.max(...upperIdentity.map((m) => m.rect.y + m.rect.h));
    const minIdX = Math.min(...upperIdentity.map((m) => m.rect.x));

    const searchX0 = Math.round(w * 0.02);
    const searchX1 = Math.round(w * Math.min(0.28, minIdX - 0.01));
    const searchY0 = Math.max(Math.round(h * 0.03), Math.round(h * (minIdY - 0.055)));
    const searchY1 = Math.min(Math.round(h * 0.45), Math.round(h * (maxIdY + 0.014)));

    if (searchX1 - searchX0 >= 24 && searchY1 - searchY0 >= 24) {
      const bgSamples: number[][] = [];
      for (let y = searchY0; y < searchY1; y += 3) {
        bgSamples.push(getRgb(2, y));
        bgSamples.push(getRgb(searchX1, y));
      }
      const localBg = [
        median(bgSamples.map((s) => s[0])),
        median(bgSamples.map((s) => s[1])),
        median(bgSamples.map((s) => s[2])),
      ];

      let minX = searchX1, maxX = searchX0, minY = searchY1, maxY = searchY0;
      let fgPx = 0;
      for (let y = searchY0; y < searchY1; y++) {
        for (let x = searchX0; x < searchX1; x++) {
          if (colorDist(getRgb(x, y), localBg) > 22) {
            fgPx++;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }

      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      const ratio = bw / Math.max(1, bh);

      if (
        fgPx > 250 &&
        bw >= w * 0.09 &&
        bw <= w * 0.26 &&
        ratio >= 0.72 &&
        ratio <= 1.38 &&
        hasRichAvatarContent(img, w, h, minX, minY, bw, bh, localBg)
      ) {
        results.push({
          id: `auto-avatar-profile-${Date.now()}`,
          source: 'auto',
          category: 'avatar',
          label: MASK_CATEGORY_META.avatar.label,
          snippet: '个人头像',
          rect: clampRect({
            x: (minX - 2) / w,
            y: (minY - 2) / h,
            w: (bw + 4) / w,
            h: (bh + 4) / h,
          }),
          enabled: true,
          style: defaultStyle,
          intensity: 60,
          solidColor: '#0f172a',
        });

        const avatarRightNorm = (maxX + 4) / w;
        const avatarTopNorm = Math.max(0, (minY - 6) / h);
        const nicknameCandidates = ocrLines
          .filter((line) => {
            const txt = line.text.trim();
            if (txt.length < 2 || txt.length > 36) return false;
            if (GENERIC_HEADER_LABELS.test(txt)) return false;
            if (txt.startsWith('@') || txt.startsWith('+') || /^\d[\d\s-]{6,}$/.test(txt)) return false;
            return (
              line.rect.x >= avatarRightNorm - 0.04 &&
              line.rect.x <= minIdX + 0.08 &&
              line.rect.y >= avatarTopNorm - 0.015 &&
              line.rect.y + line.rect.h <= minIdY + 0.015 &&
              line.rect.w < 0.45
            );
          })
          .sort((a, b) => a.rect.y - b.rect.y);

        if (nicknameCandidates.length > 0) {
          const nick = nicknameCandidates[0];
          results.push({
            id: `auto-nickname-profile-${Date.now()}`,
            source: 'auto',
            category: 'nickname',
            label: MASK_CATEGORY_META.nickname.label,
            snippet: nick.text.slice(0, 14),
            rect: clampRect({
              x: nick.rect.x - 0.004,
              y: nick.rect.y - 0.003,
              w: nick.rect.w + 0.008,
              h: nick.rect.h + 0.006,
            }),
            enabled: true,
            style: defaultStyle,
            intensity: 60,
            solidColor: '#0f172a',
          });
        } else {
          const nx0 = Math.round(w * Math.max(avatarRightNorm, minIdX - 0.015));
          const nx1 = Math.round(w * Math.min(0.75, minIdX + 0.42));
          const ny0 = Math.round(h * Math.max(0.03, avatarTopNorm));
          const ny1 = Math.round(h * Math.max(avatarTopNorm + 0.015, minIdY - 0.005));
          if (nx1 > nx0 + 10 && ny1 > ny0 + 6) {
            let nMinX = nx1, nMaxX = nx0, nMinY = ny1, nMaxY = ny0, nFg = 0;
            for (let y = ny0; y < ny1; y++) {
              for (let x = nx0; x < nx1; x++) {
                if (colorDist(getRgb(x, y), localBg) > 30) {
                  nFg++;
                  if (x < nMinX) nMinX = x;
                  if (x > nMaxX) nMaxX = x;
                  if (y < nMinY) nMinY = y;
                  if (y > nMaxY) nMaxY = y;
                }
              }
            }
            if (nFg > 18 && nMaxX > nMinX + 6 && nMaxY > nMinY + 3) {
              results.push({
                id: `auto-nickname-profile-${Date.now()}`,
                source: 'auto',
                category: 'nickname',
                label: MASK_CATEGORY_META.nickname.label,
                snippet: '个人昵称',
                rect: clampRect({
                  x: (nMinX - 3) / w,
                  y: (nMinY - 2) / h,
                  w: (nMaxX - nMinX + 6) / w,
                  h: (nMaxY - nMinY + 4) / h,
                }),
                enabled: true,
                style: defaultStyle,
                intensity: 60,
                solidColor: '#0f172a',
              });
            }
          }
        }
      }
    }
  }

  return results;
}

function colorDist(a: number[], b: number[]): number {
  return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
}

function median(arr: number[]): number {
  if (arr.length === 0) return 240;
  const sorted = [...arr].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/**
 * Runs the complete local privacy detection pipeline:
 * 1. QR codes (multi-scale jsQR + stylized finder fallback)
 * 2. Phone / strict ID card / Bank card / Email / @username (local Tesseract OCR)
 * 3. Tightened avatars & OCR-bounded nicknames (chat-bubble & profile header contexts)
 */
export async function runFullPrivacyScan(
  source: HTMLImageElement | HTMLCanvasElement,
  defaultStyle: MaskStyle = 'mosaic',
  onProgress?: (msg: string) => void
): Promise<MaskItem[]> {
  onProgress?.('正在本地扫描二维码…');
  const qrMasks = detectQRCodes(source, defaultStyle);
  const { masks: ocrMasks, ocrLines } = await detectSensitiveTextOCR(source, defaultStyle, onProgress);

  onProgress?.('正在精准定位头像与昵称…');
  const avatarAndNickMasks = detectAvatarsAndNicknames(source, ocrMasks, ocrLines, qrMasks, defaultStyle);

  const combined: MaskItem[] = [...ocrMasks, ...qrMasks, ...avatarAndNickMasks];
  const deduped: MaskItem[] = [];
  for (const item of combined) {
    if (!deduped.some((existing) => rectIoU(existing.rect, item.rect) > 0.45)) {
      deduped.push(item);
    }
  }
  return deduped;
}
