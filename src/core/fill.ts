export interface LineMask {
  data: Uint8Array;
  width: number;
  height: number;
}

const BARRIER_ALPHA = 36;

export function createLineMask(imageData: ImageData): LineMask {
  const { width, height, data } = imageData;
  const mask = new Uint8Array(width * height);
  for (let i = 0; i < mask.length; i += 1) {
    if (data[i * 4 + 3] > BARRIER_ALPHA) {
      mask[i] = 1;
    }
  }
  return { data: mask, width, height };
}

function findNearestFree(mask: LineMask, x: number, y: number, radius: number): [number, number] | null {
  const { data, width, height } = mask;
  for (let r = 1; r <= radius; r += 1) {
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        if (!data[ny * width + nx]) return [nx, ny];
      }
    }
  }
  return null;
}

/**
 * 以线稿为边界，从种子点泛洪填充一整块区域。
 * 每次填充向外扩 1px，覆盖掉线稿边缘的抗锯齿像素，避免出现浅色描边。
 */
export function floodFill(
  ctx: CanvasRenderingContext2D,
  mask: LineMask,
  seedX: number,
  seedY: number,
  color: string,
): boolean {
  const { data, width, height } = mask;
  let sx = Math.max(0, Math.min(width - 1, Math.round(seedX)));
  let sy = Math.max(0, Math.min(height - 1, Math.round(seedY)));

  if (data[sy * width + sx]) {
    const nearest = findNearestFree(mask, sx, sy, 8);
    if (!nearest) return false;
    [sx, sy] = nearest;
  }

  const visited = new Uint8Array(width * height);
  const stack: number[] = [sx, sy];

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = color;

  while (stack.length > 0) {
    const y = stack.pop() as number;
    const x = stack.pop() as number;
    const row = y * width;
    const startIndex = row + x;
    if (visited[startIndex] || data[startIndex]) continue;

    let left = x;
    while (left > 0 && !data[row + left - 1] && !visited[row + left - 1]) {
      left -= 1;
    }

    let right = left;
    let spanAbove = false;
    let spanBelow = false;

    while (right < width && !data[row + right] && !visited[row + right]) {
      const index = row + right;
      visited[index] = 1;

      if (y > 0) {
        const above = index - width;
        if (!data[above] && !visited[above]) {
          if (!spanAbove) {
            stack.push(right, y - 1);
            spanAbove = true;
          }
        } else {
          spanAbove = false;
        }
      }

      if (y + 1 < height) {
        const below = index + width;
        if (!data[below] && !visited[below]) {
          if (!spanBelow) {
            stack.push(right, y + 1);
            spanBelow = true;
          }
        } else {
          spanBelow = false;
        }
      }

      right += 1;
    }

    if (right > left) {
      const pad = 1;
      const x0 = Math.max(0, left - pad);
      const y0 = Math.max(0, y - pad);
      const x1 = Math.min(width, right + pad);
      const y1 = Math.min(height, y + pad + 1);
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    }
  }

  ctx.restore();
  return true;
}
