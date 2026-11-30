import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { ImageAssetRecord, QuestionId, SavedAnswerState } from '../types/editor';

interface SubjectiveEditorDB extends DBSchema {
  assets: {
    key: string;
    value: ImageAssetRecord;
  };
  answers: {
    key: QuestionId;
    value: SavedAnswerState;
  };
}

const DB_NAME = 'edu_subjective_editor_db';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<SubjectiveEditorDB>> | null = null;

function getDb(): Promise<IDBPDatabase<SubjectiveEditorDB>> {
  if (!dbPromise) {
    dbPromise = openDB<SubjectiveEditorDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('assets')) {
          db.createObjectStore('assets', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('answers')) {
          db.createObjectStore('answers', { keyPath: 'questionId' });
        }
      },
    });
  }
  return dbPromise;
}

export async function saveAssetRecord(record: ImageAssetRecord): Promise<void> {
  try {
    const db = await getDb();
    await db.put('assets', record);
  } catch (err) {
    console.warn('IndexedDB saveAssetRecord warning:', err);
  }
}

export async function getAllAssetRecords(): Promise<ImageAssetRecord[]> {
  try {
    const db = await getDb();
    return await db.getAll('assets');
  } catch (err) {
    console.warn('IndexedDB getAllAssetRecords warning:', err);
    return [];
  }
}

export async function deleteAssetRecord(id: string): Promise<void> {
  try {
    const db = await getDb();
    await db.delete('assets', id);
  } catch (err) {
    console.warn('IndexedDB deleteAssetRecord warning:', err);
  }
}

export async function saveAnswerState(state: SavedAnswerState): Promise<void> {
  try {
    const db = await getDb();
    await db.put('answers', state);
  } catch (err) {
    console.warn('IndexedDB saveAnswerState warning:', err);
  }
}

export async function getAnswerState(
  questionId: QuestionId
): Promise<SavedAnswerState | undefined> {
  try {
    const db = await getDb();
    return await db.get('answers', questionId);
  } catch (err) {
    console.warn('IndexedDB getAnswerState warning:', err);
    return undefined;
  }
}

export async function clearAllStorage(): Promise<void> {
  try {
    const db = await getDb();
    const tx = db.transaction(['assets', 'answers'], 'readwrite');
    await Promise.all([
      tx.objectStore('assets').clear(),
      tx.objectStore('answers').clear(),
      tx.done,
    ]);
  } catch (err) {
    console.warn('IndexedDB clearAllStorage warning:', err);
  }
}
