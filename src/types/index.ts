export type AppMode = 'beautify' | 'mask' | 'code';

export type BackgroundType = 'gradient' | 'solid' | 'customGradient' | 'blur' | 'transparent';

export type AspectRatioId =
  | 'auto'
  | 'xhs_3_4'
  | 'douyin_9_16'
  | 'bilibili_16_9'
  | 'wechat_235_1'
  | 'moments_1_1';

export type TiltPresetId = 'none' | 'left' | 'right' | 'up' | 'dynamic';

export type FrameStyle = 'none' | 'macos' | 'minimal' | 'glass';

export type ExportFormat = 'png' | 'jpg';
export type ExportScale = 1 | 2 | 3;

export interface TitleBarConfig {
  enabled: boolean;
  text: string;
  subtitle: string;
  position: 'top' | 'bottom';
  fontFamily: 'sans' | 'serif' | 'rounded' | 'mono';
  color: string;
  fontSize: number;
  align: 'left' | 'center' | 'right';
}

export interface BeautifyConfig {
  backgroundType: BackgroundType;
  gradientId: string;
  solidColor: string;
  customGradientFrom: string;
  customGradientTo: string;
  customGradientAngle: number;
  blurBgRadius: number;
  padding: number; // 0 - 25 (% of shorter/base side)
  borderRadius: number; // 0 - 48 px
  shadowIntensity: number; // 0 - 100
  shadowOffsetY: number; // 0 - 48 px
  borderWidth: number; // 0 - 12 px
  borderColor: string;
  frameStyle: FrameStyle;
  tiltPreset: TiltPresetId;
  rotateX: number; // -25 to 25 deg
  rotateY: number; // -25 to 25 deg
  rotateZ: number; // -15 to 15 deg
  aspectRatio: AspectRatioId;
  titleBar: TitleBarConfig;
  exportFormat: ExportFormat;
  exportQuality: number; // 0.6 - 1.0
  exportScale: ExportScale;
}

export type MaskCategory =
  | 'phone'
  | 'idcard'
  | 'bankcard'
  | 'email'
  | 'username'
  | 'qrcode'
  | 'avatar'
  | 'nickname'
  | 'manual';

export type MaskStyle = 'mosaic' | 'blur' | 'solid';

export interface NormalizedRect {
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0..1
  h: number; // 0..1
}

export interface MaskItem {
  id: string;
  source: 'auto' | 'manual';
  category: MaskCategory;
  label: string;
  snippet?: string;
  rect: NormalizedRect;
  enabled: boolean;
  style: MaskStyle;
  intensity: number; // 1 - 100
  solidColor: string;
}

export interface WatermarkConfig {
  enabled: boolean;
  text: string;
  opacity: number; // 0.05 - 0.6
  fontSize: number; // 14 - 48
  angle: number; // -60 to 60
  spacing: number; // 120 - 360
  color: string;
}

export type CodeWindowStyle = 'macos' | 'windows' | 'none';

export interface CodeConfig {
  code: string;
  language: string; // 'auto' or hljs language id
  detectedLanguage: string;
  themeId: string;
  windowStyle: CodeWindowStyle;
  windowTitle: string;
  showLineNumbers: boolean;
  fontSize: number; // 12 - 24
  maxWidth: number; // 480 - 1080
}

export interface ImageItem {
  id: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
  masks: MaskItem[];
  undoStack: MaskItem[][];
  redoStack: MaskItem[][];
  autoScanned: boolean;
  watermark: WatermarkConfig;
}

export interface GradientPreset {
  id: string;
  name: string;
  angle: number;
  stops: { color: string; pos: number }[];
  css: string;
}

export interface AspectRatioPreset {
  id: AspectRatioId;
  name: string;
  badge: string;
  ratio: number | null; // width / height, null = auto
  description: string;
}

export interface CodeTheme {
  id: string;
  name: string;
  isDark: boolean;
  bg: string;
  headerBg: string;
  border: string;
  text: string;
  lineNumber: string;
  tokens: {
    keyword: string;
    string: string;
    number: string;
    comment: string;
    function: string;
    class: string;
    variable: string;
    operator: string;
    tag: string;
    attr: string;
    builtin: string;
    meta: string;
  };
}
