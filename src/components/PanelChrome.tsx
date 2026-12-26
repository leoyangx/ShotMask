import React, { useState } from 'react';
import { ChevronDown, SlidersHorizontal, Download, Copy, FolderDown, ShieldCheck } from 'lucide-react';
import type { BeautifyConfig, ExportFormat, ExportScale } from '../types';

interface AdvancedAccordionProps {
  title?: string;
  summary?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

export const AdvancedAccordion: React.FC<AdvancedAccordionProps> = ({
  title = '高级设置',
  summary,
  defaultOpen = false,
  children,
}) => {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition"
      >
        <div className="flex items-center gap-2 min-w-0">
          <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 shrink-0">
            {title}
          </span>
          {!open && summary && (
            <span className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
              {summary}
            </span>
          )}
        </div>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>
      {open && (
        <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-4">
          {children}
        </div>
      )}
    </div>
  );
};

interface ExportOptionsBlockProps {
  config: BeautifyConfig;
  onChange: (patch: Partial<BeautifyConfig>) => void;
}

export const ExportOptionsBlock: React.FC<ExportOptionsBlockProps> = ({ config, onChange }) => (
  <div className="grid grid-cols-2 gap-2">
    <div>
      <div className="text-[11px] text-slate-500 mb-1">导出格式</div>
      <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
        {(['png', 'jpg'] as ExportFormat[]).map((fmt) => (
          <button
            key={fmt}
            type="button"
            onClick={() => onChange({ exportFormat: fmt })}
            className={`py-1 rounded-md text-xs font-semibold uppercase transition ${
              config.exportFormat === fmt
                ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                : 'text-slate-500'
            }`}
          >
            {fmt}
          </button>
        ))}
      </div>
    </div>

    <div>
      <div className="text-[11px] text-slate-500 mb-1">分辨率倍率</div>
      <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
        {([1, 2, 3] as ExportScale[]).map((sc) => (
          <button
            key={sc}
            type="button"
            onClick={() => onChange({ exportScale: sc })}
            className={`py-1 rounded-md text-xs font-semibold transition ${
              config.exportScale === sc
                ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                : 'text-slate-500'
            }`}
          >
            {sc}x
          </button>
        ))}
      </div>
    </div>
  </div>
);

interface StickyExportBarProps {
  onCopy: () => void;
  onExport: () => void;
  onExportAll?: () => void;
  imageCount: number;
  canExport: boolean;
  isExporting: boolean;
  primaryLabel: string;
  showBatchButton: boolean;
}

export const StickyExportBar: React.FC<StickyExportBarProps> = ({
  onCopy,
  onExport,
  onExportAll,
  imageCount,
  canExport,
  isExporting,
  primaryLabel,
  showBatchButton,
}) => {
  const hasBatch = showBatchButton && onExportAll && imageCount > 1;

  return (
    <div
      className="fixed bottom-0 inset-x-0 z-30 lg:static lg:z-auto shrink-0 border-t border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-3.5 sm:px-4 pt-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] lg:py-3 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] lg:shadow-none"
      data-sticky-export-bar="true"
    >
      <div className={`grid gap-2 ${hasBatch ? 'grid-cols-3' : 'grid-cols-2'}`}>
        <button
          type="button"
          onClick={onCopy}
          disabled={!canExport || isExporting}
          className="flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs sm:text-sm font-semibold border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition"
        >
          <Copy className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          <span className="truncate">复制图片</span>
        </button>

        <button
          type="button"
          onClick={onExport}
          disabled={!canExport || isExporting}
          className="flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs sm:text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm disabled:opacity-40 transition"
        >
          <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          <span className="truncate">{isExporting ? '导出中…' : primaryLabel}</span>
        </button>

        {hasBatch && (
          <button
            type="button"
            onClick={onExportAll}
            disabled={isExporting}
            className="flex items-center justify-center gap-1 py-2.5 px-2 rounded-xl text-xs sm:text-sm font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:hover:bg-indigo-950 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/60 disabled:opacity-40 transition"
          >
            <FolderDown className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="truncate">全部({imageCount})</span>
          </button>
        )}
      </div>

      <div className="mt-1.5 flex items-center justify-center gap-1 text-[10px] sm:text-[11px] text-emerald-600 dark:text-emerald-400">
        <ShieldCheck className="w-3 h-3 shrink-0" />
        <span>纯本地渲染 · 导出自动清除 EXIF 元数据</span>
      </div>
    </div>
  );
};
