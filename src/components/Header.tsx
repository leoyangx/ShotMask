import React from 'react';
import {
  Sparkles,
  ShieldCheck,
  Code2,
  Lock,
  Sun,
  Moon,
  Monitor,
  Download,
  Copy,
  Smartphone,
  WifiOff,
} from 'lucide-react';
import type { AppMode } from '../types';

export type ThemePreference = 'system' | 'light' | 'dark';

interface HeaderProps {
  mode: AppMode;
  onModeChange: (mode: AppMode) => void;
  themePref: ThemePreference;
  onCycleTheme: () => void;
  onOpenPrivacyModal: () => void;
  onExport: () => void;
  onCopy: () => void;
  canExport: boolean;
  isExporting: boolean;
  isOffline: boolean;
  canInstallPWA: boolean;
  onInstallPWA: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  mode,
  onModeChange,
  themePref,
  onCycleTheme,
  onOpenPrivacyModal,
  onExport,
  onCopy,
  canExport,
  isExporting,
  isOffline,
  canInstallPWA,
  onInstallPWA,
}) => {
  const tabs: { id: AppMode; label: string; icon: React.ReactNode }[] = [
    { id: 'beautify', label: '截图美化', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'mask', label: '隐私打码', icon: <ShieldCheck className="w-4 h-4" /> },
    { id: 'code', label: '代码截图', icon: <Code2 className="w-4 h-4" /> },
  ];

  const themeIcon =
    themePref === 'dark' ? (
      <Moon className="w-4 h-4" />
    ) : themePref === 'light' ? (
      <Sun className="w-4 h-4" />
    ) : (
      <Monitor className="w-4 h-4" />
    );

  const themeTitle =
    themePref === 'dark' ? '深色模式' : themePref === 'light' ? '浅色模式' : '跟随系统主题';

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md">
      <div className="max-w-[1600px] mx-auto px-3 sm:px-5 h-14 flex items-center justify-between gap-2">
        {/* Brand + Privacy Badge */}
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="./icon-192.png"
            alt="不上传截图"
            className="w-8 h-8 rounded-xl shadow-sm shrink-0 object-cover"
          />
          <div className="flex flex-col leading-tight min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-sm sm:text-base tracking-tight truncate">
                不上传截图
              </span>
              <span className="hidden lg:inline text-[11px] font-medium text-slate-400 dark:text-slate-500">
                ShotMask
              </span>
            </div>
            <button
              onClick={onOpenPrivacyModal}
              className="flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 hover:underline text-left truncate"
              title="点击查看本地处理与断网验证说明"
            >
              <Lock className="w-3 h-3 shrink-0" />
              <span className="truncate">图片不离开你的浏览器</span>
            </button>
          </div>
          {isOffline && (
            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
              <WifiOff className="w-3 h-3" />
              离线可用
            </span>
          )}
        </div>

        {/* Desktop Mode Switcher */}
        <nav className="hidden md:flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
          {tabs.map((tab) => {
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => onModeChange(tab.id)}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-medium transition-all ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {canInstallPWA && (
            <button
              onClick={onInstallPWA}
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300 transition"
              title="安装为桌面/手机离线应用"
            >
              <Smartphone className="w-3.5 h-3.5" />
              安装PWA
            </button>
          )}

          <button
            onClick={onCycleTheme}
            className="p-2 rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            title={themeTitle}
            aria-label={themeTitle}
          >
            {themeIcon}
          </button>

          <button
            onClick={onCopy}
            disabled={!canExport || isExporting}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition"
            title="复制图片到剪贴板"
          >
            <Copy className="w-3.5 h-3.5" />
            复制
          </button>

          <button
            onClick={onExport}
            disabled={!canExport || isExporting}
            className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 rounded-lg text-xs sm:text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm disabled:opacity-40 disabled:cursor-not-allowed transition"
          >
            <Download className="w-3.5 h-3.5" />
            {isExporting ? '导出中…' : '导出'}
          </button>
        </div>
      </div>

      {/* Mobile Mode Switcher */}
      <div className="md:hidden border-t border-slate-200/70 dark:border-slate-800 px-3 py-1.5 flex items-center gap-1 bg-slate-50/80 dark:bg-slate-900/80">
        {tabs.map((tab) => {
          const active = mode === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => onModeChange(tab.id)}
              className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                active
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800'
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          );
        })}
      </div>
    </header>
  );
};
