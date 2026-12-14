export const CARD_WIDTH = 900;
export const CARD_HEIGHT = 1200;
export const PAPER_COLOR = '#fbf6ea';

export type Tool = 'brush' | 'eraser';
export type EditorTool = Tool | 'fill';

export interface StrokePoint {
  x: number;
  y: number;
  /** 0–1，鼠标与触摸默认 0.5 */
  p: number;
}

export interface Stroke {
  id: string;
  tool: Tool;
  color: string;
  size: number;
  opacity: number;
  points: StrokePoint[];
}

/** 一次“整块填色”：保存种子点与颜色，重放时按线稿重新泛洪，保证版本可复原。 */
export interface FillAction {
  id: string;
  tool: 'fill';
  color: string;
  points: StrokePoint[];
}

export type PaintAction = Stroke | FillAction;

export function isFillAction(action: PaintAction): action is FillAction {
  return action.tool === 'fill';
}

export interface PaletteState {
  brushColor: string;
  customColors: string[];
  mixA: string;
  mixB: string;
  mixRatio: number;
}

export interface BrushSettings {
  tool: Tool;
  color: string;
  size: number;
  opacity: number;
}

export type CardSource = 'builtin' | 'imported';

export interface CardTemplate {
  id: string;
  title: string;
  tagline: string;
  description: string;
  paperColor: string;
  source: CardSource;
  importedAt?: number;
  sourceName?: string;
  /** 导入卡原始透明线稿（1800 × 2400 PNG dataURL） */
  lineArt?: string;
  /** 在 900 × 1200 的逻辑坐标中绘制线稿 */
  draw: (ctx: CanvasRenderingContext2D) => void;
}

/** 导入画卡时持久化的原始资源（线稿为 1800 × 2400 透明 PNG） */
export interface ImportedCardRecord {
  id: string;
  title: string;
  paperColor: string;
  lineArt: string;
  sourceName: string;
  createdAt: number;
  updatedAt?: number;
}

export interface Version {
  id: string;
  artworkId: string;
  parentId: string | null;
  name: string;
  seq: number;
  createdAt: number;
  strokes: PaintAction[];
  palette: PaletteState;
  thumbnail: string;
}

export interface Artwork {
  id: string;
  cardId: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  currentVersionId: string | null;
  nextSeq: number;
}

export interface Draft {
  artworkId: string;
  baseVersionId: string | null;
  strokes: PaintAction[];
  palette: PaletteState;
  updatedAt: number;
}

export interface GalleryEntry {
  card: CardTemplate;
  hasWork: boolean;
  updatedAt: number | null;
}
