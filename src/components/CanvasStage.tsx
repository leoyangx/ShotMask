import React, { useEffect, useRef, useState } from 'react';
import {
  Upload,
  Plus,
  X,
  ScanSearch,
  Undo2,
  Redo2,
  Smartphone,
  FileCheck2,
  Loader2,
  Sparkles,
  Eye,
  EyeOff,
  FolderDown,
} from 'lucide-react';
import type {
  AppMode,
  BeautifyConfig,
  CodeConfig,
  ImageItem,
  MaskItem,
  MaskStyle,
  NormalizedRect,
} from '../types';
import { MASK_CATEGORY_META } from '../constants/presets';
import { renderMaskedImage } from '../utils/maskRenderer';
import { composeFinalCanvas } from '../utils/canvasComposer';
import { renderCodeCardCanvas } from '../utils/codeRenderer';

interface CanvasStageProps {
  mode: AppMode;
  images: ImageItem[];
  activeImage: ImageItem | null;
  activeImageEl: HTMLImageElement | null;
  beautifyConfig: BeautifyConfig;
  codeConfig: CodeConfig;
  onDetectedLanguage: (lang: string) => void;
  onUploadFiles: (files: FileList | File[]) => void;
  onSelectImage: (id: string) => void;
  onRemoveImage: (id: string) => void;
  onLoadSampleChat: () => void;
  onLoadSampleDoc: () => void;
  // Mask interactions
  manualStyle: MaskStyle;
  onManualStyleChange: (style: MaskStyle) => void;
  manualIntensity: number;
  manualSolidColor: string;
  onAddManualMask: (rect: NormalizedRect) => void;
  onToggleMask: (maskId: string) => void;
  onDeleteMask: (maskId: string) => void;
  onUndoMask: () => void;
  onRedoMask: () => void;
  onRunAutoScan: () => void;
  isScanning: boolean;
  scanMessage: string;
  onSwitchToBeautify: () => void;
  onExportAll: () => void;
  isExporting: boolean;
}

export const CanvasStage: React.FC<CanvasStageProps> = ({
  mode,
  images,
  activeImage,
  activeImageEl,
  beautifyConfig,
  codeConfig,
  onDetectedLanguage,
  onUploadFiles,
  onSelectImage,
  onRemoveImage,
  onLoadSampleChat,
  onLoadSampleDoc,
  manualStyle,
  onManualStyleChange,
  onAddManualMask,
  onToggleMask,
  onDeleteMask,
  onUndoMask,
  onRedoMask,
  onRunAutoScan,
  isScanning,
  scanMessage,
  onSwitchToBeautify,
  onExportAll,
  isExporting,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [showOverlayBoxes, setShowOverlayBoxes] = useState(true);
  const [drawStart, setDrawStart] = useState<{ x: number; y: number } | null>(null);
  const [drawCurrent, setDrawCurrent] = useState<{ x: number; y: number } | null>(null);
  const [previewDims, setPreviewDims] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  // Render Beautify or Code preview canvas
  useEffect(() => {
    if (mode === 'mask') return;
    const canvasEl = previewCanvasRef.current;
    if (!canvasEl) return;

    let contentCanvas: HTMLCanvasElement | null = null;

    if (mode === 'code') {
      const { canvas: codeCanvas, detectedLanguage } = renderCodeCardCanvas(codeConfig, 2);
      contentCanvas = codeCanvas;
      if (detectedLanguage !== codeConfig.detectedLanguage) {
        onDetectedLanguage(detectedLanguage);
      }
    } else if (mode === 'beautify' && activeImage && activeImageEl) {
      // Scale down very large source for smooth real-time preview
      const maxPrev = 1400;
      const scale = Math.min(1, maxPrev / Math.max(activeImage.width, activeImage.height));
      const pw = Math.max(1, Math.round(activeImage.width * scale));
      const ph = Math.max(1, Math.round(activeImage.height * scale));
      contentCanvas = renderMaskedImage(
        activeImageEl,
        activeImage.masks,
        activeImage.watermark,
        pw,
        ph
      );
    }

    if (!contentCanvas) return;

    const { canvas: composed } = composeFinalCanvas(contentCanvas, beautifyConfig, {
      isExport: false,
      maxPreviewDim: 1280,
    });

    canvasEl.width = composed.width;
    canvasEl.height = composed.height;
    const ctx = canvasEl.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, composed.width, composed.height);
      ctx.drawImage(composed, 0, 0);
    }
    setPreviewDims({ w: composed.width, h: composed.height });
  }, [mode, activeImage, activeImageEl, beautifyConfig, codeConfig, onDetectedLanguage]);

  // Render Mask editor canvas (raw screenshot + live masks + watermark for 1:1 coordinate editing)
  useEffect(() => {
    if (mode !== 'mask' || !activeImage || !activeImageEl) return;
    const canvasEl = maskCanvasRef.current;
    if (!canvasEl) return;

    const maxPrev = 1400;
    const scale = Math.min(1, maxPrev / Math.max(activeImage.width, activeImage.height));
    const pw = Math.max(1, Math.round(activeImage.width * scale));
    const ph = Math.max(1, Math.round(activeImage.height * scale));

    const rendered = renderMaskedImage(
      activeImageEl,
      activeImage.masks,
      activeImage.watermark,
      pw,
      ph
    );

    canvasEl.width = rendered.width;
    canvasEl.height = rendered.height;
    const ctx = canvasEl.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, rendered.width, rendered.height);
      ctx.drawImage(rendered, 0, 0);
    }
    setPreviewDims({ w: activeImage.width, h: activeImage.height });
  }, [mode, activeImage, activeImageEl]);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onUploadFiles(e.dataTransfer.files);
    }
  };

  // Pointer drawing handlers for manual mask (mouse + touch)
  const getNormalizedPoint = (e: React.PointerEvent) => {
    const el = overlayRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    // Ignore if user tapped on an existing mask box button
    if ((e.target as HTMLElement).closest('[data-mask-box="true"]')) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const pt = getNormalizedPoint(e);
    setDrawStart(pt);
    setDrawCurrent(pt);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!drawStart) return;
    setDrawCurrent(getNormalizedPoint(e));
  };

  const handlePointerUp = () => {
    if (!drawStart || !drawCurrent) {
      setDrawStart(null);
      setDrawCurrent(null);
      return;
    }
    const x = Math.min(drawStart.x, drawCurrent.x);
    const y = Math.min(drawStart.y, drawCurrent.y);
    const w = Math.abs(drawCurrent.x - drawStart.x);
    const h = Math.abs(drawCurrent.y - drawStart.y);

    if (w > 0.012 && h > 0.012) {
      onAddManualMask({ x, y, w, h });
    }
    setDrawStart(null);
    setDrawCurrent(null);
  };

  const draftRect =
    drawStart && drawCurrent
      ? {
          x: Math.min(drawStart.x, drawCurrent.x),
          y: Math.min(drawStart.y, drawCurrent.y),
          w: Math.abs(drawCurrent.x - drawStart.x),
          h: Math.abs(drawCurrent.y - drawStart.y),
        }
      : null;

  const showEmptyState = mode !== 'code' && !activeImage;

  return (
    <div
      className={`relative flex-1 flex flex-col min-h-[240px] sm:min-h-[360px] lg:min-h-0 bg-slate-100/80 dark:bg-slate-950/70 overflow-hidden transition-colors ${
        isDraggingFile ? 'ring-2 ring-inset ring-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/30' : ''
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingFile(true);
      }}
      onDragLeave={() => setIsDraggingFile(false)}
      onDrop={handleDrop}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onUploadFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Mask Mode Top Quick Toolbar */}
      {mode === 'mask' && activeImage && (
        <div className="px-3 py-2 border-b border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              onClick={onRunAutoScan}
              disabled={isScanning}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm disabled:opacity-60 transition"
            >
              {isScanning ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ScanSearch className="w-3.5 h-3.5" />
              )}
              {isScanning ? '识别中…' : '一键自动识别'}
            </button>

            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg">
              {(
                [
                  { id: 'mosaic', label: '马赛克' },
                  { id: 'blur', label: '模糊' },
                  { id: 'solid', label: '纯色' },
                ] as { id: MaskStyle; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  onClick={() => onManualStyleChange(m.id)}
                  className={`px-2 py-1 rounded-md font-medium transition ${
                    manualStyle === m.id
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={onUndoMask}
                disabled={activeImage.undoStack.length === 0}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 transition"
                title="撤销 (Ctrl+Z)"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={onRedoMask}
                disabled={activeImage.redoStack.length === 0}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 transition"
                title="重做 (Ctrl+Y)"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setShowOverlayBoxes((v) => !v)}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition"
              title="显示/隐藏识别框标注"
            >
              {showOverlayBoxes ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{showOverlayBoxes ? '隐藏标注框' : '显示标注框'}</span>
            </button>
            <button
              onClick={onSwitchToBeautify}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300 font-medium transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              去美化套版
            </button>
          </div>
        </div>
      )}

      {/* Main Workspace Area */}
      <div className="flex-1 flex items-center justify-center p-2.5 sm:p-5 overflow-auto">
        {showEmptyState ? (
          <div className="w-full max-w-xl mx-auto text-center">
            <div
              onClick={() => fileInputRef.current?.click()}
              className="cursor-pointer rounded-2xl sm:rounded-3xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-500 dark:hover:border-indigo-400 bg-white/80 dark:bg-slate-900/60 p-5 sm:p-10 transition-all shadow-sm hover:shadow-md group"
            >
              <div className="w-12 h-12 sm:w-16 sm:h-16 mx-auto mb-3 sm:mb-4 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center group-hover:scale-105 transition-transform">
                <Upload className="w-6 h-6 sm:w-8 sm:h-8" />
              </div>
              <h2 className="text-base sm:text-xl font-bold mb-1.5 sm:mb-2">
                拖入截图、点击上传，或 <kbd className="px-1.5 py-0.5 text-xs sm:text-sm rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono">Ctrl+V</kbd> 粘贴
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mb-4 sm:mb-6">
                支持 PNG / JPG / WebP 多图队列 · 纯本地处理，绝不上传，断网可用
              </p>

              <div className="inline-flex items-center gap-2 px-4 sm:px-5 py-2 sm:py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold shadow-sm transition">
                <Plus className="w-4 h-4" />
                选择本地图片
              </div>
            </div>

            {/* 1-Click Sample Loaders */}
            <div className="mt-3 sm:mt-5 flex flex-wrap items-center justify-center gap-2">
              <span className="text-xs text-slate-400 dark:text-slate-500">试试本地示例：</span>
              <button
                onClick={onLoadSampleChat}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 shadow-sm transition"
              >
                <Smartphone className="w-3.5 h-3.5 text-emerald-500" />
                微信聊天截图
              </button>
              <button
                onClick={onLoadSampleDoc}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 shadow-sm transition"
              >
                <FileCheck2 className="w-3.5 h-3.5 text-indigo-500" />
                证件/面单（含二维码）
              </button>
            </div>
          </div>
        ) : mode === 'mask' && activeImage ? (
          <div className="relative inline-flex flex-col items-center max-w-full">
            <div className="relative inline-block shadow-xl rounded-lg overflow-hidden border border-slate-300/80 dark:border-slate-700 bg-white dark:bg-slate-900 select-none">
              <canvas
                ref={maskCanvasRef}
                className="block max-w-full max-h-[34vh] sm:max-h-[52vh] lg:max-h-[68vh] w-auto h-auto"
              />

              {/* Interactive Touch + Mouse Drawing & Box Toggle Layer */}
              <div
                ref={overlayRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                style={{ touchAction: 'none' }}
                className="absolute inset-0 cursor-crosshair"
              >
                {showOverlayBoxes &&
                  activeImage.masks.map((m: MaskItem) => {
                    const meta = MASK_CATEGORY_META[m.category];
                    return (
                      <div
                        key={m.id}
                        data-mask-box="true"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleMask(m.id);
                        }}
                        style={{
                          left: `${m.rect.x * 100}%`,
                          top: `${m.rect.y * 100}%`,
                          width: `${m.rect.w * 100}%`,
                          height: `${m.rect.h * 100}%`,
                          borderColor: m.enabled ? meta.color : '#94a3b8',
                        }}
                        className={`absolute rounded border-2 transition-opacity cursor-pointer group ${
                          m.enabled
                            ? 'border-solid bg-transparent'
                            : 'border-dashed bg-transparent opacity-55 hover:opacity-100'
                        }`}
                        title={
                          m.enabled
                            ? `${meta.label}（点击取消遮盖）`
                            : `${meta.label}（已取消，点击恢复遮盖）`
                        }
                      >
                        <span
                          style={{ backgroundColor: m.enabled ? meta.color : '#64748b' }}
                          className={`absolute -top-5 left-0 px-1.5 py-0.5 rounded text-[10px] leading-none font-semibold text-white whitespace-nowrap shadow-sm pointer-events-none transition-opacity ${
                            m.enabled ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                          }`}
                        >
                          {meta.label}
                          {!m.enabled ? ' (未遮)' : ''}
                        </span>

                        <button
                          data-mask-box="true"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteMask(m.id);
                          }}
                          className="absolute -top-2.5 -right-2.5 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow hover:bg-rose-700 opacity-0 group-hover:opacity-100 transition-opacity"
                          title="删除此打码框"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}

                {/* Live Manual Drawing Preview */}
                {draftRect && (
                  <div
                    style={{
                      left: `${draftRect.x * 100}%`,
                      top: `${draftRect.y * 100}%`,
                      width: `${draftRect.w * 100}%`,
                      height: `${draftRect.h * 100}%`,
                    }}
                    className="absolute border-2 border-indigo-500 bg-indigo-500/20 rounded pointer-events-none"
                  />
                )}
              </div>

              {/* Scanning Overlay */}
              {isScanning && (
                <div className="absolute inset-0 bg-slate-950/45 backdrop-blur-[2px] flex flex-col items-center justify-center text-white p-4 text-center">
                  <Loader2 className="w-8 h-8 animate-spin text-indigo-400 mb-2" />
                  <div className="text-sm font-semibold">{scanMessage || '正在本地扫描敏感信息…'}</div>
                  <div className="text-[11px] text-slate-300 mt-1">全程本地 WASM 引擎运行，零网络上传</div>
                </div>
              )}
            </div>

            <div className="mt-2.5 text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-3 flex-wrap justify-center">
              <span>在图上直接拖拽即可手动框选打码（支持触屏）</span>
              <span>·</span>
              <span>点击识别框可逐个取消/恢复</span>
            </div>
          </div>
        ) : (
          /* Beautify / Code Composed Canvas Preview */
          <div className="relative inline-flex flex-col items-center max-w-full">
            <div
              className={`rounded-xl overflow-hidden shadow-2xl border border-slate-200/80 dark:border-slate-800 ${
                beautifyConfig.backgroundType === 'transparent' ? 'checkerboard-bg' : ''
              }`}
            >
              <canvas
                ref={previewCanvasRef}
                className="block max-w-full max-h-[34vh] sm:max-h-[52vh] lg:max-h-[70vh] w-auto h-auto"
              />
            </div>
            {previewDims.w > 0 && (
              <div className="mt-2 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                预览画布 · 导出分辨率 {beautifyConfig.exportScale}x ({beautifyConfig.exportFormat.toUpperCase()})
              </div>
            )}
          </div>
        )}
      </div>

      {/* Multi-Image Queue Strip */}
      {mode !== 'code' && images.length > 0 && (
        <div className="border-t border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 px-3 py-2 flex items-center gap-2 overflow-x-auto">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
            队列 ({images.length})
          </span>
          {images.map((img) => {
            const active = activeImage?.id === img.id;
            return (
              <div
                key={img.id}
                onClick={() => onSelectImage(img.id)}
                className={`relative group shrink-0 w-12 h-12 rounded-lg overflow-hidden cursor-pointer border-2 transition ${
                  active
                    ? 'border-indigo-600 ring-2 ring-indigo-500/30'
                    : 'border-slate-200 dark:border-slate-700 opacity-75 hover:opacity-100'
                }`}
                title={img.name}
              >
                <img src={img.dataUrl} alt={img.name} className="w-full h-full object-cover" />
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveImage(img.id);
                  }}
                  className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-slate-900/75 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition"
                  title="移除"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </div>
            );
          })}
          <button
            onClick={() => fileInputRef.current?.click()}
            className="shrink-0 w-12 h-12 rounded-lg border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-500 flex items-center justify-center text-slate-400 hover:text-indigo-500 transition"
            title="添加更多截图"
          >
            <Plus className="w-4 h-4" />
          </button>
          {images.length > 1 && (
            <button
              onClick={onExportAll}
              disabled={isExporting}
              className="ml-auto shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/60 disabled:opacity-45 transition"
              title="直接下载队列中的全部图片（不打包压缩包）"
            >
              <FolderDown className="w-3.5 h-3.5" />
              {isExporting ? '下载中…' : `全部下载 (${images.length}张)`}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
