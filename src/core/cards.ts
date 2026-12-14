import { CARD_WIDTH, type CardTemplate } from './types';

const INK = '#3a342c';

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
  ctx.stroke();
}

function drawCircleCard(ctx: CanvasRenderingContext2D) {
  const cx = CARD_WIDTH / 2;
  const cy = 600;

  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 外圈
  ctx.lineWidth = 6;
  circle(ctx, cx, cy, 300);

  // 中圈
  ctx.lineWidth = 5;
  circle(ctx, cx, cy, 215);

  // 内圈
  ctx.lineWidth = 4;
  circle(ctx, cx, cy, 135);

  // 十二道辐条，形成可以分块上色的花瓣区域
  ctx.lineWidth = 4;
  for (let i = 0; i < 12; i += 1) {
    const angle = (Math.PI * 2 * i) / 12 - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * 135, cy + Math.sin(angle) * 135);
    ctx.lineTo(cx + Math.cos(angle) * 300, cy + Math.sin(angle) * 300);
    ctx.stroke();
  }

  // 圆心
  ctx.lineWidth = 4;
  circle(ctx, cx, cy, 55);

  ctx.restore();
}

function drawSquareCard(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 外框
  ctx.lineWidth = 6;
  roundedRect(ctx, 150, 300, 600, 600, 28);

  // 第二层
  ctx.lineWidth = 5;
  roundedRect(ctx, 235, 385, 430, 430, 20);

  // 第三层
  ctx.lineWidth = 4;
  roundedRect(ctx, 320, 470, 260, 260, 14);

  // 中心
  ctx.lineWidth = 4;
  roundedRect(ctx, 390, 540, 120, 120, 10);

  // 四角的小圆点，给配色留一点节奏
  ctx.fillStyle = INK;
  const dots: Array<[number, number]> = [
    [150, 300],
    [750, 300],
    [150, 900],
    [750, 900],
  ];
  for (const [x, y] of dots) {
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export const CARDS: CardTemplate[] = [
  {
    id: 'circle-garden',
    title: '圆环花园',
    tagline: '同心圆 · 十二瓣',
    description: '一圈一圈慢慢铺色，让圆心开出花来。',
    paperColor: '#fbf6ea',
    source: 'builtin',
    draw: drawCircleCard,
  },
  {
    id: 'square-layers',
    title: '方正之间',
    tagline: '层叠方框 · 留白',
    description: '方与方之间，最适合练习颜色的深浅层次。',
    paperColor: '#fbf6ea',
    source: 'builtin',
    draw: drawSquareCard,
  },
];

export function getCard(id: string | null | undefined): CardTemplate | null {
  if (!id) return null;
  return CARDS.find((card) => card.id === id) ?? null;
}
