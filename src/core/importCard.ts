import { ART_HEIGHT, ART_WIDTH } from './render';

export type ImportFit = 'contain' | 'cover';

export interface ImportOptions {
  fit: ImportFit;
  trim: boolean;
}

const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_PIXELS = 40_000_000;
const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

interface LoadedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  dispose?: () => void;
}

export async function processCardFile(file: File, options: ImportOptions): Promise<string> {
  validateFile(file);
  const loaded = await loadImage(file);
  try {
    const width = loaded.width;
    const height = loaded.height;
    if (width < 32 || height < 32) {
      throw new Error('图片太小，无法作为画卡');
    }
    if (width * height > MAX_PIXELS) {
      throw new Error('图片尺寸过大，请先压缩到 4000 万像素以内');
    }

    if (!options.trim) {
      const canvas = document.createElement('canvas');
      canvas.width = ART_WIDTH;
      canvas.height = ART_HEIGHT;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('当前浏览器不支持 Canvas');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      drawFitted(ctx, loaded.source, width, height, options.fit);
      removePaperBackground(ctx, ART_WIDTH, ART_HEIGHT);
      if (!findInkBox(ctx, ART_WIDTH, ART_HEIGHT)) {
        throw new Error('没有识别到线条，换一张对比更清晰的线稿试试');
      }
      return canvas.toDataURL('image/png');
    }

    // 先按比例装进 1800×2400，识别墨迹范围，再裁掉多余的白边
    const working = document.createElement('canvas');
    working.width = ART_WIDTH;
    working.height = ART_HEIGHT;
    const workingCtx = working.getContext('2d');
    if (!workingCtx) throw new Error('当前浏览器不支持 Canvas');
    workingCtx.imageSmoothingEnabled = true;
    workingCtx.imageSmoothingQuality = 'high';
    drawFitted(workingCtx, loaded.source, width, height, 'contain');
    removePaperBackground(workingCtx, ART_WIDTH, ART_HEIGHT);

    const box = findInkBox(workingCtx, ART_WIDTH, ART_HEIGHT);
    if (!box) {
      throw new Error('没有识别到线条，换一张对比更清晰的线稿试试');
    }

    const pad = Math.round(Math.max(box.width, box.height) * 0.025) + 6;
    const cropX = Math.max(0, box.x - pad);
    const cropY = Math.max(0, box.y - pad);
    const cropW = Math.min(ART_WIDTH - cropX, box.width + pad * 2);
    const cropH = Math.min(ART_HEIGHT - cropY, box.height + pad * 2);

    const output = document.createElement('canvas');
    output.width = ART_WIDTH;
    output.height = ART_HEIGHT;
    const ctx = output.getContext('2d');
    if (!ctx) throw new Error('当前浏览器不支持 Canvas');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const scale =
      options.fit === 'cover'
        ? Math.max(ART_WIDTH / cropW, ART_HEIGHT / cropH)
        : Math.min(ART_WIDTH / cropW, ART_HEIGHT / cropH);
    const drawW = cropW * scale;
    const drawH = cropH * scale;
    const dx = (ART_WIDTH - drawW) / 2;
    const dy = (ART_HEIGHT - drawH) / 2;
    ctx.drawImage(working, cropX, cropY, cropW, cropH, dx, dy, drawW, drawH);

    return output.toDataURL('image/png');
  } finally {
    loaded.dispose?.();
  }
}

function validateFile(file: File) {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw new Error('支持 PNG / JPG / WebP 图片');
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('图片超过 20MB，请先压缩');
  }
}

async function loadImage(file: File): Promise<LoadedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        dispose: () => bitmap.close(),
      };
    } catch {
      // Safari / 特殊格式回退到 Image
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = 'async';
    image.src = url;
    await image.decode();
    return { source: image, width: image.naturalWidth, height: image.naturalHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function drawFitted(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  fit: ImportFit,
) {
  const scale =
    fit === 'cover'
      ? Math.max(ART_WIDTH / sourceWidth, ART_HEIGHT / sourceHeight)
      : Math.min(ART_WIDTH / sourceWidth, ART_HEIGHT / sourceHeight);
  const width = sourceWidth * scale;
  const height = sourceHeight * scale;
  const x = (ART_WIDTH - width) / 2;
  const y = (ART_HEIGHT - height) / 2;
  ctx.drawImage(source, x, y, width, height);
}

function removePaperBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
) {
  const image = ctx.getImageData(0, 0, width, height);
  const data = image.data;
  const white = 238;
  const black = 36;
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3];
    if (alpha === 0) continue;
    const luminance = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    let ratio = (white - luminance) / (white - black);
    ratio = ratio < 0 ? 0 : ratio > 1 ? 1 : ratio;
    data[i + 3] = Math.round(alpha * ratio);
  }
  ctx.putImageData(image, 0, 0);
}

function findInkBox(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): { x: number; y: number; width: number; height: number } | null {
  const data = ctx.getImageData(0, 0, width, height).data;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      if (data[(row + x) * 4 + 3] > 12) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return null;
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}
