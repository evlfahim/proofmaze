// localStorage save/load for game state, keyed by seed.
// Framework-agnostic: takes a StorageLike so it works in browsers, tests, or plugins.

import { deserializeGame, serializeGame, type GameState } from './game.js';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const SAVE_PREFIX = 'proofmaze:save:';

export function saveKey(seed: string): string {
  return SAVE_PREFIX + seed;
}

/** Persist the game state under the seed-specific key. Never throws. */
export function saveGame(state: GameState, storage: StorageLike, seed: string): void {
  try {
    storage.setItem(saveKey(seed), serializeGame(state));
  } catch { /* storage unavailable */ }
}

/** Load a previously saved game for the seed. Returns null if absent/invalid. */
export function loadGame(storage: StorageLike, seed: string): GameState | null {
  try {
    const raw = storage.getItem(saveKey(seed));
    if (!raw) return null;
    return deserializeGame(raw);
  } catch {
    return null;
  }
}

/** Remove the saved game for the seed. Never throws. */
export function clearSave(storage: StorageLike, seed: string): void {
  try { storage.removeItem(saveKey(seed)); } catch { /* ignore */ }
}
