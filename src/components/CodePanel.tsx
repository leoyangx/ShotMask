import React from 'react';
import type { BeautifyConfig, CodeConfig, CodeWindowStyle } from '../types';
import { CODE_LANGUAGES, CODE_THEMES } from '../constants/presets';
import { BeautifyPanel, SliderRow } from './BeautifyPanel';

interface CodePanelProps {
  codeConfig: CodeConfig;
  onCodeChange: (patch: Partial<CodeConfig>) => void;
  beautifyConfig: BeautifyConfig;
  onBeautifyChange: (patch: Partial<BeautifyConfig>) => void;
  onExport: () => void;
  onCopy: () => void;
  isExporting: boolean;
}

export const CodePanel: React.FC<CodePanelProps> = ({
  codeConfig,
  onCodeChange,
  beautifyConfig,
  onBeautifyChange,
  onExport,
  onCopy,
  isExporting,
}) => {
  return (
    <div className="space-y-5 text-sm">
      {/* 1. Code Input & Language */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
            粘贴代码
          </h3>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
            识别语言: {codeConfig.detectedLanguage || 'plaintext'}
          </span>
        </div>

        <textarea
          value={codeConfig.code}
          onChange={(e) => onCodeChange({ code: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Tab') {
              e.preventDefault();
              const target = e.currentTarget;
              const start = target.selectionStart;
              const end = target.selectionEnd;
              const next = codeConfig.code.slice(0, start) + '  ' + codeConfig.code.slice(end);
              onCodeChange({ code: next });
              requestAnimationFrame(() => {
                target.selectionStart = target.selectionEnd = start + 2;
              });
            }
          }}
          rows={7}
          spellCheck={false}
          placeholder="在这里粘贴或输入任意代码，自动识别语言高亮…"
          className="w-full p-2.5 rounded-xl font-mono text-xs leading-relaxed bg-slate-900 text-slate-100 border border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-y"
        />

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[11px] text-slate-500 block mb-1">语言选择</label>
            <select
              value={codeConfig.language}
              onChange={(e) => onCodeChange({ language: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
            >
              {CODE_LANGUAGES.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] text-slate-500 block mb-1">窗口标题 / 文件名</label>
            <input
              type="text"
              value={codeConfig.windowTitle}
              onChange={(e) => onCodeChange({ windowTitle: e.target.value })}
              placeholder="example.ts"
              className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
            />
          </div>
        </div>
      </section>

      {/* 2. Highlight Themes (8 themes: 5 Dark + 3 Light) */}
      <section className="space-y-2">
        <h3 className="font-semibold text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
          语法高亮主题 ({CODE_THEMES.length}套)
        </h3>
        <div className="grid grid-cols-2 gap-1.5">
          {CODE_THEMES.map((t) => {
            const active = codeConfig.themeId === t.id;
            return (
              <button
                key={t.id}
                onClick={() => onCodeChange({ themeId: t.id })}
                className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-left transition ${
                  active
                    ? 'border-indigo-500 bg-indigo-50/80 dark:bg-indigo-950/50'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <span
                  className="w-5 h-5 rounded-md border shrink-0 flex items-center justify-center text-[9px] font-bold"
                  style={{ backgroundColor: t.bg, borderColor: t.border, color: t.tokens.keyword }}
                >
                  A
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{t.name}</div>
                  <div className="text-[10px] text-slate-400">{t.isDark ? '深色' : '浅色'}</div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Window Style & Typography */}
      <section className="space-y-3">
        <h3 className="font-semibold text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
          代码窗口样式
        </h3>
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: 'macos', label: 'macOS 红绿灯' },
              { id: 'windows', label: 'Windows' },
              { id: 'none', label: '无边框' },
            ] as { id: CodeWindowStyle; label: string }[]
          ).map((w) => (
            <button
              key={w.id}
              onClick={() => onCodeChange({ windowStyle: w.id })}
              className={`py-1.5 rounded-lg text-xs font-medium border transition ${
                codeConfig.windowStyle === w.id
                  ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              {w.label}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-600 dark:text-slate-400">显示行号</span>
          <input
            type="checkbox"
            checked={codeConfig.showLineNumbers}
            onChange={(e) => onCodeChange({ showLineNumbers: e.target.checked })}
            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
        </div>

        <SliderRow
          label="代码字号"
          value={codeConfig.fontSize}
          min={12}
          max={24}
          unit="px"
          onChange={(v) => onCodeChange({ fontSize: v })}
        />
        <SliderRow
          label="卡片最大宽度"
          value={codeConfig.maxWidth}
          min={480}
          max={1080}
          step={20}
          unit="px"
          onChange={(v) => onCodeChange({ maxWidth: v })}
        />
      </section>

      {/* 4. Shared Beautify & Export Controls */}
      <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
        <BeautifyPanel
          config={beautifyConfig}
          onChange={onBeautifyChange}
          onExport={onExport}
          onCopy={onCopy}
          canExport={codeConfig.code.trim().length > 0}
          isExporting={isExporting}
          hideFrameAndTitle={true}
        />
      </div>
    </div>
  );
};
