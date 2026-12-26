import React from 'react';
import {
  ScanSearch,
  AlertTriangle,
  Loader2,
  Trash2,
  Check,
  X,
  Download,
  Copy,
  ShieldCheck,
  Stamp,
  FolderDown,
} from 'lucide-react';
import type { ImageItem, MaskStyle, WatermarkConfig } from '../types';
import { MASK_CATEGORY_META } from '../constants/presets';
import { SliderRow } from './BeautifyPanel';

interface MaskPanelProps {
  activeImage: ImageItem | null;
  isScanning: boolean;
  scanMessage: string;
  manualStyle: MaskStyle;
  manualIntensity: number;
  manualSolidColor: string;
  onManualStyleChange: (style: MaskStyle) => void;
  onManualIntensityChange: (val: number) => void;
  onManualSolidColorChange: (col: string) => void;
  onRunAutoScan: () => void;
  onToggleMask: (id: string) => void;
  onDeleteMask: (id: string) => void;
  onSetAllAutoEnabled: (enabled: boolean) => void;
  onApplyStyleToAllAuto: (style: MaskStyle) => void;
  onClearAutoMasks: () => void;
  onClearManualMasks: () => void;
  onUpdateWatermark: (patch: Partial<WatermarkConfig>) => void;
  onExport: () => void;
  onExportAll: () => void;
  imageCount: number;
  onCopy: () => void;
  isExporting: boolean;
}

export const MaskPanel: React.FC<MaskPanelProps> = ({
  activeImage,
  isScanning,
  scanMessage,
  manualStyle,
  manualIntensity,
  manualSolidColor,
  onManualStyleChange,
  onManualIntensityChange,
  onManualSolidColorChange,
  onRunAutoScan,
  onToggleMask,
  onDeleteMask,
  onSetAllAutoEnabled,
  onApplyStyleToAllAuto,
  onClearAutoMasks,
  onClearManualMasks,
  onUpdateWatermark,
  onExport,
  onExportAll,
  imageCount,
  onCopy,
  isExporting,
}) => {
  const autoMasks = activeImage?.masks.filter((m) => m.source === 'auto') || [];
  const manualMasks = activeImage?.masks.filter((m) => m.source === 'manual') || [];
  const watermark = activeImage?.watermark;

  return (
    <div className="space-y-5 text-sm">
      {/* Required Disclaimer Banner */}
      <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-900/60 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-2">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
        <div>
          <div className="font-semibold">自动识别为辅助检查，导出前请复核</div>
          <div className="opacity-85 mt-0.5">
            本地 OCR + 二维码 + 聊天头像规则在浏览器离线运行，识别框可逐个取消或恢复。
          </div>
        </div>
      </div>

      {/* 1. One-Click Auto Privacy Scan */}
      <section className="space-y-2.5">
        <button
          onClick={onRunAutoScan}
          disabled={!activeImage || isScanning}
          className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm shadow-sm disabled:opacity-45 transition"
        >
          {isScanning ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{scanMessage || '本地识别中…'}</span>
            </>
          ) : (
            <>
              <ScanSearch className="w-4 h-4" />
              <span>一键自动识别敏感信息</span>
            </>
          )}
        </button>

        {activeImage && autoMasks.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                已识别 {autoMasks.length} 处（已遮盖 {autoMasks.filter((m) => m.enabled).length}）
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => onSetAllAutoEnabled(true)}
                  className="text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  全遮
                </button>
                <button
                  onClick={() => onSetAllAutoEnabled(false)}
                  className="text-slate-500 hover:underline"
                >
                  全取消
                </button>
                <button
                  onClick={onClearAutoMasks}
                  className="text-rose-500 hover:underline"
                >
                  清空框
                </button>
              </div>
            </div>

            {/* Batch style switcher for auto-detected boxes */}
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>自动框遮盖样式：</span>
              <div className="flex gap-1">
                {(['mosaic', 'blur', 'solid'] as MaskStyle[]).map((st) => (
                  <button
                    key={st}
                    onClick={() => onApplyStyleToAllAuto(st)}
                    className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-indigo-950 text-slate-700 dark:text-slate-300 transition"
                  >
                    {st === 'mosaic' ? '马赛克' : st === 'blur' ? '模糊' : '纯色'}
                  </button>
                ))}
              </div>
            </div>

            <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
              {autoMasks.map((m) => {
                const meta = MASK_CATEGORY_META[m.category];
                return (
                  <div
                    key={m.id}
                    onClick={() => onToggleMask(m.id)}
                    className={`flex items-center justify-between px-2.5 py-2 rounded-xl border cursor-pointer transition ${
                      m.enabled
                        ? 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                        : 'border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 opacity-65'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: meta.color }}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{meta.label}</div>
                        {m.snippet && (
                          <div className="text-[10px] font-mono text-slate-500 truncate">
                            {m.snippet}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          m.enabled
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {m.enabled ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
                        {m.enabled ? '已遮盖' : '已取消'}
                      </span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteMask(m.id);
                        }}
                        className="p-1 rounded-md text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                        title="移除此识别框"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeImage && activeImage.autoScanned && autoMasks.length === 0 && (
          <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500 text-center">
            未自动检测到明显敏感号码或二维码，如仍有隐私区域请在图上手动框选。
          </div>
        )}
      </section>

      {/* 2. Manual Masking Settings */}
      <section className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
            手动框选打码 ({manualMasks.length})
          </h3>
          {manualMasks.length > 0 && (
            <button
              onClick={onClearManualMasks}
              className="text-[11px] text-rose-500 hover:underline flex items-center gap-0.5"
            >
              <Trash2 className="w-3 h-3" />
              清空手动
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: 'mosaic', label: '马赛克' },
              { id: 'blur', label: '高斯模糊' },
              { id: 'solid', label: '纯色遮盖' },
            ] as { id: MaskStyle; label: string }[]
          ).map((m) => (
            <button
              key={m.id}
              onClick={() => onManualStyleChange(m.id)}
              className={`py-2 rounded-xl text-xs font-semibold border transition ${
                manualStyle === m.id
                  ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {manualStyle !== 'solid' ? (
          <SliderRow
            label={manualStyle === 'mosaic' ? '马赛克颗粒强度' : '高斯模糊强度'}
            value={manualIntensity}
            min={10}
            max={100}
            unit="%"
            onChange={onManualIntensityChange}
          />
        ) : (
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-600 dark:text-slate-400">遮盖颜色</span>
            <div className="flex items-center gap-1.5">
              {['#0f172a', '#ffffff', '#64748b', '#ef4444', '#6366f1'].map((c) => (
                <button
                  key={c}
                  onClick={() => onManualSolidColorChange(c)}
                  className={`w-6 h-6 rounded-md border border-slate-300 dark:border-slate-700 ${
                    manualSolidColor === c ? 'ring-2 ring-indigo-500' : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
              <input
                type="color"
                value={manualSolidColor}
                onChange={(e) => onManualSolidColorChange(e.target.value)}
                className="w-6 h-6 rounded cursor-pointer bg-transparent"
              />
            </div>
          </div>
        )}

        {manualMasks.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {manualMasks.map((m, i) => (
              <span
                key={m.id}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]"
              >
                <span>
                  #{i + 1} {m.style === 'mosaic' ? '马赛克' : m.style === 'blur' ? '模糊' : '纯色'}
                </span>
                <button
                  onClick={() => onDeleteMask(m.id)}
                  className="text-slate-400 hover:text-rose-500"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </section>

      {/* 3. Document Anti-Theft Diagonal Watermark */}
      {watermark && (
        <section className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Stamp className="w-3.5 h-3.5" />
              证件防盗用斜纹水印
            </h3>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs">
              <input
                type="checkbox"
                checked={watermark.enabled}
                onChange={(e) => onUpdateWatermark({ enabled: e.target.checked })}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>开启</span>
            </label>
          </div>

          {watermark.enabled && (
            <div className="space-y-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800">
              <input
                type="text"
                value={watermark.text}
                onChange={(e) => onUpdateWatermark({ text: e.target.value })}
                placeholder="如：仅供办理租房使用，他用无效"
                className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <SliderRow
                label="透明度"
                value={Math.round(watermark.opacity * 100)}
                min={5}
                max={60}
                unit="%"
                onChange={(v) => onUpdateWatermark({ opacity: v / 100 })}
              />
              <SliderRow
                label="字号"
                value={watermark.fontSize}
                min={14}
                max={42}
                unit="px"
                onChange={(v) => onUpdateWatermark({ fontSize: v })}
              />
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-400">水印颜色</span>
                <input
                  type="color"
                  value={watermark.color}
                  onChange={(e) => onUpdateWatermark({ color: e.target.value })}
                  className="w-7 h-6 rounded cursor-pointer bg-transparent"
                />
              </div>
            </div>
          )}
        </section>
      )}

      {/* 4. Export Bar */}
      <section className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={onCopy}
            disabled={!activeImage || isExporting}
            className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition"
          >
            <Copy className="w-4 h-4" />
            复制图片
          </button>
          <button
            onClick={onExport}
            disabled={!activeImage || isExporting}
            className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm disabled:opacity-40 transition"
          >
            <Download className="w-4 h-4" />
            {isExporting ? '导出中…' : '复核并导出'}
          </button>
        </div>

        {imageCount > 1 && (
          <button
            onClick={onExportAll}
            disabled={isExporting}
            className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:hover:bg-indigo-950 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/60 disabled:opacity-40 transition"
          >
            <FolderDown className="w-4 h-4" />
            {isExporting ? '正在打包全部…' : `打包下载全部 (${imageCount}张 .zip)`}
          </button>
        )}
        <div className="flex items-center justify-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>导出前自动二次扫描漏检 · 自动清除 EXIF</span>
        </div>
      </section>
    </div>
  );
};
