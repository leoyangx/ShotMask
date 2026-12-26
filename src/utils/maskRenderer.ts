import type { MaskItem, WatermarkConfig } from '../types';

/**
 * Renders the source image with all enabled privacy masks and optional diagonal watermark.
 * Optimized for 4K images: processes only the masked ROI per item.
 */
export function renderMaskedImage(
  source: HTMLImageElement | HTMLCanvasElement,
  masks: MaskItem[],
  watermark: WatermarkConfig,
  targetWidth?: number,
  targetHeight?: number
): HTMLCanvasElement {
  const w = targetWidth ?? (source instanceof HTMLImageElement ? source.naturalWidth : source.width);
  const h = targetHeight ?? (source instanceof HTMLImageElement ? source.naturalHeight : source.height);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.drawImage(source, 0, 0, w, h);

  const activeMasks = masks.filter((m) => m.enabled && m.rect.w > 0.001 && m.rect.h > 0.001);

  for (const mask of activeMasks) {
    const rx = Math.max(0, Math.floor(mask.rect.x * w));
    const ry = Math.max(0, Math.floor(mask.rect.y * h));
    const rw = Math.min(w - rx, Math.max(2, Math.ceil(mask.rect.w * w)));
    const rh = Math.min(h - ry, Math.max(2, Math.ceil(mask.rect.h * h)));

    if (rw <= 0 || rh <= 0) continue;

    if (mask.style === 'solid') {
      ctx.save();
      ctx.fillStyle = mask.solidColor || '#0f172a';
      const r = Math.min(6, rw * 0.12, rh * 0.12);
      drawRoundedRectPath(ctx, rx, ry, rw, rh, r);
      ctx.fill();
      ctx.restore();
    } else if (mask.style === 'mosaic') {
      applyMosaicROI(ctx, canvas, rx, ry, rw, rh, mask.intensity);
    } else if (mask.style === 'blur') {
      applyBlurROI(ctx, canvas, rx, ry, rw, rh, mask.intensity);
    }
  }

  if (watermark.enabled && watermark.text.trim()) {
    drawDiagonalWatermark(ctx, w, h, watermark);
  }

  return canvas;
}

function applyMosaicROI(
  ctx: CanvasRenderingContext2D,
  sourceCanvas: HTMLCanvasElement,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  intensity: number
) {
  // Scale block size relative to image size and intensity (1..100)
  const baseUnit = Math.max(sourceCanvas.width, sourceCanvas.height) / 900;
  const blockSize = Math.max(4, Math.round((4 + (intensity / 100) * 26) * Math.max(0.75, baseUnit)));
  const smallW = Math.max(2, Math.round(rw / blockSize));
  const smallH = Math.max(2, Math.round(rh / blockSize));

  const temp = document.createElement('canvas');
  temp.width = smallW;
  temp.height = smallH;
  const tctx = temp.getContext('2d');
  if (!tctx) return;

  tctx.imageSmoothingEnabled = true;
  tctx.drawImage(sourceCanvas, rx, ry, rw, rh, 0, 0, smallW, smallH);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(temp, 0, 0, smallW, smallH, rx, ry, rw, rh);
  ctx.restore();
}

function applyBlurROI(
  ctx: CanvasRenderingContext2D,
  sourceCanvas: HTMLCanvasElement,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  intensity: number
) {
  const baseUnit = Math.max(sourceCanvas.width, sourceCanvas.height) / 900;
  const radius = Math.max(4, Math.round((4 + (intensity / 100) * 22) * Math.max(0.75, baseUnit)));
  const pad = radius * 2;

  const sx = Math.max(0, rx - pad);
  const sy = Math.max(0, ry - pad);
  const sw = Math.min(sourceCanvas.width - sx, rw + pad * 2);
  const sh = Math.min(sourceCanvas.height - sy, rh + pad * 2);

  const temp = document.createElement('canvas');
  temp.width = sw;
  temp.height = sh;
  const tctx = temp.getContext('2d');
  if (!tctx) return;

  // Check native ctx.filter support; fallback to multi-pass downscale blur
  if (typeof (tctx as CanvasRenderingContext2D).filter === 'string') {
    tctx.filter = `blur(${radius}px)`;
    tctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
    tctx.filter = 'none';
  } else {
    const ctx2d = tctx as CanvasRenderingContext2D;
    const scale = Math.max(0.08, 1 / (radius * 0.45));
    const dw = Math.max(2, Math.round(sw * scale));
    const dh = Math.max(2, Math.round(sh * scale));
    const tiny = document.createElement('canvas');
    tiny.width = dw;
    tiny.height = dh;
    const tinyCtx = tiny.getContext('2d')!;
    tinyCtx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, dw, dh);
    ctx2d.imageSmoothingEnabled = true;
    ctx2d.drawImage(tiny, 0, 0, dw, dh, 0, 0, sw, sh);
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(rx, ry, rw, rh);
  ctx.clip();
  ctx.drawImage(temp, rx - sx, ry - sy, rw, rh, rx, ry, rw, rh);
  ctx.restore();
}

function drawDiagonalWatermark(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  wm: WatermarkConfig
) {
  const scaleFactor = Math.max(0.7, Math.min(w, h) / 720);
  const fontSize = Math.round(wm.fontSize * scaleFactor);
  const spacingX = Math.max(fontSize * 3, Math.round(wm.spacing * scaleFactor));
  const spacingY = Math.max(fontSize * 2.4, Math.round(wm.spacing * 0.68 * scaleFactor));

  ctx.save();
  ctx.globalAlpha = wm.opacity;
  ctx.fillStyle = wm.color || '#475569';
  ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const textWidth = ctx.measureText(wm.text).width;
  const stepX = Math.max(spacingX, textWidth + fontSize * 2);

  ctx.translate(w / 2, h / 2);
  ctx.rotate((wm.angle * Math.PI) / 180);

  const diag = Math.hypot(w, h);
  let rowIndex = 0;
  for (let y = -diag; y <= diag; y += spacingY) {
    const offsetX = rowIndex % 2 === 0 ? 0 : stepX / 2;
    for (let x = -diag; x <= diag; x += stepX) {
      ctx.fillText(wm.text, x + offsetX, y);
    }
    rowIndex++;
  }
  ctx.restore();
}

export function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
