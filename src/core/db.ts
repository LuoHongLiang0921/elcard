import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Artwork, Draft, ImportedCardRecord, Version } from './types';

interface ElcardDB extends DBSchema {
  artworks: {
    key: string;
    value: Artwork;
  };
  versions: {
    key: string;
    value: Version;
    indexes: { 'by-artwork': string };
  };
  drafts: {
    key: string;
    value: Draft;
  };
  cards: {
    key: string;
    value: ImportedCardRecord;
  };
}

const DB_NAME = 'elcard';
const DB_VERSION = 2;

let dbPromise: Promise<IDBPDatabase<ElcardDB>> | null = null;

function getDB(): Promise<IDBPDatabase<ElcardDB>> {
  if (!dbPromise) {
    dbPromise = openDB<ElcardDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('artworks')) {
          db.createObjectStore('artworks', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('versions')) {
          const store = db.createObjectStore('versions', { keyPath: 'id' });
          store.createIndex('by-artwork', 'artworkId');
        }
        if (!db.objectStoreNames.contains('drafts')) {
          db.createObjectStore('drafts', { keyPath: 'artworkId' });
        }
        if (!db.objectStoreNames.contains('cards')) {
          db.createObjectStore('cards', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export async function getArtwork(artworkId: string): Promise<Artwork | undefined> {
  const db = await getDB();
  return db.get('artworks', artworkId);
}

export async function listArtworks(): Promise<Artwork[]> {
  const db = await getDB();
  return db.getAll('artworks');
}

export async function putArtwork(artwork: Artwork): Promise<void> {
  const db = await getDB();
  await db.put('artworks', artwork);
}

export async function listVersions(artworkId: string): Promise<Version[]> {
  const db = await getDB();
  const versions = await db.getAllFromIndex('versions', 'by-artwork', artworkId);
  return versions.sort((a, b) => b.createdAt - a.createdAt);
}

export async function putVersion(version: Version): Promise<void> {
  const db = await getDB();
  await db.put('versions', version);
}

export async function deleteVersion(versionId: string): Promise<void> {
  const db = await getDB();
  await db.delete('versions', versionId);
}

export async function getDraft(artworkId: string): Promise<Draft | undefined> {
  const db = await getDB();
  return db.get('drafts', artworkId);
}

export async function putDraft(draft: Draft): Promise<void> {
  const db = await getDB();
  await db.put('drafts', draft);
}

export async function listImportedCards(): Promise<ImportedCardRecord[]> {
  const db = await getDB();
  const cards = await db.getAll('cards');
  return cards.sort((a, b) => a.createdAt - b.createdAt);
}

export async function getImportedCard(id: string): Promise<ImportedCardRecord | undefined> {
  const db = await getDB();
  return db.get('cards', id);
}

export async function putImportedCard(card: ImportedCardRecord): Promise<void> {
  const db = await getDB();
  await db.put('cards', card);
}

export async function deleteImportedCard(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('cards', id);
}

export async function deleteCardData(cardId: string): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['cards', 'artworks', 'versions', 'drafts'], 'readwrite');
  await tx.objectStore('cards').delete(cardId);
  await tx.objectStore('artworks').delete(cardId);
  await tx.objectStore('drafts').delete(cardId);
  const versionKeys = await tx
    .objectStore('versions')
    .index('by-artwork')
    .getAllKeys(cardId);
  for (const key of versionKeys) {
    await tx.objectStore('versions').delete(key);
  }
  await tx.done;
}

export async function clearAllData(): Promise<void> {
  const db = await getDB();
  await Promise.all([
    db.clear('artworks'),
    db.clear('versions'),
    db.clear('drafts'),
    db.clear('cards'),
  ]);
}

export async function requestPersistentStorage(): Promise<void> {
  try {
    if (navigator.storage?.persist) {
      await navigator.storage.persist();
    }
  } catch {
    // 忽略：持久化申请失败不影响使用
  }
}
