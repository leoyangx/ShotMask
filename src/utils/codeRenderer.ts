import hljs from 'highlight.js';
import type { CodeConfig, CodeTheme } from '../types';
import { CODE_LANGUAGES, CODE_THEMES } from '../constants/presets';
import { drawRoundedRectPath } from './maskRenderer';

const AUTO_DETECT_LANGUAGES = CODE_LANGUAGES.filter((l) => l.id !== 'auto').map((l) => l.id);

interface StyledSpan {
  text: string;
  color: string;
  italic?: boolean;
  bold?: boolean;
}

export interface CodeHighlightResult {
  detectedLanguage: string;
  lines: StyledSpan[][];
}

function resolveScopeColor(scope: string, theme: CodeTheme): { color: string; italic?: boolean; bold?: boolean } {
  const s = scope.replace(/^hljs-/, '');
  if (s.includes('comment') || s.includes('quote')) {
    return { color: theme.tokens.comment, italic: true };
  }
  if (s.includes('keyword') || s.includes('selector-tag') || s.includes('doctag')) {
    return { color: theme.tokens.keyword, bold: true };
  }
  if (s.includes('string') || s.includes('regexp') || s.includes('template-tag')) {
    return { color: theme.tokens.string };
  }
  if (s.includes('number') || s.includes('literal')) {
    return { color: theme.tokens.number };
  }
  if (s.includes('title.function') || s === 'function' || s.includes('title')) {
    return { color: theme.tokens.function };
  }
  if (s.includes('title.class') || s.includes('type') || s.includes('class')) {
    return { color: theme.tokens.class };
  }
  if (s.includes('built_in') || s.includes('builtin')) {
    return { color: theme.tokens.builtin };
  }
  if (s.includes('attr') || s.includes('property') || s.includes('attribute')) {
    return { color: theme.tokens.attr };
  }
  if (s.includes('tag') || s.includes('name')) {
    return { color: theme.tokens.tag };
  }
  if (s.includes('variable') || s.includes('params') || s.includes('symbol')) {
    return { color: theme.tokens.variable };
  }
  if (s.includes('operator') || s.includes('punctuation')) {
    return { color: theme.tokens.operator };
  }
  if (s.includes('meta')) {
    return { color: theme.tokens.meta };
  }
  return { color: theme.text };
}

/**
 * Highlights code with highlight.js and parses the resulting HTML into per-line styled spans
 * so we can render crisp, vector-quality text directly onto Canvas 2D.
 */
export function highlightCodeToLines(code: string, language: string, theme: CodeTheme): CodeHighlightResult {
  const safeCode = code || ' ';
  let html = '';
  let detectedLanguage = language;

  try {
    if (language === 'auto' || !hljs.getLanguage(language)) {
      const res = hljs.highlightAuto(safeCode, AUTO_DETECT_LANGUAGES);
      html = res.value;
      detectedLanguage = res.language || 'plaintext';
    } else {
      const res = hljs.highlight(safeCode, { language, ignoreIllegals: true });
      html = res.value;
      detectedLanguage = language;
    }
  } catch {
    detectedLanguage = 'plaintext';
    html = safeCode
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  // Parse HTML via lightweight DOMParser container
  const container = document.createElement('div');
  container.innerHTML = html;

  const lines: StyledSpan[][] = [[]];

  const pushText = (text: string, style: { color: string; italic?: boolean; bold?: boolean }) => {
    const parts = text.split('\n');
    for (let i = 0; i < parts.length; i++) {
      if (i > 0) lines.push([]);
      if (parts[i].length > 0) {
        lines[lines.length - 1].push({
          text: parts[i],
          color: style.color,
          italic: style.italic,
          bold: style.bold,
        });
      }
    }
  };

  const walk = (node: Node, inherited: { color: string; italic?: boolean; bold?: boolean }) => {
    if (node.nodeType === Node.TEXT_NODE) {
      pushText(node.textContent || '', inherited);
      return;
    }
    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as HTMLElement;
      const cls = el.className || '';
      const nextStyle = cls ? resolveScopeColor(cls, theme) : inherited;
      for (let i = 0; i < el.childNodes.length; i++) {
        walk(el.childNodes[i], nextStyle);
      }
    }
  };

  walk(container, { color: theme.text });

  return { detectedLanguage, lines };
}

/**
 * Renders the code window card onto a high-DPI offscreen canvas.
 */
export function renderCodeCardCanvas(
  config: CodeConfig,
  scale = 2
): { canvas: HTMLCanvasElement; detectedLanguage: string } {
  const theme = CODE_THEMES.find((t) => t.id === config.themeId) || CODE_THEMES[0];
  const { detectedLanguage, lines } = highlightCodeToLines(config.code, config.language, theme);

  const fontSize = config.fontSize;
  const lineHeight = Math.round(fontSize * 1.65);
  const padX = 24;
  const padY = 20;
  const headerHeight = config.windowStyle === 'none' ? 0 : 42;
  const gutterWidth = config.showLineNumbers
    ? Math.max(32, String(lines.length).length * (fontSize * 0.65) + 18)
    : 0;

  const monoFont = '"JetBrains Mono", "Fira Code", "Cascadia Code", SFMono-Regular, Consolas, Menlo, monospace';

  // Measure widest line
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d')!;
  mctx.font = `400 ${fontSize}px ${monoFont}`;

  let maxLineWidth = 320;
  for (const line of lines) {
    let w = 0;
    for (const span of line) {
      w += mctx.measureText(span.text).width;
    }
    if (w > maxLineWidth) maxLineWidth = w;
  }

  const cardWidth = Math.min(
    Math.max(440, Math.ceil(maxLineWidth + padX * 2 + gutterWidth + 16)),
    Math.max(480, config.maxWidth)
  );
  const cardHeight = Math.max(120, headerHeight + padY * 2 + lines.length * lineHeight);

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(cardWidth * scale);
  canvas.height = Math.round(cardHeight * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  // Card background
  drawRoundedRectPath(ctx, 0, 0, cardWidth, cardHeight, 12);
  ctx.fillStyle = theme.bg;
  ctx.fill();

  // Header chrome
  if (config.windowStyle !== 'none') {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, cardWidth, headerHeight);
    ctx.clip();
    ctx.fillStyle = theme.headerBg;
    ctx.fillRect(0, 0, cardWidth, headerHeight);
    ctx.restore();

    // Header divider
    ctx.fillStyle = theme.border;
    ctx.fillRect(0, headerHeight - 1, cardWidth, 1);

    if (config.windowStyle === 'macos') {
      const dots = ['#ff5f56', '#ffbd2e', '#27c93f'];
      dots.forEach((c, idx) => {
        ctx.beginPath();
        ctx.arc(20 + idx * 20, headerHeight / 2, 6, 0, Math.PI * 2);
        ctx.fillStyle = c;
        ctx.fill();
      });
    } else if (config.windowStyle === 'windows') {
      ctx.strokeStyle = theme.lineNumber;
      ctx.lineWidth = 1.5;
      const cy = headerHeight / 2;
      // Minimize
      ctx.beginPath();
      ctx.moveTo(cardWidth - 88, cy);
      ctx.lineTo(cardWidth - 76, cy);
      ctx.stroke();
      // Maximize
      ctx.strokeRect(cardWidth - 58, cy - 5, 10, 10);
      // Close
      ctx.beginPath();
      ctx.moveTo(cardWidth - 28, cy - 5);
      ctx.lineTo(cardWidth - 18, cy + 5);
      ctx.moveTo(cardWidth - 18, cy - 5);
      ctx.lineTo(cardWidth - 28, cy + 5);
      ctx.stroke();
    }

    // Window title
    const title = config.windowTitle.trim() || detectedLanguage;
    ctx.fillStyle = theme.lineNumber;
    ctx.font = `500 13px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif`;
    ctx.textAlign = config.windowStyle === 'macos' ? 'center' : 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, config.windowStyle === 'macos' ? cardWidth / 2 : 18, headerHeight / 2);

    // Language badge on right (for macOS)
    if (config.windowStyle === 'macos' && detectedLanguage) {
      ctx.fillStyle = theme.lineNumber;
      ctx.font = `500 11px ${monoFont}`;
      ctx.textAlign = 'right';
      ctx.fillText(detectedLanguage, cardWidth - 16, headerHeight / 2);
    }
  }

  // Code lines
  ctx.textBaseline = 'middle';
  const codeStartX = padX + gutterWidth;
  const codeStartY = headerHeight + padY + lineHeight / 2;

  lines.forEach((line, idx) => {
    const y = codeStartY + idx * lineHeight;

    if (config.showLineNumbers) {
      ctx.fillStyle = theme.lineNumber;
      ctx.font = `400 ${Math.max(11, fontSize - 1)}px ${monoFont}`;
      ctx.textAlign = 'right';
      ctx.fillText(String(idx + 1), padX + gutterWidth - 16, y);
    }

    let x = codeStartX;
    ctx.textAlign = 'left';
    for (const span of line) {
      const stylePrefix = `${span.italic ? 'italic ' : ''}${span.bold ? '600 ' : '400 '}`;
      ctx.font = `${stylePrefix}${fontSize}px ${monoFont}`;
      ctx.fillStyle = span.color;
      ctx.fillText(span.text, x, y);
      x += ctx.measureText(span.text).width;
    }
  });

  // Subtle inner border
  drawRoundedRectPath(ctx, 0.5, 0.5, cardWidth - 1, cardHeight - 1, 12);
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.stroke();

  return { canvas, detectedLanguage };
}
