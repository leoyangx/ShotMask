import React from 'react';
import type {
  AspectRatioId,
  BackgroundType,
  BeautifyConfig,
  FrameStyle,
} from '../types';
import {
  ASPECT_RATIO_PRESETS,
  GRADIENT_PRESETS,
  SOLID_SWATCHES,
  TILT_PRESETS,
} from '../constants/presets';
import { AdvancedAccordion, ExportOptionsBlock } from './PanelChrome';

interface BeautifyPanelProps {
  config: BeautifyConfig;
  onChange: (patch: Partial<BeautifyConfig>) => void;
  hideFrameAndTitle?: boolean;
}

export const BackgroundPickerSection: React.FC<{
  config: BeautifyConfig;
  onChange: (patch: Partial<BeautifyConfig>) => void;
}> = ({ config, onChange }) => {
  const bgTabs: { id: BackgroundType; label: string }[] = [
    { id: 'gradient', label: '渐变' },
    { id: 'solid', label: '纯色' },
    { id: 'customGradient', label: '自定义' },
    { id: 'blur', label: '原图模糊' },
    { id: 'transparent', label: '透明' },
  ];

  return (
    <section>
      <h3 className="font-semibold text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
        背景风格
      </h3>
      <div className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 mb-2.5">
        {bgTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onChange({ backgroundType: t.id })}
            className={`py-1.5 rounded-lg text-[11px] font-medium transition ${
              config.backgroundType === t.id
                ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {config.backgroundType === 'gradient' && (
        <div className="grid grid-cols-4 sm:grid-cols-8 lg:grid-cols-4 gap-1.5 sm:gap-2">
          {GRADIENT_PRESETS.map((g) => {
            const active = config.gradientId === g.id;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => onChange({ gradientId: g.id })}
                className={`group relative h-8 sm:h-9 rounded-xl transition-transform hover:scale-[1.03] ${
                  active ? 'ring-2 ring-indigo-600 ring-offset-2 dark:ring-offset-slate-900' : ''
                }`}
                style={{ background: g.css }}
                title={g.name}
              >
                <span className="sr-only">{g.name}</span>
              </button>
            );
          })}
        </div>
      )}

      {config.backgroundType === 'solid' && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-7 gap-2">
            {SOLID_SWATCHES.map((col) => (
              <button
                key={col}
                type="button"
                onClick={() => onChange({ solidColor: col })}
                className={`h-8 rounded-lg border border-slate-300/70 dark:border-slate-700 ${
                  config.solidColor === col
                    ? 'ring-2 ring-indigo-600 ring-offset-1 dark:ring-offset-slate-900'
                    : ''
                }`}
                style={{ backgroundColor: col }}
              />
            ))}
          </div>
          <label className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
            <span>自定义纯色</span>
            <input
              type="color"
              value={config.solidColor}
              onChange={(e) => onChange({ solidColor: e.target.value })}
              className="w-8 h-7 rounded cursor-pointer border-0 bg-transparent"
            />
          </label>
        </div>
      )}

      {config.backgroundType === 'customGradient' && (
        <div className="space-y-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800">
          <div className="flex items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs">
              <span>起色</span>
              <input
                type="color"
                value={config.customGradientFrom}
                onChange={(e) => onChange({ customGradientFrom: e.target.value })}
                className="w-8 h-7 rounded cursor-pointer bg-transparent"
              />
            </label>
            <label className="flex items-center gap-2 text-xs">
              <span>终色</span>
              <input
                type="color"
                value={config.customGradientTo}
                onChange={(e) => onChange({ customGradientTo: e.target.value })}
                className="w-8 h-7 rounded cursor-pointer bg-transparent"
              />
            </label>
          </div>
          <SliderRow
            label="渐变角度"
            value={config.customGradientAngle}
            min={0}
            max={360}
            unit="°"
            onChange={(v) => onChange({ customGradientAngle: v })}
          />
        </div>
      )}

      {config.backgroundType === 'blur' && (
        <SliderRow
          label="背景模糊度"
          value={config.blurBgRadius}
          min={8}
          max={60}
          unit="px"
          onChange={(v) => onChange({ blurBgRadius: v })}
        />
      )}

      {config.backgroundType === 'transparent' && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          背景为透明（建议在高级设置中选择 PNG 格式导出以保留透明通道）。
        </p>
      )}
    </section>
  );
};

export const BeautifyPanel: React.FC<BeautifyPanelProps> = ({
  config,
  onChange,
  hideFrameAndTitle = false,
}) => {
  return (
    <div className="space-y-4 text-sm">
      {/* 1. Core Above-the-Fold: Platform Aspect Ratios */}
      <section>
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-semibold text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
            中文平台尺寸预设
          </h3>
          <span className="text-[11px] text-slate-400">一键套版</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {ASPECT_RATIO_PRESETS.map((p) => {
            const active = config.aspectRatio === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onChange({ aspectRatio: p.id as AspectRatioId })}
                className={`px-2 py-1.5 sm:py-2 rounded-xl border text-left transition ${
                  active
                    ? 'border-indigo-500 bg-indigo-50/80 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="font-semibold text-xs leading-tight">{p.name}</div>
                <div className="text-[10px] opacity-70 font-mono mt-0.5">{p.badge}</div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Core Above-the-Fold: Background Style */}
      <BackgroundPickerSection config={config} onChange={onChange} />

      {/* 3. Collapsed Advanced Settings (Default Closed) */}
      <AdvancedAccordion
        title="高级设置"
        summary={`留白/圆角/阴影/3D/标题 · ${config.exportFormat.toUpperCase()} ${config.exportScale}x`}
      >
        {/* Canvas Layout, Radius, Shadow, Frame */}
        <section className="space-y-3">
          <h4 className="font-semibold text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
            画布与质感
          </h4>
          <SliderRow
            label="留白比例"
            value={config.padding}
            min={0}
            max={25}
            unit="%"
            onChange={(v) => onChange({ padding: v })}
          />
          <SliderRow
            label="圆角大小"
            value={config.borderRadius}
            min={0}
            max={48}
            unit="px"
            onChange={(v) => onChange({ borderRadius: v })}
          />
          <SliderRow
            label="阴影强度"
            value={config.shadowIntensity}
            min={0}
            max={100}
            unit="%"
            onChange={(v) => onChange({ shadowIntensity: v })}
          />
          <SliderRow
            label="阴影纵向偏移"
            value={config.shadowOffsetY}
            min={0}
            max={48}
            unit="px"
            onChange={(v) => onChange({ shadowOffsetY: v })}
          />

          {!hideFrameAndTitle && (
            <>
              <SliderRow
                label="描边宽度"
                value={config.borderWidth}
                min={0}
                max={12}
                unit="px"
                onChange={(v) => onChange({ borderWidth: v })}
              />
              <div>
                <div className="text-xs text-slate-600 dark:text-slate-400 mb-1.5">边框外壳</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'none', label: '无边框' },
                      { id: 'macos', label: 'macOS 窗口' },
                      { id: 'glass', label: '毛玻璃边' },
                    ] as { id: FrameStyle; label: string }[]
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onChange({ frameStyle: f.id })}
                      className={`py-1.5 rounded-lg text-xs font-medium border transition ${
                        config.frameStyle === f.id
                          ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </section>

        {/* 3D Perspective Tilt */}
        <section className="space-y-2.5 pt-3 border-t border-slate-200/70 dark:border-slate-800">
          <h4 className="font-semibold text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
            3D 倾斜透视
          </h4>
          <div className="grid grid-cols-5 gap-1">
            {TILT_PRESETS.map((t) => {
              const active = config.tiltPreset === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() =>
                    onChange({
                      tiltPreset: t.id,
                      rotateX: t.rx,
                      rotateY: t.ry,
                      rotateZ: t.rz,
                    })
                  }
                  className={`py-1.5 rounded-lg text-[11px] font-medium border transition ${
                    active
                      ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                  }`}
                >
                  {t.name}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-3 pt-1">
            <SliderRow
              label="左右倾角 Y"
              value={config.rotateY}
              min={-25}
              max={25}
              unit="°"
              onChange={(v) => onChange({ rotateY: v, tiltPreset: 'dynamic' })}
            />
            <SliderRow
              label="上下倾角 X"
              value={config.rotateX}
              min={-25}
              max={25}
              unit="°"
              onChange={(v) => onChange({ rotateX: v, tiltPreset: 'dynamic' })}
            />
          </div>
        </section>

        {/* Title Bar / Text Watermark */}
        {!hideFrameAndTitle && (
          <section className="space-y-2.5 pt-3 border-t border-slate-200/70 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h4 className="font-semibold text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                标题条 / 文字水印
              </h4>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={config.titleBar.enabled}
                  onChange={(e) =>
                    onChange({ titleBar: { ...config.titleBar, enabled: e.target.checked } })
                  }
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>开启</span>
              </label>
            </div>

            {config.titleBar.enabled && (
              <div className="space-y-2.5 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
                <input
                  type="text"
                  value={config.titleBar.text}
                  onChange={(e) =>
                    onChange({ titleBar: { ...config.titleBar, text: e.target.value } })
                  }
                  placeholder="输入封面标题文字…"
                  className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <div className="grid grid-cols-3 gap-1.5 text-xs">
                  <select
                    value={config.titleBar.position}
                    onChange={(e) =>
                      onChange({
                        titleBar: {
                          ...config.titleBar,
                          position: e.target.value as 'top' | 'bottom',
                        },
                      })
                    }
                    className="px-2 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                  >
                    <option value="top">顶部</option>
                    <option value="bottom">底部</option>
                  </select>
                  <select
                    value={config.titleBar.fontFamily}
                    onChange={(e) =>
                      onChange({
                        titleBar: {
                          ...config.titleBar,
                          fontFamily: e.target.value as BeautifyConfig['titleBar']['fontFamily'],
                        },
                      })
                    }
                    className="px-2 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                  >
                    <option value="sans">黑体</option>
                    <option value="serif">宋体</option>
                    <option value="rounded">圆体</option>
                    <option value="mono">等宽</option>
                  </select>
                  <div className="flex items-center justify-end gap-1.5">
                    <span className="text-[11px] text-slate-500">颜色</span>
                    <input
                      type="color"
                      value={config.titleBar.color}
                      onChange={(e) =>
                        onChange({ titleBar: { ...config.titleBar, color: e.target.value } })
                      }
                      className="w-7 h-7 rounded cursor-pointer bg-transparent"
                    />
                  </div>
                </div>
                <SliderRow
                  label="字号"
                  value={config.titleBar.fontSize}
                  min={16}
                  max={54}
                  unit="px"
                  onChange={(v) => onChange({ titleBar: { ...config.titleBar, fontSize: v } })}
                />
              </div>
            )}
          </section>
        )}

        {/* Export Format & Resolution */}
        <section className="pt-3 border-t border-slate-200/70 dark:border-slate-800 space-y-2">
          <h4 className="font-semibold text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
            导出格式与分辨率
          </h4>
          <ExportOptionsBlock config={config} onChange={onChange} />
        </section>
      </AdvancedAccordion>
    </div>
  );
};

export const SliderRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, step = 1, unit = '', onChange }) => (
  <div>
    <div className="flex items-center justify-between text-xs mb-1">
      <span className="text-slate-600 dark:text-slate-400">{label}</span>
      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
        {value}
        {unit}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg cursor-pointer"
    />
  </div>
);
