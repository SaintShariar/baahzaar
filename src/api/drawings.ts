import type { Drawing } from '../types';
import { getDrawings, putDrawings } from './account';

const LOCAL_PREFIX = 'baahzaar.drawings.';

/** Signed-in users keep drawings on the server; guests keep them in this browser. */
export async function loadDrawings(key: string, signedIn: boolean): Promise<Drawing[]> {
  if (signedIn) return getDrawings(key).catch(() => []);
  try {
    return JSON.parse(localStorage.getItem(LOCAL_PREFIX + key) ?? '[]');
  } catch {
    return [];
  }
}

export function saveDrawings(key: string, drawings: Drawing[], signedIn: boolean) {
  if (signedIn) {
    putDrawings(key, drawings).catch(() => {});
    return;
  }
  if (drawings.length) localStorage.setItem(LOCAL_PREFIX + key, JSON.stringify(drawings));
  else localStorage.removeItem(LOCAL_PREFIX + key);
}
