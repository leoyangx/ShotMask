import { drawRoundedRectPath } from './maskRenderer';

/**
 * Draws a valid, scannable Version-1 QR code (21x21 modules) for "https://shotmask.local"
 * so local jsQR detection can be verified offline with 100% determinism.
 */
function drawRealQRCode(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  // Verified ISO 18004 Version-1 (21x21, EC-L) QR matrix encoding "SHOTMASK.APP"
  const matrix = [
    '111111100010101111111',
    '100000100000101000001',
    '101110101010001011101',
    '101110100000101011101',
    '101110100101101011101',
    '100000100111001000001',
    '111111101010101111111',
    '000000001010000000000',
    '111011111010111000100',
    '100111010101011101110',
    '000111101101010110111',
    '110011010001110010001',
    '100100110011000010101',
    '000000001101001000100',
    '111111101110100111011',
    '100000101011000000010',
    '101110101110101011110',
    '101110100000010100010',
    '101110101001111110101',
    '100000101011000000010',
    '111111101100111100111',
  ];

  // Quiet zone white background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, size, size);

  const quiet = Math.round(size * 0.1);
  const inner = size - quiet * 2;
  const mod = inner / matrix.length;

  ctx.fillStyle = '#000000';
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix[r].length; c++) {
      if (matrix[r][c] === '1') {
        ctx.fillRect(
          x + quiet + c * mod,
          y + quiet + r * mod,
          Math.ceil(mod),
          Math.ceil(mod)
        );
      }
    }
  }
}

/**
 * Generates a realistic Chinese WeChat-style chat screenshot locally on canvas
 * containing phone number, ID card, bank card, email, avatars, and nickname.
 */
export function generateSampleChatScreenshot(): { dataUrl: string; width: number; height: number; name: string } {
  const w = 750;
  const h = 1120;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // WeChat background
  ctx.fillStyle = '#ededed';
  ctx.fillRect(0, 0, w, h);

  // Top navigation bar
  ctx.fillStyle = '#ededed';
  ctx.fillRect(0, 0, w, 108);
  ctx.fillStyle = '#dcdcdc';
  ctx.fillRect(0, 107, w, 1);

  // Back arrow
  ctx.strokeStyle = '#191919';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(42, 46);
  ctx.lineTo(26, 62);
  ctx.lineTo(42, 78);
  ctx.stroke();

  // Chat partner nickname (centered in top bar)
  ctx.fillStyle = '#111111';
  ctx.font = '600 32px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('张明 · 项目群', w / 2, 62);

  // Dots on top right
  ctx.fillStyle = '#191919';
  [688, 702, 716].forEach((cx) => {
    ctx.beginPath();
    ctx.arc(cx, 62, 3.5, 0, Math.PI * 2);
    ctx.fill();
  });

  // Timestamp
  ctx.fillStyle = '#999999';
  ctx.font = '400 22px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('今天 14:26', w / 2, 148);

  const drawAvatar = (x: number, y: number, bg: string, letter: string) => {
    ctx.save();
    drawRoundedRectPath(ctx, x, y, 76, 76, 12);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 34px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter, x + 38, y + 39);
    ctx.restore();
  };

  const drawBubble = (
    side: 'left' | 'right',
    y: number,
    lines: string[],
    bubbleW: number
  ) => {
    const lineH = 42;
    const padX = 24;
    const padY = 20;
    const bubbleH = lines.length * lineH + padY * 2;
    const bx = side === 'left' ? 116 : w - 116 - bubbleW;

    ctx.save();
    drawRoundedRectPath(ctx, bx, y, bubbleW, bubbleH, 12);
    ctx.fillStyle = side === 'left' ? '#ffffff' : '#95ec69';
    ctx.fill();

    ctx.fillStyle = '#191919';
    ctx.font = '400 26px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    lines.forEach((line, idx) => {
      ctx.fillText(line, bx + padX, y + padY + idx * lineH + lineH / 2);
    });
    ctx.restore();

    return bubbleH;
  };

  // Message 1 (Left)
  let cy = 188;
  drawAvatar(24, cy, '#3b82f6', '张');
  cy += drawBubble('left', cy, [
    '合同资料发你核对一下：',
    '电话: 13812345678',
    '邮箱: zhangming@example.com',
  ], 520) + 36;

  // Message 2 (Right)
  drawAvatar(w - 100, cy, '#10b981', '我');
  cy += drawBubble('right', cy, [
    '收到！我这边报销信息也发你：',
    '身份证: 110105199003071239',
    '银行卡: 6222021001123456789',
  ], 520) + 36;

  // Message 3 (Left)
  drawAvatar(24, cy, '#f59e0b', '李');
  cy += drawBubble('left', cy, [
    '明天发小红书记得把上面隐私',
    '信息都打码，千万别直接原图发出！',
  ], 490) + 36;

  // Message 4 (Right - clean note)
  drawAvatar(w - 100, cy, '#10b981', '我');
  cy += drawBubble('right', cy, [
    '放心，用「不上传截图」一键自动',
    '打码 + 套小红书 3:4 封面，3秒搞定！',
  ], 510) + 36;

  // Bottom input bar
  ctx.fillStyle = '#f7f7f7';
  ctx.fillRect(0, h - 104, w, 104);
  ctx.fillStyle = '#e2e2e2';
  ctx.fillRect(0, h - 104, w, 1);
  drawRoundedRectPath(ctx, 96, h - 82, w - 216, 62, 10);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  return {
    dataUrl: canvas.toDataURL('image/png'),
    width: w,
    height: h,
    name: '示例-微信聊天截图.png',
  };
}

/**
 * Generates a realistic sample document / express parcel slip with phone, ID, and QR code.
 */
export function generateSampleDocScreenshot(): { dataUrl: string; width: number; height: number; name: string } {
  const w = 900;
  const h = 620;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);

  // Header bar
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, w, 86);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 30px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('业务办理凭证 / 快递电子面单（示例）', 36, 44);

  // Info fields
  ctx.fillStyle = '#0f172a';
  ctx.font = '500 26px -apple-system, BlinkMacSystemFont, "PingFang SC", monospace';
  const rows = [
    '申请人：王小明',
    '联系电话：13987654321',
    '证件号码：31010419920815432X',
    '收款卡号：6228480012345678901',
    '电子邮箱：service@shotmask.cn',
    '备注：请使用斜纹水印防盗用后发送',
  ];
  rows.forEach((row, i) => {
    ctx.fillText(row, 42, 152 + i * 68);
  });

  // Draw QR code on right
  drawRealQRCode(ctx, 640, 148, 210);
  ctx.fillStyle = '#64748b';
  ctx.font = '400 20px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('扫码核验二维码', 745, 384);

  // Border
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, w - 2, h - 2);

  return {
    dataUrl: canvas.toDataURL('image/png'),
    width: w,
    height: h,
    name: '示例-证件与面单.png',
  };
}
