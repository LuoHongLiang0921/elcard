import { useEffect, useRef } from 'react';
import { CARD_WIDTH, type CardTemplate } from '../core/types';
import { drawLineArt } from '../core/render';

interface Props {
  card: CardTemplate;
  className?: string;
}

export function CardPreview({ card, className }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const width = 900;
    const height = 1200;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const scale = width / CARD_WIDTH;
    ctx.fillStyle = card.paperColor;
    ctx.fillRect(0, 0, width, height);
    ctx.save();
    ctx.scale(scale, scale);
    drawLineArt(ctx, card);
    ctx.restore();
  }, [card]);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
