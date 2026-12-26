import type { BeautifyConfig, ExportScale } from '../types';
import { ASPECT_RATIO_PRESETS, GRADIENT_PRESETS } from '../constants/presets';
import { drawRoundedRectPath } from './maskRenderer';
import { renderPerspective3D } from './perspective3d';

export interface ComposeLayoutInfo {
  canvasWidth: number;
  canvasHeight: number;
  imageRect: { x: number; y: number; w: number; h: number };
}

/**
 * Unified high-performance compositor for both Beautify/Mask mode and Code mode.
 * Supports preview mode (capped resolution for 60fps UI) and full export mode (1x/2x/3x).
 */
export function composeFinalCanvas(
  contentCanvas: HTMLCanvasElement,
  config: BeautifyConfig,
  options: {
    isExport?: boolean;
    maxPreviewDim?: number;
  } = {}
): { canvas: HTMLCanvasElement; layout: ComposeLayoutInfo } {
  const isExport = options.isExport ?? false;
  const maxPreviewDim = options.maxPreviewDim ?? 1400;

  const srcW = contentCanvas.width;
  const srcH = contentCanvas.height;

  // Determine base logical canvas dimensions before exportScale
  const preset = ASPECT_RATIO_PRESETS.find((p) => p.id === config.aspectRatio) || ASPECT_RATIO_PRESETS[0];
  const padRatio = config.padding / 100; // 0 .. 0.25

  const titleHeightRatio = config.titleBar.enabled && config.titleBar.text.trim() ? 0.1 : 0;

  let outW: number;
  let outH: number;

  if (preset.ratio === null) {
    // Auto aspect ratio wraps around content
    const baseSide = Math.max(srcW, srcH);
    const padPx = Math.round(baseSide * padRatio);
    const extraTitle = Math.round(baseSide * titleHeightRatio);
    outW = srcW + padPx * 2;
    outH = srcH + padPx * 2 + extraTitle;
  } else {
    // Fixed platform aspect ratio (e.g. Xiaohongshu 3:4, Douyin 9:16, Bilibili 16:9, WeChat 2.35:1, Moments 1:1)
    const targetRatio = preset.ratio;
    const minContentScale = 1 - padRatio * 2;
    const neededW = srcW / Math.max(0.35, minContentScale);
    const neededH = srcH / Math.max(0.35, minContentScale - titleHeightRatio);

    if (neededW / neededH > targetRatio) {
      outW = Math.round(neededW);
      outH = Math.round(neededW / targetRatio);
    } else {
      outH = Math.round(neededH);
      outW = Math.round(neededH * targetRatio);
    }
  }

  // Apply exportScale or preview cap
  let finalScale = 1;
  if (isExport) {
    const scaleMult: ExportScale = config.exportScale;
    // Cap maximum dimension at 7680px (8K) to prevent browser canvas OOM on 4K * 3x
    const maxAllowed = 7680;
    const desiredMax = Math.max(outW, outH) * scaleMult;
    finalScale = desiredMax > maxAllowed ? maxAllowed / Math.max(outW, outH) : scaleMult;
  } else {
    const currentMax = Math.max(outW, outH);
    if (currentMax > maxPreviewDim) {
      finalScale = maxPreviewDim / currentMax;
    }
  }

  const canvasW = Math.max(1, Math.round(outW * finalScale));
  const canvasH = Math.max(1, Math.round(outH * finalScale));

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d')!;

  // 1. Render background
  drawBackground(ctx, canvasW, canvasH, contentCanvas, config);

  // 2. Compute content placement box
  const padX = Math.round(canvasW * padRatio);
  const padY = Math.round(canvasH * padRatio);
  const titleBlockH =
    config.titleBar.enabled && config.titleBar.text.trim()
      ? Math.round(Math.min(canvasW, canvasH) * 0.11)
      : 0;

  const availW = Math.max(40, canvasW - padX * 2);
  const availH = Math.max(40, canvasH - padY * 2 - titleBlockH);

  const fitScale = Math.min(availW / srcW, availH / srcH);
  const drawW = Math.round(srcW * fitScale);
  const drawH = Math.round(srcH * fitScale);

  const topOffset =
    config.titleBar.enabled && config.titleBar.text.trim() && config.titleBar.position === 'top'
      ? titleBlockH
      : 0;

  const drawX = Math.round((canvasW - drawW) / 2);
  const drawY = Math.round(padY + topOffset + (availH - drawH) / 2);

  // 3. Prepare framed + rounded card canvas (for crisp clipping, border, and optional 3D tilt)
  const scaleFactor = Math.min(canvasW, canvasH) / 900;
  const radius = Math.round(config.borderRadius * Math.max(0.5, scaleFactor));
  const frameHeaderH = config.frameStyle === 'macos' ? Math.round(34 * Math.max(0.65, scaleFactor)) : 0;
  const cardW = drawW;
  const cardH = drawH + frameHeaderH;

  const cardCanvas = document.createElement('canvas');
  cardCanvas.width = cardW;
  cardCanvas.height = cardH;
  const cctx = cardCanvas.getContext('2d')!;

  cctx.save();
  drawRoundedRectPath(cctx, 0, 0, cardW, cardH, radius);
  cctx.clip();

  if (config.frameStyle === 'macos') {
    cctx.fillStyle = '#f1f5f9';
    cctx.fillRect(0, 0, cardW, frameHeaderH);
    const dotR = Math.max(3, Math.round(5.5 * Math.max(0.65, scaleFactor)));
    const dotY = frameHeaderH / 2;
    const dotX0 = Math.round(18 * Math.max(0.65, scaleFactor));
    const dotGap = Math.round(18 * Math.max(0.65, scaleFactor));
    ['#ff5f56', '#ffbd2e', '#27c93f'].forEach((col, i) => {
      cctx.beginPath();
      cctx.arc(dotX0 + i * dotGap, dotY, dotR, 0, Math.PI * 2);
      cctx.fillStyle = col;
      cctx.fill();
    });
    cctx.fillStyle = 'rgba(15,23,42,0.08)';
    cctx.fillRect(0, frameHeaderH - 1, cardW, 1);
  }

  cctx.drawImage(contentCanvas, 0, frameHeaderH, drawW, drawH);
  cctx.restore();

  // Glass / Minimal outer frame or custom border
  if (config.frameStyle === 'glass') {
    cctx.save();
    const gw = Math.max(2, Math.round(8 * scaleFactor));
    drawRoundedRectPath(cctx, gw / 2, gw / 2, cardW - gw, cardH - gw, Math.max(0, radius - gw / 2));
    cctx.strokeStyle = 'rgba(255,255,255,0.42)';
    cctx.lineWidth = gw;
    cctx.stroke();
    cctx.restore();
  } else if (config.borderWidth > 0) {
    cctx.save();
    const bw = Math.max(1, Math.round(config.borderWidth * Math.max(0.6, scaleFactor)));
    drawRoundedRectPath(cctx, bw / 2, bw / 2, cardW - bw, cardH - bw, Math.max(0, radius - bw / 2));
    cctx.strokeStyle = config.borderColor || 'rgba(255,255,255,0.5)';
    cctx.lineWidth = bw;
    cctx.stroke();
    cctx.restore();
  }

  // 4. Optional 3D perspective tilt
  const has3D =
    Math.abs(config.rotateX) >= 0.5 ||
    Math.abs(config.rotateY) >= 0.5 ||
    Math.abs(config.rotateZ) >= 0.5;

  const finalCard = has3D
    ? renderPerspective3D(cardCanvas, config.rotateX, config.rotateY, config.rotateZ)
    : cardCanvas;

  // 5. Draw card onto main canvas with drop shadow
  ctx.save();
  if (config.shadowIntensity > 0) {
    const sAlpha = Math.min(0.68, (config.shadowIntensity / 100) * 0.58);
    const sBlur = Math.round((12 + (config.shadowIntensity / 100) * 62) * Math.max(0.5, scaleFactor));
    const sOffsetY = Math.round(config.shadowOffsetY * Math.max(0.5, scaleFactor));
    ctx.shadowColor = `rgba(15, 23, 42, ${sAlpha.toFixed(2)})`;
    ctx.shadowBlur = sBlur;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = sOffsetY;
  }

  const cardDrawX = Math.round((canvasW - finalCard.width) / 2);
  const cardDrawY = Math.round(drawY - frameHeaderH / 2 - (finalCard.height - cardH) / 2);
  ctx.drawImage(finalCard, cardDrawX, cardDrawY);
  ctx.restore();

  // 6. Optional Title Bar / Text Watermark
  if (config.titleBar.enabled && config.titleBar.text.trim()) {
    drawTitleBar(ctx, canvasW, canvasH, padX, padY, titleBlockH, config);
  }

  return {
    canvas,
    layout: {
      canvasWidth: canvasW,
      canvasHeight: canvasH,
      imageRect: {
        x: drawX,
        y: drawY + frameHeaderH / 2,
        w: drawW,
        h: drawH,
      },
    },
  };
}

function drawBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  contentCanvas: HTMLCanvasElement,
  config: BeautifyConfig
) {
  if (config.backgroundType === 'transparent') {
    ctx.clearRect(0, 0, w, h);
    return;
  }

  if (config.backgroundType === 'solid') {
    ctx.fillStyle = config.solidColor || '#f1f5f9';
    ctx.fillRect(0, 0, w, h);
    return;
  }

  if (config.backgroundType === 'blur') {
    ctx.save();
    const blurPx = Math.max(8, Math.round((config.blurBgRadius / 30) * Math.min(w, h) * 0.05));
    if ('filter' in ctx) {
      ctx.filter = `blur(${blurPx}px) brightness(0.92) saturate(1.15)`;
    }
    // Cover-fit blurred image with overdraw to avoid edge fade
    const scale = Math.max(w / contentCanvas.width, h / contentCanvas.height) * 1.16;
    const bw = contentCanvas.width * scale;
    const bh = contentCanvas.height * scale;
    ctx.drawImage(contentCanvas, (w - bw) / 2, (h - bh) / 2, bw, bh);
    ctx.filter = 'none';
    ctx.restore();
    return;
  }

  // Gradient or Custom Gradient
  let angle = 135;
  let stops: { color: string; pos: number }[];

  if (config.backgroundType === 'customGradient') {
    angle = config.customGradientAngle;
    stops = [
      { color: config.customGradientFrom, pos: 0 },
      { color: config.customGradientTo, pos: 100 },
    ];
  } else {
    const preset = GRADIENT_PRESETS.find((g) => g.id === config.gradientId) || GRADIENT_PRESETS[0];
    angle = preset.angle;
    stops = preset.stops;
  }

  const rad = ((angle - 90) * Math.PI) / 180;
  const cx = w / 2;
  const cy = h / 2;
  const halfDiag = Math.hypot(w, h) / 2;
  const x0 = cx - Math.cos(rad) * halfDiag;
  const y0 = cy - Math.sin(rad) * halfDiag;
  const x1 = cx + Math.cos(rad) * halfDiag;
  const y1 = cy + Math.sin(rad) * halfDiag;

  const grad = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const s of stops) {
    grad.addColorStop(s.pos / 100, s.color);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}

function drawTitleBar(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  padX: number,
  padY: number,
  titleBlockH: number,
  config: BeautifyConfig
) {
  const { titleBar } = config;
  const scaleFactor = Math.min(w, h) / 900;
  const fontSize = Math.max(14, Math.round(titleBar.fontSize * Math.max(0.6, scaleFactor)));

  const fontStacks: Record<typeof titleBar.fontFamily, string> = {
    sans: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif',
    serif: '"Songti SC", "STSong", "SimSun", Georgia, serif',
    rounded: '"PingFang SC", "Hiragino Maru Gothic ProN", "Microsoft YaHei", rounded, sans-serif',
    mono: '"JetBrains Mono", Consolas, Menlo, monospace',
  };

  ctx.save();
  ctx.fillStyle = titleBar.color || '#ffffff';
  ctx.font = `700 ${fontSize}px ${fontStacks[titleBar.fontFamily]}`;
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.18)';
  ctx.shadowBlur = Math.round(8 * scaleFactor);
  ctx.shadowOffsetY = Math.round(2 * scaleFactor);

  let textX = w / 2;
  if (titleBar.align === 'left') {
    ctx.textAlign = 'left';
    textX = Math.max(padX, 24);
  } else if (titleBar.align === 'right') {
    ctx.textAlign = 'right';
    textX = w - Math.max(padX, 24);
  } else {
    ctx.textAlign = 'center';
  }

  const centerY =
    titleBar.position === 'top'
      ? Math.round(padY * 0.55 + titleBlockH * 0.52)
      : Math.round(h - padY * 0.55 - titleBlockH * 0.45);

  ctx.fillText(titleBar.text.trim(), textX, centerY);
  ctx.restore();
}

/**
 * Exports a canvas to PNG or JPG Blob (inherently strips all EXIF metadata).
 */
export function exportCanvasToBlob(
  canvas: HTMLCanvasElement,
  format: 'png' | 'jpg',
  quality = 0.92
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
    // For JPG, ensure opaque white backing if source had transparency
    let target = canvas;
    if (format === 'jpg') {
      const opaque = document.createElement('canvas');
      opaque.width = canvas.width;
      opaque.height = canvas.height;
      const octx = opaque.getContext('2d')!;
      octx.fillStyle = '#ffffff';
      octx.fillRect(0, 0, opaque.width, opaque.height);
      octx.drawImage(canvas, 0, 0);
      target = opaque;
    }

    target.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('导出图片失败'));
      },
      mime,
      format === 'jpg' ? quality : undefined
    );
  });
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function copyCanvasToClipboard(canvas: HTMLCanvasElement): Promise<void> {
  if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
    throw new Error('当前浏览器不支持一键复制图片到剪贴板，请使用下载按钮');
  }
  const blob = await exportCanvasToBlob(canvas, 'png');
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
}
