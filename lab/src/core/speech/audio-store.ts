import { db } from '../db/schema';
import type { ClipRef } from '../db/types';

/**
 * Listening audio kept on this device only (privacy rule 1). Files go to OPFS so a 30-minute
 * podcast is played from disk, never read into memory (Clip Miner, acceptance 1). Where OPFS
 * isn't available (old Safari, tests) the blob goes into the IndexedDB `audio` table instead.
 */

const DIR = 'clips';
const IDB = 'idb:';

async function dir(): Promise<FileSystemDirectoryHandle | undefined> {
  try {
    if (!navigator.storage?.getDirectory) return undefined;
    const root = await navigator.storage.getDirectory();
    return await root.getDirectoryHandle(DIR, { create: true });
  } catch {
    return undefined;
  }
}

function safeName(id: string, file: Blob): string {
  const ext = file instanceof File && /\.[a-z0-9]{2,4}$/i.test(file.name) ? file.name.slice(file.name.lastIndexOf('.')).toLowerCase() : '';
  return `${id}${ext}`;
}

/** Save a file and return its path. Streams into OPFS, so the whole file is never held twice. */
export async function saveAudio(id: string, file: Blob): Promise<string> {
  const d = await dir();
  if (d) {
    try {
      const name = safeName(id, file);
      const h = await d.getFileHandle(name, { create: true });
      const w = await h.createWritable();
      await file.stream().pipeTo(w);
      return `${DIR}/${name}`;
    } catch {
      // Safari before 17 has OPFS without createWritable: fall through to IndexedDB.
    }
  }
  await db.audio.put({ sessionId: id, blob: file, mime: file.type, at: Date.now(), marks: [] });
  return `${IDB}${id}`;
}

/** The stored file. From OPFS this is a disk-backed File: making an object URL of it doesn't load it. */
export async function loadAudio(path: string): Promise<Blob | undefined> {
  if (path.startsWith(IDB)) return (await db.audio.get(path.slice(IDB.length)))?.blob;
  const d = await dir();
  if (!d) return undefined;
  try {
    const h = await d.getFileHandle(path.slice(DIR.length + 1));
    return await h.getFile();
  } catch {
    return undefined;
  }
}

export async function deleteAudio(path: string): Promise<void> {
  if (path.startsWith(IDB)) return void (await db.audio.delete(path.slice(IDB.length)));
  const d = await dir();
  await d?.removeEntry(path.slice(DIR.length + 1)).catch(() => undefined);
}

/** The audio a listening card plays. */
export async function clipBlob(c: ClipRef): Promise<Blob | undefined> {
  if (c.src === 'tts') return (await db.ttsCache.get(c.path))?.blob;
  return loadAudio(c.path);
}
