import { CARDS } from './cards';
import { getImportedCard, listImportedCards, putImportedCard } from './db';
import { clearCardMask } from './render';
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  type CardTemplate,
  type ImportedCardRecord,
} from './types';

const importedCache = new Map<string, CardTemplate>();

function decodeDataUrl(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('画卡线稿解析失败'));
    image.src = source;
  });
}

export async function hydrateImportedCard(
  record: ImportedCardRecord,
): Promise<CardTemplate> {
  const cached = importedCache.get(record.id);
  if (cached) return cached;

  const image = await decodeDataUrl(record.lineArt);
  const card: CardTemplate = {
    id: record.id,
    title: record.title,
    tagline: '导入线稿',
    description: `从「${record.sourceName}」导入`,
    paperColor: record.paperColor,
    source: 'imported',
    importedAt: record.createdAt,
    sourceName: record.sourceName,
    lineArt: record.lineArt,
    draw: (ctx) => {
      ctx.drawImage(image, 0, 0, CARD_WIDTH, CARD_HEIGHT);
    },
  };
  importedCache.set(record.id, card);
  return card;
}

export async function loadImportedCards(): Promise<CardTemplate[]> {
  const records = await listImportedCards();
  const cards = await Promise.all(
    records.map(async (record) => {
      try {
        return await hydrateImportedCard(record);
      } catch {
        return null;
      }
    }),
  );
  return cards.filter((card): card is CardTemplate => card !== null);
}

export async function loadAllCards(): Promise<CardTemplate[]> {
  return [...CARDS, ...(await loadImportedCards())];
}

export async function loadCardById(id: string): Promise<CardTemplate | null> {
  const builtin = CARDS.find((card) => card.id === id);
  if (builtin) return builtin;

  const cached = importedCache.get(id);
  if (cached) return cached;

  const record = await getImportedCard(id);
  if (!record) return null;
  return hydrateImportedCard(record);
}

export function rememberImportedCard(card: CardTemplate): void {
  importedCache.set(card.id, card);
}

export function forgetImportedCard(id: string): void {
  importedCache.delete(id);
}

/** 保存编辑后的线稿，并同时失效图片缓存与填色遮罩。 */
export async function updateImportedCardLineArt(
  cardId: string,
  lineArt: string,
): Promise<CardTemplate> {
  const record = await getImportedCard(cardId);
  if (!record) throw new Error('找不到这张导入画卡');
  const updated = { ...record, lineArt, updatedAt: Date.now() };
  await putImportedCard(updated);
  forgetImportedCard(cardId);
  clearCardMask(cardId);
  return hydrateImportedCard(updated);
}
