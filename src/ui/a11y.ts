// Accessibility preferences: high-contrast mode and reduced motion.
// Framework-agnostic logic (pure functions + StorageLike) so it can be reused in plugins.
//
// Stored prefs are tri-state: `true`/`false` = explicit user choice, `null` = unset
// (fall back to the OS media query). Stored value always wins over the media query.

export interface A11yPrefs {
  highContrast: boolean | null;
  reducedMotion: boolean | null;
}

export interface ResolvedA11yPrefs {
  highContrast: boolean;
  reducedMotion: boolean;
}

export const A11Y_STORAGE_KEY = 'proofmaze:a11y';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const DEFAULT_PREFS: A11yPrefs = { highContrast: null, reducedMotion: null };

function tri(v: unknown): boolean | null {
  return typeof v === 'boolean' ? v : null;
}

export function parsePrefs(raw: string | null): A11yPrefs {
  if (!raw) return { ...DEFAULT_PREFS };
  try {
    const obj = JSON.parse(raw) as Partial<A11yPrefs>;
    return {
      highContrast: tri(obj.highContrast),
      reducedMotion: tri(obj.reducedMotion),
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function loadPrefs(storage: StorageLike | null): A11yPrefs {
  if (!storage) return { ...DEFAULT_PREFS };
  try {
    return parsePrefs(storage.getItem(A11Y_STORAGE_KEY));
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePrefs(storage: StorageLike | null, prefs: A11yPrefs): void {
  if (!storage) return;
  try { storage.setItem(A11Y_STORAGE_KEY, JSON.stringify(prefs)); } catch { /* ignore */ }
}

/** Merge stored prefs with OS-level media query preferences (stored wins; unset falls back to media). */
export function resolvePrefs(
  stored: A11yPrefs,
  media: { highContrast: boolean; reducedMotion: boolean },
): ResolvedA11yPrefs {
  return {
    highContrast: stored.highContrast ?? media.highContrast,
    reducedMotion: stored.reducedMotion ?? media.reducedMotion,
  };
}

export function applyPrefs(prefs: ResolvedA11yPrefs, root: HTMLElement): void {
  root.dataset.contrast = prefs.highContrast ? 'high' : 'normal';
  root.dataset.motion = prefs.reducedMotion ? 'reduced' : 'full';
  root.style.setProperty('--pm-contrast', prefs.highContrast ? 'high' : 'normal');
}

/** Toggle a pref to the opposite of its current effective value (explicit user choice). */
export function togglePref(
  prefs: A11yPrefs,
  key: keyof A11yPrefs,
  effective: ResolvedA11yPrefs,
): A11yPrefs {
  return { ...prefs, [key]: !effective[key] };
}
