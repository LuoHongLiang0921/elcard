export interface RGB {
  r: number;
  g: number;
  b: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function hexToRgb(hex: string): RGB {
  let value = hex.replace('#', '').trim();
  if (value.length === 3) {
    value = value
      .split('')
      .map((char) => char + char)
      .join('');
  }
  if (!/^[0-9a-fA-F]{6}$/.test(value)) {
    return { r: 0, g: 0, b: 0 };
  }
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16),
  };
}

export function rgbToHex({ r, g, b }: RGB): string {
  const toHex = (channel: number) =>
    Math.round(clamp(channel, 0, 255)).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function srgbToLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function linearToSrgb(channel: number): number {
  const c = channel <= 0.0031308 ? channel * 12.92 : 1.055 * channel ** (1 / 2.4) - 0.055;
  return c * 255;
}

/** 在 sRGB 线性空间混合，避免直接插值产生的灰暗带 */
export function mixColors(a: string, b: string, ratio: number): string {
  const t = clamp(ratio, 0, 1);
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const mix = (x: number, y: number) =>
    linearToSrgb(srgbToLinear(x) * (1 - t) + srgbToLinear(y) * t);
  return rgbToHex({
    r: mix(ca.r, cb.r),
    g: mix(ca.g, cb.g),
    b: mix(ca.b, cb.b),
  });
}

export function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp(s, 0, 1);
  const light = clamp(l, 0, 1);
  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;

  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  return rgbToHex({ r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 });
}

function buildPresets(): string[] {
  const hues = [8, 32, 50, 78, 112, 152, 176, 200, 222, 252, 286, 322];
  const colors: string[] = [];
  for (const hue of hues) {
    colors.push(hslToHex(hue, 0.62, 0.44));
    colors.push(hslToHex(hue, 0.68, 0.68));
  }
  colors.push('#2b2925', '#ffffff', '#b7ada0');
  return colors;
}

export const PRESET_COLORS = buildPresets();

export const DEFAULT_PALETTE = {
  brushColor: '#c95f3f',
  customColors: [] as string[],
  mixA: '#c95f3f',
  mixB: '#4d7fd0',
  mixRatio: 0.5,
};

export function isDark(hex: string): boolean {
  const { r, g, b } = hexToRgb(hex);
  return (r * 299 + g * 587 + b * 114) / 1000 < 150;
}
