import {
  CARD_HEIGHT,
  CARD_WIDTH,
  PAPER_COLOR,
  type CardTemplate,
  type PaintAction,
  type Stroke,
  isFillAction,
} from './types';
import { createLineMask, floodFill, type LineMask } from './fill';

export const ART_SCALE = 2;
export const ART_WIDTH = CARD_WIDTH * ART_SCALE;
export const ART_HEIGHT = CARD_HEIGHT * ART_SCALE;

const maskCache = new Map<string, LineMask>();

export function strokeWidthAt(stroke: Stroke, pressure: number): number {
  const p = pressure > 0 ? pressure : 0.5;
  return Math.max(1, stroke.size * (0.68 + 0.64 * p));
}

export function drawStroke(ctx: CanvasRenderingContext2D, stroke: Stroke) {
  const points = stroke.points;
  if (points.length === 0) return;

  ctx.save();
  ctx.globalAlpha = stroke.opacity;
  ctx.globalCompositeOperation =
    stroke.tool === 'eraser' ? 'destination-out' : 'source-over';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = stroke.tool === 'eraser' ? '#000000' : stroke.color;
  ctx.fillStyle = stroke.tool === 'eraser' ? '#000000' : stroke.color;

  if (points.length === 1) {
    const point = points[0];
    const width = strokeWidthAt(stroke, point.p);
    ctx.beginPath();
    ctx.arc(point.x, point.y, width / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  for (let i = 1; i < points.length; i += 1) {
    const previous = points[i - 1];
    const current = points[i];
    const width = strokeWidthAt(stroke, current.p);
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(previous.x, previous.y);
    ctx.lineTo(current.x, current.y);
    ctx.stroke();
  }

  ctx.restore();
}

export function drawLineArt(ctx: CanvasRenderingContext2D, card: CardTemplate) {
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  card.draw(ctx);
  ctx.restore();
}

export function buildLineLayer(card: CardTemplate): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = ART_WIDTH;
  canvas.height = ART_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.setTransform(ART_SCALE, 0, 0, ART_SCALE, 0, 0);
  drawLineArt(ctx, card);
  return canvas;
}

/** 线稿遮罩只跟画卡有关，缓存起来供填色与重放复用。 */
export function clearCardMask(cardId: string): void {
  maskCache.delete(cardId);
}

export function getLineMask(card: CardTemplate): LineMask {
  const cached = maskCache.get(card.id);
  if (cached) return cached;

  const layer = buildLineLayer(card);
  const ctx = layer.getContext('2d');
  if (!ctx) {
    throw new Error('无法创建线稿遮罩');
  }
  const mask = createLineMask(ctx.getImageData(0, 0, ART_WIDTH, ART_HEIGHT));
  maskCache.set(card.id, mask);
  return mask;
}

export function drawAction(
  ctx: CanvasRenderingContext2D,
  action: PaintAction,
  mask: LineMask | null,
) {
  if (isFillAction(action)) {
    if (!mask) return;
    const point = action.points[0];
    if (!point) return;
    const px = (point.x / CARD_WIDTH) * mask.width;
    const py = (point.y / CARD_HEIGHT) * mask.height;
    floodFill(ctx, mask, px, py, action.color);
    return;
  }
  drawStroke(ctx, action);
}

export function renderActions(
  ctx: CanvasRenderingContext2D,
  actions: PaintAction[],
  mask: LineMask | null,
) {
  for (const action of actions) {
    drawAction(ctx, action, mask);
  }
}

function createPaintLayer(
  actions: PaintAction[],
  mask: LineMask | null,
): HTMLCanvasElement {
  const layer = document.createElement('canvas');
  layer.width = ART_WIDTH;
  layer.height = ART_HEIGHT;
  const ctx = layer.getContext('2d');
  if (!ctx) return layer;
  ctx.setTransform(ART_SCALE, 0, 0, ART_SCALE, 0, 0);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  renderActions(ctx, actions, mask);
  return layer;
}

/**
 * 重放作品并合成纸张与线稿。内部始终按 2x（1800 × 2400）绘制，
 * 再按 targetWidth 缩放输出，保证缩略图与导出图中的填色边界一致。
 */
export function renderArtwork(
  card: CardTemplate,
  actions: PaintAction[],
  targetWidth: number,
): HTMLCanvasElement {
  const needsMask = actions.some(isFillAction);
  const mask = needsMask ? getLineMask(card) : null;
  const paint = createPaintLayer(actions, mask);

  const base = document.createElement('canvas');
  base.width = ART_WIDTH;
  base.height = ART_HEIGHT;
  const ctx = base.getContext('2d');
  if (!ctx) return base;

  ctx.fillStyle = card.paperColor || PAPER_COLOR;
  ctx.fillRect(0, 0, ART_WIDTH, ART_HEIGHT);
  ctx.drawImage(paint, 0, 0);

  ctx.save();
  ctx.scale(ART_SCALE, ART_SCALE);
  drawLineArt(ctx, card);
  ctx.restore();

  if (Math.round(targetWidth) === ART_WIDTH) {
    return base;
  }

  const output = document.createElement('canvas');
  output.width = Math.max(1, Math.round(targetWidth));
  output.height = Math.max(1, Math.round((targetWidth / CARD_WIDTH) * CARD_HEIGHT));
  const outputCtx = output.getContext('2d');
  if (!outputCtx) return base;
  outputCtx.imageSmoothingEnabled = true;
  outputCtx.imageSmoothingQuality = 'high';
  outputCtx.drawImage(base, 0, 0, output.width, output.height);
  return output;
}

export function renderThumbnail(card: CardTemplate, actions: PaintAction[]): string {
  const canvas = renderArtwork(card, actions, 360);
  return canvas.toDataURL('image/jpeg', 0.78);
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((blob) => resolve(blob), 'image/png');
      return;
    }
    resolve(null);
  });
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function exportArtwork(card: CardTemplate, actions: PaintAction[], name: string) {
  const canvas = renderArtwork(card, actions, ART_WIDTH);
  void canvasToBlob(canvas).then((blob) => {
    if (!blob) return;
    downloadBlob(blob, name);
  });
}

export function safeFilename(value: string): string {
  return value
    .replace(/[\\/:*?"<>|\s]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function stamp(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(
    date.getHours(),
  )}${pad(date.getMinutes())}`;
}
