import { ART_HEIGHT, ART_SCALE, ART_WIDTH, drawAction, drawLineArt, getLineMask, strokeWidthAt } from './render';
import { floodFill, type LineMask } from './fill';
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  type BrushSettings,
  type CardTemplate,
  type FillAction,
  type PaintAction,
  type Stroke,
  type StrokePoint,
} from './types';

const MIN_DISTANCE = 0.4;
const SMOOTHING = 0.6;

export class PaintEngine {
  readonly paintCanvas: HTMLCanvasElement;
  readonly lineartCanvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly lineartCtx: CanvasRenderingContext2D;
  private readonly card: CardTemplate;
  private readonly lineMask: LineMask;
  private brush: BrushSettings = {
    tool: 'brush',
    color: '#c95f3f',
    size: 22,
    opacity: 1,
  };
  private active: Stroke | null = null;
  private lastPoint: StrokePoint | null = null;

  constructor(
    paintCanvas: HTMLCanvasElement,
    lineartCanvas: HTMLCanvasElement,
    card: CardTemplate,
  ) {
    this.paintCanvas = paintCanvas;
    this.lineartCanvas = lineartCanvas;
    this.card = card;

    paintCanvas.width = ART_WIDTH;
    paintCanvas.height = ART_HEIGHT;
    lineartCanvas.width = ART_WIDTH;
    lineartCanvas.height = ART_HEIGHT;

    const paintContext = paintCanvas.getContext('2d');
    const lineartContext = lineartCanvas.getContext('2d');
    if (!paintContext || !lineartContext) {
      throw new Error('当前浏览器不支持 Canvas 2D');
    }
    this.ctx = paintContext;
    this.lineartCtx = lineartContext;

    this.ctx.setTransform(ART_SCALE, 0, 0, ART_SCALE, 0, 0);
    this.lineartCtx.setTransform(ART_SCALE, 0, 0, ART_SCALE, 0, 0);
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    this.lineartCtx.lineCap = 'round';
    this.lineartCtx.lineJoin = 'round';

    drawLineArt(this.lineartCtx, card);
    this.lineMask = getLineMask(card);
  }

  setBrush(brush: BrushSettings) {
    this.brush = brush;
  }

  get isDrawing(): boolean {
    return this.active !== null;
  }

  begin(x: number, y: number, pressure: number) {
    if (this.active) return;

    const normalized = normalizePressure(pressure);
    const stroke: Stroke = {
      id: createId(),
      tool: this.brush.tool,
      color: this.brush.color,
      size: this.brush.size,
      opacity: this.brush.opacity,
      points: [{ x: round(x), y: round(y), p: round(normalized) }],
    };
    this.active = stroke;
    this.lastPoint = stroke.points[0];

    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = stroke.opacity;
    ctx.globalCompositeOperation =
      stroke.tool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.strokeStyle = stroke.tool === 'eraser' ? '#000000' : stroke.color;
    ctx.fillStyle = stroke.tool === 'eraser' ? '#000000' : stroke.color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 落笔点：单点笔画也能留下圆点
    const width = strokeWidthAt(stroke, normalized);
    ctx.beginPath();
    ctx.arc(x, y, width / 2, 0, Math.PI * 2);
    ctx.fill();
  }

  extend(x: number, y: number, pressure: number) {
    const stroke = this.active;
    const last = this.lastPoint;
    if (!stroke || !last) return;

    const normalized = normalizePressure(pressure);
    const nextX = last.x + (x - last.x) * SMOOTHING;
    const nextY = last.y + (y - last.y) * SMOOTHING;

    const dx = nextX - last.x;
    const dy = nextY - last.y;
    if (Math.hypot(dx, dy) < MIN_DISTANCE) return;

    const ctx = this.ctx;
    ctx.lineWidth = strokeWidthAt(stroke, normalized);
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(nextX, nextY);
    ctx.stroke();

    const point: StrokePoint = {
      x: round(nextX),
      y: round(nextY),
      p: round(normalized),
    };
    stroke.points.push(point);
    this.lastPoint = point;
  }

  end(): Stroke | null {
    const stroke = this.active;
    if (!stroke) return null;
    this.ctx.restore();
    this.active = null;
    this.lastPoint = null;
    return stroke;
  }

  cancel(): Stroke | null {
    return this.end();
  }

  clear() {
    this.ctx.save();
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.paintCanvas.width, this.paintCanvas.height);
    this.ctx.restore();
  }

  renderAll(actions: PaintAction[]) {
    this.clear();
    for (const action of actions) {
      drawAction(this.ctx, action, this.lineMask);
    }
  }

  /** 以逻辑坐标填充一整块区域，返回可写入历史的动作。 */
  fill(x: number, y: number, color: string): FillAction | null {
    if (x < 0 || y < 0 || x > CARD_WIDTH || y > CARD_HEIGHT) return null;
    const px = (x / CARD_WIDTH) * ART_WIDTH;
    const py = (y / CARD_HEIGHT) * ART_HEIGHT;
    const filled = floodFill(this.ctx, this.lineMask, px, py, color);
    if (!filled) return null;
    return {
      id: createId(),
      tool: 'fill',
      color,
      points: [{ x: round(x), y: round(y), p: 0.5 }],
    };
  }

  getCard(): CardTemplate {
    return this.card;
  }
}

function normalizePressure(pressure: number): number {
  if (!Number.isFinite(pressure) || pressure <= 0) return 0.5;
  return Math.min(1, Math.max(0.05, pressure));
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

function createId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `stroke-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
