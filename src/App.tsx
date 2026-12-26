import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppMode,
  BeautifyConfig,
  CodeConfig,
  ImageItem,
  MaskItem,
  MaskStyle,
  NormalizedRect,
  WatermarkConfig,
} from './types';
import {
  DEFAULT_BEAUTIFY_CONFIG,
  DEFAULT_CODE_CONFIG,
  DEFAULT_WATERMARK_CONFIG,
  MASK_CATEGORY_META,
} from './constants/presets';
import { Header, type ThemePreference } from './components/Header';
import { CanvasStage } from './components/CanvasStage';
import { BeautifyPanel } from './components/BeautifyPanel';
import { MaskPanel } from './components/MaskPanel';
import { CodePanel } from './components/CodePanel';
import { StickyExportBar } from './components/PanelChrome';
import { ExportWarningModal, PrivacyInfoModal } from './components/Modals';
import { generateSampleChatScreenshot, generateSampleDocScreenshot } from './utils/sampleGenerator';
import { runFullPrivacyScan } from './utils/privacyDetector';
import { renderMaskedImage } from './utils/maskRenderer';
import {
  composeFinalCanvas,
  copyCanvasToClipboard,
  exportCanvasToBlob,
  triggerBlobDownload,
} from './utils/canvasComposer';
import { renderCodeCardCanvas } from './utils/codeRenderer';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function loadImageElement(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = dataUrl;
  });
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function rectCovers(cover: NormalizedRect, target: NormalizedRect): boolean {
  const cx = target.x + target.w / 2;
  const cy = target.y + target.h / 2;
  return (
    cx >= cover.x &&
    cx <= cover.x + cover.w &&
    cy >= cover.y &&
    cy <= cover.y + cover.h
  );
}

export default function App() {
  const [mode, setMode] = useState<AppMode>('beautify');
  const [themePref, setThemePref] = useState<ThemePreference>('system');
  const [isOffline, setIsOffline] = useState<boolean>(!navigator.onLine);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const [images, setImages] = useState<ImageItem[]>([]);
  const [activeImageId, setActiveImageId] = useState<string | null>(null);
  const [activeImageEl, setActiveImageEl] = useState<HTMLImageElement | null>(null);

  const [beautifyConfig, setBeautifyConfig] = useState<BeautifyConfig>(DEFAULT_BEAUTIFY_CONFIG);
  const [codeConfig, setCodeConfig] = useState<CodeConfig>(DEFAULT_CODE_CONFIG);

  // Manual mask tool settings
  const [manualStyle, setManualStyle] = useState<MaskStyle>('mosaic');
  const [manualIntensity, setManualIntensity] = useState<number>(60);
  const [manualSolidColor, setManualSolidColor] = useState<string>('#0f172a');

  // Scanning & Exporting state
  const [isScanning, setIsScanning] = useState(false);
  const [scanMessage, setScanMessage] = useState('');
  const [isExporting, setIsExporting] = useState(false);

  // Modals & Toast
  const [privacyModalOpen, setPrivacyModalOpen] = useState(false);
  const [exportWarning, setExportWarning] = useState<{
    open: boolean;
    uncovered: MaskItem[];
    pendingAction: 'download' | 'copy';
  }>({ open: false, uncovered: [], pendingAction: 'download' });
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'info' | 'error' } | null>(
    null
  );
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((text: string, type: 'success' | 'info' | 'error' = 'info') => {
    setToast({ text, type });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const activeImage = useMemo(
    () => images.find((img) => img.id === activeImageId) || images[0] || null,
    [images, activeImageId]
  );

  // Sync HTMLImageElement whenever activeImage changes
  useEffect(() => {
    if (!activeImage) {
      setActiveImageEl(null);
      return;
    }
    let cancelled = false;
    loadImageElement(activeImage.dataUrl).then((el) => {
      if (!cancelled) setActiveImageEl(el);
    });
    return () => {
      cancelled = true;
    };
  }, [activeImage?.id, activeImage?.dataUrl]);

  // System dark mode following + manual override
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const shouldDark = themePref === 'dark' || (themePref === 'system' && mq.matches);
      document.documentElement.classList.toggle('dark', shouldDark);
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [themePref]);

  // Online / Offline listeners + PWA install prompt
  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, []);

  const addImageFromDataUrl = useCallback(
    async (dataUrl: string, name: string) => {
      const el = await loadImageElement(dataUrl);
      const newItem: ImageItem = {
        id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name,
        dataUrl,
        width: el.naturalWidth,
        height: el.naturalHeight,
        masks: [],
        undoStack: [],
        redoStack: [],
        autoScanned: false,
        watermark: { ...DEFAULT_WATERMARK_CONFIG },
      };
      setImages((prev) => [...prev, newItem]);
      setActiveImageId(newItem.id);
      if (mode === 'code') setMode('beautify');
    },
    [mode]
  );

  const handleUploadFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
      if (files.length === 0) {
        showToast('请选择图片文件（PNG / JPG / WebP）', 'error');
        return;
      }
      for (const file of files) {
        const dataUrl = await fileToDataUrl(file);
        await addImageFromDataUrl(dataUrl, file.name);
      }
      showToast(`已加载 ${files.length} 张图片（纯本地内存处理）`, 'success');
    },
    [addImageFromDataUrl, showToast]
  );

  // Global Ctrl+V clipboard image paste
  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      const activeTag = (document.activeElement?.tagName || '').toLowerCase();
      if (activeTag === 'textarea' || activeTag === 'input') return;

      const items = e.clipboardData?.items;
      if (!items) return;
      const imageFiles: File[] = [];
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) imageFiles.push(f);
        }
      }
      if (imageFiles.length > 0) {
        e.preventDefault();
        await handleUploadFiles(imageFiles);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleUploadFiles]);

  // Helper to update active image with undo history for masks
  const updateActiveMasks = useCallback(
    (updater: (prev: MaskItem[]) => MaskItem[], recordHistory = true) => {
      if (!activeImage) return;
      setImages((prev) =>
        prev.map((img) => {
          if (img.id !== activeImage.id) return img;
          const nextMasks = updater(img.masks);
          return {
            ...img,
            masks: nextMasks,
            undoStack: recordHistory ? [...img.undoStack.slice(-24), img.masks] : img.undoStack,
            redoStack: recordHistory ? [] : img.redoStack,
          };
        })
      );
    },
    [activeImage]
  );

  const handleUndoMask = useCallback(() => {
    if (!activeImage || activeImage.undoStack.length === 0) return;
    setImages((prev) =>
      prev.map((img) => {
        if (img.id !== activeImage.id || img.undoStack.length === 0) return img;
        const previous = img.undoStack[img.undoStack.length - 1];
        return {
          ...img,
          masks: previous,
          undoStack: img.undoStack.slice(0, -1),
          redoStack: [...img.redoStack, img.masks],
        };
      })
    );
  }, [activeImage]);

  const handleRedoMask = useCallback(() => {
    if (!activeImage || activeImage.redoStack.length === 0) return;
    setImages((prev) =>
      prev.map((img) => {
        if (img.id !== activeImage.id || img.redoStack.length === 0) return img;
        const next = img.redoStack[img.redoStack.length - 1];
        return {
          ...img,
          masks: next,
          undoStack: [...img.undoStack, img.masks],
          redoStack: img.redoStack.slice(0, -1),
        };
      })
    );
  }, [activeImage]);

  // Keyboard shortcuts for Undo / Redo in mask mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (mode !== 'mask') return;
      const activeTag = (document.activeElement?.tagName || '').toLowerCase();
      if (activeTag === 'textarea' || activeTag === 'input') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedoMask();
        else handleUndoMask();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedoMask();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, handleUndoMask, handleRedoMask]);

  const handleAddManualMask = useCallback(
    (rect: NormalizedRect) => {
      const item: MaskItem = {
        id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        source: 'manual',
        category: 'manual',
        label: MASK_CATEGORY_META.manual.label,
        rect,
        enabled: true,
        style: manualStyle,
        intensity: manualIntensity,
        solidColor: manualSolidColor,
      };
      updateActiveMasks((prev) => [...prev, item]);
    },
    [manualStyle, manualIntensity, manualSolidColor, updateActiveMasks]
  );

  const handleToggleMask = useCallback(
    (maskId: string) => {
      updateActiveMasks((prev) =>
        prev.map((m) => (m.id === maskId ? { ...m, enabled: !m.enabled } : m))
      );
    },
    [updateActiveMasks]
  );

  const handleDeleteMask = useCallback(
    (maskId: string) => {
      updateActiveMasks((prev) => prev.filter((m) => m.id !== maskId));
    },
    [updateActiveMasks]
  );

  const handleRunAutoScan = useCallback(async () => {
    if (!activeImage || !activeImageEl || isScanning) return;
    setIsScanning(true);
    setScanMessage('正在启动本地 OCR 与二维码引擎…');
    try {
      const detected = await runFullPrivacyScan(activeImageEl, manualStyle, (msg) =>
        setScanMessage(msg)
      );

      setImages((prev) =>
        prev.map((img) => {
          if (img.id !== activeImage.id) return img;
          const keepManual = img.masks.filter((m) => m.source === 'manual');
          return {
            ...img,
            masks: [...detected, ...keepManual],
            undoStack: [...img.undoStack.slice(-24), img.masks],
            redoStack: [],
            autoScanned: true,
          };
        })
      );

      if (detected.length > 0) {
        showToast(`本地识别完成：共发现 ${detected.length} 处并已自动遮盖`, 'success');
      } else {
        showToast('本地扫描完成：未发现明显敏感号码或二维码', 'info');
      }
    } catch (err) {
      console.error(err);
      showToast('本地识别出错，请重试或使用手动框选打码', 'error');
    } finally {
      setIsScanning(false);
      setScanMessage('');
    }
  }, [activeImage, activeImageEl, isScanning, manualStyle, showToast]);

  // Execute actual export or copy (after secondary check passed or overridden)
  const executeExportAction = useCallback(
    async (action: 'download' | 'copy', masksOverride?: MaskItem[]) => {
      setIsExporting(true);
      const t0 = performance.now();
      try {
        let contentCanvas: HTMLCanvasElement;

        if (mode === 'code') {
          const codeScale = Math.max(2, beautifyConfig.exportScale);
          const { canvas } = renderCodeCardCanvas(codeConfig, codeScale);
          contentCanvas = canvas;
        } else {
          if (!activeImage || !activeImageEl) return;
          const useMasks = masksOverride ?? activeImage.masks;
          contentCanvas = renderMaskedImage(
            activeImageEl,
            useMasks,
            activeImage.watermark,
            activeImage.width,
            activeImage.height
          );
        }

        const { canvas: finalCanvas } = composeFinalCanvas(contentCanvas, beautifyConfig, {
          isExport: true,
        });

        const elapsed = Math.round(performance.now() - t0);

        if (action === 'copy') {
          await copyCanvasToClipboard(finalCanvas);
          showToast(`已复制到剪贴板 (${elapsed}ms · EXIF 已清除)`, 'success');
        } else {
          const blob = await exportCanvasToBlob(
            finalCanvas,
            beautifyConfig.exportFormat,
            beautifyConfig.exportQuality
          );
          const ext = beautifyConfig.exportFormat;
          const baseName =
            mode === 'code'
              ? `shotmask-code-${codeConfig.detectedLanguage || 'snippet'}`
              : (activeImage?.name.replace(/\.[^.]+$/, '') || 'shotmask');
          triggerBlobDownload(blob, `${baseName}-shotmask.${ext}`);
          showToast(
            `导出成功 ${finalCanvas.width}×${finalCanvas.height} (${elapsed}ms · EXIF已清除)`,
            'success'
          );
        }
      } catch (err) {
        console.error(err);
        showToast(err instanceof Error ? err.message : '导出失败，请重试', 'error');
      } finally {
        setIsExporting(false);
      }
    },
    [mode, activeImage, activeImageEl, beautifyConfig, codeConfig, showToast]
  );

  // Batch export ALL images in the queue directly as individual image files (no ZIP)
  // On mobile supporting Web Share Files API, invokes native "Save N Images" share sheet;
  // otherwise downloads each image sequentially with a short stagger.
  const handleExportAll = useCallback(async () => {
    if (images.length === 0 || isExporting) return;
    if (images.length === 1) {
      await executeExportAction('download');
      return;
    }

    setIsExporting(true);
    const t0 = performance.now();
    try {
      const ext = beautifyConfig.exportFormat;
      const mime = ext === 'jpg' ? 'image/jpeg' : 'image/png';
      const rendered: { filename: string; blob: Blob }[] = [];

      for (let i = 0; i < images.length; i++) {
        const imgItem = images[i];
        const el = await loadImageElement(imgItem.dataUrl);
        const maskedCanvas = renderMaskedImage(
          el,
          imgItem.masks,
          imgItem.watermark,
          imgItem.width,
          imgItem.height
        );
        const { canvas: finalCanvas } = composeFinalCanvas(maskedCanvas, beautifyConfig, {
          isExport: true,
        });
        const blob = await exportCanvasToBlob(
          finalCanvas,
          beautifyConfig.exportFormat,
          beautifyConfig.exportQuality
        );
        const baseName = (imgItem.name.replace(/\.[^.]+$/, '') || `image-${i + 1}`).replace(
          /[\\/:*?"<>|]/g,
          '_'
        );
        const prefix = String(i + 1).padStart(2, '0');
        rendered.push({
          filename: `${prefix}-${baseName}-shotmask.${ext}`,
          blob,
        });
      }

      // On iOS Safari, use native multi-image Share Sheet ("Save N Images" directly to Apple Photos).
      // On Android & Desktop, direct sequential <a download> saves images straight to Download/Gallery
      // without popping Android's app-sharing sheet.
      const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
      if (isIOS && typeof navigator.share === 'function' && typeof navigator.canShare === 'function') {
        const files = rendered.map((r) => new File([r.blob], r.filename, { type: mime }));
        if (navigator.canShare({ files })) {
          try {
            await navigator.share({
              files,
              title: `不上传截图 · ${files.length} 张图片`,
            });
            const elapsed = Math.round(performance.now() - t0);
            showToast(`已调起系统保存全部 ${files.length} 张图片 (${elapsed}ms · EXIF已清除)`, 'success');
            return;
          } catch (shareErr) {
            if (shareErr instanceof DOMException && shareErr.name === 'AbortError') {
              return;
            }
            // Fall back to staggered direct downloads if share failed
          }
        }
      }

      // Direct sequential image downloads (staggered to avoid browser multi-download throttling)
      for (let i = 0; i < rendered.length; i++) {
        triggerBlobDownload(rendered[i].blob, rendered[i].filename);
        if (i < rendered.length - 1) {
          await new Promise((r) => setTimeout(r, 260));
        }
      }

      const elapsed = Math.round(performance.now() - t0);
      showToast(`已逐张下载全部 ${rendered.length} 张图片 (${elapsed}ms · EXIF已清除)`, 'success');
    } catch (err) {
      console.error(err);
      showToast(err instanceof Error ? err.message : '批量下载失败，请重试', 'error');
    } finally {
      setIsExporting(false);
    }
  }, [images, isExporting, beautifyConfig, executeExportAction, showToast]);

  // Entry point for Export / Copy with Pre-Export Secondary Privacy Scan
  const requestExportAction = useCallback(
    async (action: 'download' | 'copy') => {
      if (mode === 'code') {
        await executeExportAction(action);
        return;
      }
      if (!activeImage || !activeImageEl) return;

      // Secondary pre-export check:
      // 1. If already scanned, check if any sensitive items are disabled (uncovered)
      let currentMasks = activeImage.masks;
      let newlyFoundUncovered: MaskItem[] = [];

      if (!activeImage.autoScanned) {
        setIsScanning(true);
        setScanMessage('导出前正在本地二次扫描漏检敏感信息…');
        try {
          const scanned = await runFullPrivacyScan(activeImageEl, manualStyle);
          // Filter sensitive items not already covered by manual masks
          const manualEnabled = currentMasks.filter((m) => m.enabled);
          const sensitive = scanned.filter(
            (s) =>
              MASK_CATEGORY_META[s.category].isSensitive &&
              !manualEnabled.some((m) => rectCovers(m.rect, s.rect))
          );

          // Store scanned items (disabled for newly found uncovered so user can confirm)
          if (sensitive.length > 0) {
            const asDisabled = scanned.map((s) => ({
              ...s,
              enabled: !MASK_CATEGORY_META[s.category].isSensitive ? false : false,
            }));
            setImages((prev) =>
              prev.map((img) =>
                img.id === activeImage.id
                  ? { ...img, autoScanned: true, masks: [...asDisabled, ...img.masks] }
                  : img
              )
            );
            newlyFoundUncovered = sensitive;
          } else {
            setImages((prev) =>
              prev.map((img) => (img.id === activeImage.id ? { ...img, autoScanned: true } : img))
            );
          }
        } catch {
          // If scan fails, do not block export
        } finally {
          setIsScanning(false);
          setScanMessage('');
        }
      } else {
        const enabledMasks = currentMasks.filter((m) => m.enabled);
        newlyFoundUncovered = currentMasks.filter(
          (m) =>
            !m.enabled &&
            MASK_CATEGORY_META[m.category].isSensitive &&
            !enabledMasks.some((em) => rectCovers(em.rect, m.rect))
        );
      }

      if (newlyFoundUncovered.length > 0) {
        setExportWarning({
          open: true,
          uncovered: newlyFoundUncovered,
          pendingAction: action,
        });
        return;
      }

      await executeExportAction(action);
    },
    [mode, activeImage, activeImageEl, manualStyle, executeExportAction]
  );

  const handleMaskAllAndProceed = async () => {
    if (!activeImage) return;
    const uncoveredIds = new Set(exportWarning.uncovered.map((u) => u.id));
    const nextMasks = activeImage.masks.map((m) =>
      uncoveredIds.has(m.id) || (m.source === 'auto' && MASK_CATEGORY_META[m.category].isSensitive)
        ? { ...m, enabled: true }
        : m
    );
    setImages((prev) =>
      prev.map((img) => (img.id === activeImage.id ? { ...img, masks: nextMasks } : img))
    );
    const pending = exportWarning.pendingAction;
    setExportWarning({ open: false, uncovered: [], pendingAction: 'download' });
    await executeExportAction(pending, nextMasks);
  };

  const handleLoadSampleChat = async () => {
    const sample = generateSampleChatScreenshot();
    await addImageFromDataUrl(sample.dataUrl, sample.name);
    showToast('已载入本地生成的微信聊天示例图', 'success');
  };

  const handleLoadSampleDoc = async () => {
    const sample = generateSampleDocScreenshot();
    await addImageFromDataUrl(sample.dataUrl, sample.name);
    showToast('已载入本地生成的证件与二维码示例图', 'success');
  };

  const handleRemoveImage = (id: string) => {
    setImages((prev) => {
      const next = prev.filter((img) => img.id !== id);
      if (activeImageId === id) {
        setActiveImageId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const handleUpdateWatermark = (patch: Partial<WatermarkConfig>) => {
    if (!activeImage) return;
    setImages((prev) =>
      prev.map((img) =>
        img.id === activeImage.id
          ? { ...img, watermark: { ...img.watermark, ...patch } }
          : img
      )
    );
  };

  const canExport = mode === 'code' ? codeConfig.code.trim().length > 0 : Boolean(activeImage);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Header
        mode={mode}
        onModeChange={setMode}
        themePref={themePref}
        onCycleTheme={() =>
          setThemePref((t) => (t === 'system' ? 'light' : t === 'light' ? 'dark' : 'system'))
        }
        onOpenPrivacyModal={() => setPrivacyModalOpen(true)}
        onExport={() => requestExportAction('download')}
        onCopy={() => requestExportAction('copy')}
        canExport={canExport}
        isExporting={isExporting}
        isOffline={isOffline}
        canInstallPWA={Boolean(installPrompt)}
        onInstallPWA={async () => {
          if (!installPrompt) return;
          await installPrompt.prompt();
          setInstallPrompt(null);
        }}
      />

      {/* Main Responsive Studio Layout */}
      <main className="flex-1 flex flex-col lg:flex-row max-w-[1600px] w-full mx-auto overflow-hidden">
        {/* Left / Center Canvas Stage */}
        <CanvasStage
          mode={mode}
          images={images}
          activeImage={activeImage}
          activeImageEl={activeImageEl}
          beautifyConfig={beautifyConfig}
          codeConfig={codeConfig}
          onDetectedLanguage={(lang) =>
            setCodeConfig((prev) =>
              prev.detectedLanguage === lang ? prev : { ...prev, detectedLanguage: lang }
            )
          }
          onUploadFiles={handleUploadFiles}
          onSelectImage={setActiveImageId}
          onRemoveImage={handleRemoveImage}
          onLoadSampleChat={handleLoadSampleChat}
          onLoadSampleDoc={handleLoadSampleDoc}
          manualStyle={manualStyle}
          onManualStyleChange={setManualStyle}
          manualIntensity={manualIntensity}
          manualSolidColor={manualSolidColor}
          onAddManualMask={handleAddManualMask}
          onToggleMask={handleToggleMask}
          onDeleteMask={handleDeleteMask}
          onUndoMask={handleUndoMask}
          onRedoMask={handleRedoMask}
          onRunAutoScan={handleRunAutoScan}
          isScanning={isScanning}
          scanMessage={scanMessage}
          onSwitchToBeautify={() => setMode('beautify')}
          onExportAll={handleExportAll}
          isExporting={isExporting}
        />

        {/* Right Control Panel + Sticky Bottom Export Bar (Mobile fixed bottom / Desktop pinned bottom) */}
        <aside className="w-full lg:w-[360px] xl:w-[390px] shrink-0 border-t lg:border-t-0 lg:border-l border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col lg:h-[calc(100vh-3.5rem)]">
          <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 lg:p-5 pb-28 lg:pb-5">
            {mode === 'beautify' && (
              <BeautifyPanel
                config={beautifyConfig}
                onChange={(patch) => setBeautifyConfig((prev) => ({ ...prev, ...patch }))}
              />
            )}

            {mode === 'mask' && (
              <MaskPanel
                activeImage={activeImage}
                beautifyConfig={beautifyConfig}
                onBeautifyChange={(patch) => setBeautifyConfig((prev) => ({ ...prev, ...patch }))}
                isScanning={isScanning}
                scanMessage={scanMessage}
                manualStyle={manualStyle}
                manualIntensity={manualIntensity}
                manualSolidColor={manualSolidColor}
                onManualStyleChange={setManualStyle}
                onManualIntensityChange={setManualIntensity}
                onManualSolidColorChange={setManualSolidColor}
                onRunAutoScan={handleRunAutoScan}
                onToggleMask={handleToggleMask}
                onDeleteMask={handleDeleteMask}
                onSetAllAutoEnabled={(enabled) =>
                  updateActiveMasks((prev) =>
                    prev.map((m) => (m.source === 'auto' ? { ...m, enabled } : m))
                  )
                }
                onApplyStyleToAllAuto={(style) =>
                  updateActiveMasks((prev) =>
                    prev.map((m) => (m.source === 'auto' ? { ...m, style } : m))
                  )
                }
                onClearAutoMasks={() =>
                  updateActiveMasks((prev) => prev.filter((m) => m.source !== 'auto'))
                }
                onClearManualMasks={() =>
                  updateActiveMasks((prev) => prev.filter((m) => m.source !== 'manual'))
                }
                onUpdateWatermark={handleUpdateWatermark}
              />
            )}

            {mode === 'code' && (
              <CodePanel
                codeConfig={codeConfig}
                onCodeChange={(patch) => setCodeConfig((prev) => ({ ...prev, ...patch }))}
                beautifyConfig={beautifyConfig}
                onBeautifyChange={(patch) => setBeautifyConfig((prev) => ({ ...prev, ...patch }))}
              />
            )}
          </div>

          <StickyExportBar
            onCopy={() => requestExportAction('copy')}
            onExport={() => requestExportAction('download')}
            onExportAll={handleExportAll}
            imageCount={images.length}
            canExport={canExport}
            isExporting={isExporting}
            primaryLabel={mode === 'mask' ? '复核并导出' : '下载当前'}
            showBatchButton={mode !== 'code'}
          />
        </aside>
      </main>

      {/* Modals */}
      <PrivacyInfoModal open={privacyModalOpen} onClose={() => setPrivacyModalOpen(false)} />

      <ExportWarningModal
        open={exportWarning.open}
        uncoveredItems={exportWarning.uncovered}
        actionLabel={exportWarning.pendingAction === 'copy' ? '复制' : '导出'}
        onMaskAllAndProceed={handleMaskAllAndProceed}
        onProceedAnyway={async () => {
          const pending = exportWarning.pendingAction;
          setExportWarning({ open: false, uncovered: [], pendingAction: 'download' });
          await executeExportAction(pending);
        }}
        onCancel={() =>
          setExportWarning({ open: false, uncovered: [], pendingAction: 'download' })
        }
      />

      {/* Toast Notification (sits above mobile sticky export bar) */}
      {toast && (
        <div
          className={`fixed bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl shadow-lg text-xs sm:text-sm font-medium border backdrop-blur-md transition-all max-w-[92vw] text-center ${
            toast.type === 'success'
              ? 'bg-emerald-600/95 text-white border-emerald-500'
              : toast.type === 'error'
              ? 'bg-rose-600/95 text-white border-rose-500'
              : 'bg-slate-900/95 text-white border-slate-700'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
