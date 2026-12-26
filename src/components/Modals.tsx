import React from 'react';
import { ShieldAlert, ShieldCheck, WifiOff, X, CheckCircle2, AlertTriangle } from 'lucide-react';
import type { MaskItem } from '../types';
import { MASK_CATEGORY_META } from '../constants/presets';

interface PrivacyInfoModalProps {
  open: boolean;
  onClose: () => void;
}

export const PrivacyInfoModal: React.FC<PrivacyInfoModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-base">
            <ShieldCheck className="w-5 h-5 text-emerald-500" />
            纯本地处理与断网验证说明
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-emerald-900 dark:text-emerald-200">
            <div className="font-semibold mb-1 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              图片绝不离开你的浏览器
            </div>
            <p className="text-xs opacity-90">
              「不上传截图」是纯静态前端工具，无任何后端服务器、无图片上传接口、无第三方统计追踪脚本。截图美化、本地 OCR 识别、二维码检测、马赛克打码与 EXIF 清除全部在你的设备内存里完成。
            </p>
          </div>

          <div>
            <h4 className="font-semibold text-slate-900 dark:text-slate-100 mb-2 flex items-center gap-1.5">
              <WifiOff className="w-4 h-4 text-indigo-500" />
              如何自行验证「真正断网可用」？
            </h4>
            <ol className="list-decimal list-inside space-y-1.5 text-xs sm:text-sm">
              <li>打开本页面后，直接关闭 Wi-Fi / 拔掉网线 / 开启手机飞行模式。</li>
              <li>拖入或选择一张含手机号、身份证或二维码的本地截图。</li>
              <li>点击「一键自动识别打码」、调整小红书 3:4 渐变美化并导出。</li>
              <li>也可按 <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-xs">F12</code> 打开开发者工具 → Network（网络）面板，全程无任何图片上传请求。</li>
            </ol>
          </div>

          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 text-amber-900 dark:text-amber-200 text-xs">
            <strong>隐私打码提示：</strong>自动识别（本地 OCR + 规则 + 二维码扫描）为辅助检查，复杂字体、倾斜或低清截图可能存在漏检，<strong>导出前请务必人工复核</strong>。导出图片会自动清除 EXIF 拍摄与定位元数据。
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition"
          >
            我知道了
          </button>
        </div>
      </div>
    </div>
  );
};

interface ExportWarningModalProps {
  open: boolean;
  uncoveredItems: MaskItem[];
  onMaskAllAndProceed: () => void;
  onProceedAnyway: () => void;
  onCancel: () => void;
  actionLabel: string; // '导出' | '复制'
}

export const ExportWarningModal: React.FC<ExportWarningModalProps> = ({
  open,
  uncoveredItems,
  onMaskAllAndProceed,
  onProceedAnyway,
  onCancel,
  actionLabel,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2.5 text-amber-600 dark:text-amber-400">
          <ShieldAlert className="w-5 h-5 shrink-0" />
          <h3 className="font-bold text-base">导出前二次扫描提醒</h3>
        </div>

        <div className="p-5 space-y-3 text-sm">
          <p className="text-slate-700 dark:text-slate-300">
            本地二次扫描发现以下 <strong className="text-rose-600 dark:text-rose-400">{uncoveredItems.length} 处</strong> 疑似敏感信息尚未遮盖：
          </p>

          <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
            {uncoveredItems.map((item) => {
              const meta = MASK_CATEGORY_META[item.category];
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900/50 text-xs"
                >
                  <span className="font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {meta.label}
                  </span>
                  <span className="font-mono text-slate-600 dark:text-slate-400">
                    {item.snippet || '未遮盖区域'}
                  </span>
                </div>
              );
            })}
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            自动识别为辅助检查，导出前请复核。建议一键遮盖后再{actionLabel}。
          </p>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-2 justify-end">
          <button
            onClick={onCancel}
            className="px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
          >
            返回复核
          </button>
          <button
            onClick={onProceedAnyway}
            className="px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            忽略风险继续{actionLabel}
          </button>
          <button
            onClick={onMaskAllAndProceed}
            className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition"
          >
            一键遮盖并{actionLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
