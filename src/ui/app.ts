// Browser UI controller: wires the core game to the DOM.
import {
  createGame, createGameWithDifficulty, move, submitProof, submitCapstone, capstoneProofFor,
  doorAt, serializeGame, deserializeGame,
  type GameState, type Direction, type Door, type Difficulty,
} from '../core/game.js';
import { DIFFICULTY_ORDER, isDifficulty, difficultyConfig } from '../core/difficulty.js';
import { signHmacChallenge, generateMerkleProof, type Challenge } from '../core/proofs.js';
import { drawGame } from './renderer.js';
import { saveGame, loadGame, clearSave } from '../core/save.js';
import { loadPrefs, savePrefs, resolvePrefs, applyPrefs, togglePref, type A11yPrefs, type ResolvedA11yPrefs } from './a11y.js';

const app = document.getElementById('app')!;

let state: GameState = createGame('proofmaze', 15, 15, 3);
let pendingDoor: Door | null = null;
let pendingCapstone = false;
let a11y: A11yPrefs = loadPrefs(localStorage);
let liveRegion: HTMLElement | null = null;

function mediaPrefs(): { highContrast: boolean; reducedMotion: boolean } {
  const hc = window.matchMedia?.('(prefers-contrast: more)').matches ?? false;
  const rm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  return { highContrast: hc, reducedMotion: rm };
}

function effectivePrefs(): ResolvedA11yPrefs {
  return resolvePrefs(a11y, mediaPrefs());
}

function announce(msg: string): void {
  if (liveRegion) { liveRegion.textContent = ''; setTimeout(() => { if (liveRegion) liveRegion.textContent = msg; }, 30); }
}

function difficultyFromUrl(): Difficulty {
  const m = location.hash.match(/difficulty=([^&]+)/);
  const v = m ? decodeURIComponent(m[1]!) : 'medium';
  return isDifficulty(v) ? v : 'medium';
}

function seedFromUrl(): string {
  const m = location.hash.match(/seed=([^&]+)/);
  return m ? decodeURIComponent(m[1]!) : '';
}

function randomSeed(): string {
  const arr = new Uint8Array(8);
  (crypto as Crypto).getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

function persist(): void {
  saveGame(state, localStorage, seedFromUrl());
}

function init(): void {
  let seed = seedFromUrl();
  if (!seed) {
    seed = randomSeed();
    location.hash = `seed=${encodeURIComponent(seed)}&difficulty=${difficultyFromUrl()}`;
  }
  const difficulty = difficultyFromUrl();
  const saved = loadGame(localStorage, seed);
  if (saved && (saved.difficulty ?? 'medium') === difficulty) {
    state = saved;
  } else {
    state = createGameWithDifficulty(seed, difficulty);
  }
  render();
  bind();
}

function render(): void {
  persist();
  const prefs = effectivePrefs();
  applyPrefs(prefs, document.documentElement);
  app.innerHTML = '';
  app.appendChild(skipLink());
  app.appendChild(header());
  app.appendChild(canvasWrap(prefs));
  app.appendChild(statusBar());
  app.appendChild(promptArea());
  app.appendChild(logPanel());
  app.appendChild(artifactsPanel());
  app.appendChild(pad());
  app.appendChild(a11yBar());
  liveRegion = document.createElement('div');
  liveRegion.className = 'pm-live';
  liveRegion.setAttribute('aria-live', 'polite');
  liveRegion.setAttribute('aria-atomic', 'true');
  app.appendChild(liveRegion);
}

function skipLink(): HTMLElement {
  const a = document.createElement('a');
  a.className = 'pm-skip';
  a.href = '#pm-main';
  a.textContent = 'Skip to maze';
  return a;
}

function pad(): HTMLElement {
  const pad = document.createElement('div');
  pad.className = 'pm-pad';
  pad.setAttribute('role', 'group');
  pad.setAttribute('aria-label', 'Movement pad');
  pad.innerHTML = `
    <button data-dir="north" aria-label="Move north">▲</button>
    <button data-dir="west" aria-label="Move west">◀</button>
    <button data-dir="south" aria-label="Move south">▼</button>
    <button data-dir="east" aria-label="Move east">▶</button>
  `;
  pad.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('button');
    if (!btn) return;
    const dir = btn.dataset.dir as Direction;
    if (!dir) return;
    if (pendingDoor) return;
    const r = move(state, dir);
    if (r.outcome.type === 'door-locked') {
      pendingDoor = r.outcome.door;
      state = r.state;
      render();
      announce(`Door ${r.outcome.door.id} locked. Proof required.`);
      return;
    }
    state = r.state;
    if (r.outcome.type === 'won' && state.capstone?.locked && !pendingCapstone) {
      pendingCapstone = true;
      announce('You reached the goal! Capstone proof required.');
    } else {
      announce(`Moved ${dir}.`);
    }
    render();
  });
  return pad;
}

function header(): HTMLElement {
  const h = document.createElement('header');
  h.className = 'pm-header';
  const title = document.createElement('h1');
  title.textContent = 'ProofMaze';
  const sub = document.createElement('p');
  sub.className = 'pm-sub';
  sub.textContent = 'Every locked path is opened by a verifiable proof.';
  const sel = document.createElement('label');
  sel.className = 'pm-difficulty';
  sel.textContent = 'Difficulty: ';
  const select = document.createElement('select');
  select.setAttribute('aria-label', 'Difficulty');
  for (const d of DIFFICULTY_ORDER) {
    const opt = document.createElement('option');
    opt.value = d; opt.textContent = d;
    if (d === (state.difficulty ?? 'medium')) opt.selected = true;
    select.appendChild(opt);
  }
  select.addEventListener('change', () => {
    const d = select.value as Difficulty;
    location.hash = `seed=${encodeURIComponent(seedFromUrl())}&difficulty=${d}`;
    clearSave(localStorage, seedFromUrl());
    state = createGameWithDifficulty(seedFromUrl(), d);
    pendingDoor = null; pendingCapstone = false;
    render();
  });
  sel.appendChild(select);
  const controls = document.createElement('div');
  controls.className = 'pm-controls';
  const copyBtn = document.createElement('button');
  copyBtn.className = 'pm-btn pm-btn-secondary';
  copyBtn.textContent = 'Copy share link';
  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      copyBtn.textContent = 'Copied!';
      setTimeout(() => { copyBtn.textContent = 'Copy share link'; }, 1500);
    } catch { copyBtn.textContent = 'Copy failed'; }
  });
  const newBtn = document.createElement('button');
  newBtn.className = 'pm-btn pm-btn-secondary';
  newBtn.textContent = 'New game';
  newBtn.addEventListener('click', () => {
    const seed = randomSeed();
    clearSave(localStorage, seedFromUrl());
    location.hash = `seed=${encodeURIComponent(seed)}&difficulty=${difficultyFromUrl()}`;
    state = createGameWithDifficulty(seed, difficultyFromUrl());
    pendingDoor = null; pendingCapstone = false;
    render();
  });
  const resetBtn = document.createElement('button');
  resetBtn.className = 'pm-btn pm-btn-secondary';
  resetBtn.textContent = 'Reset progress';
  resetBtn.addEventListener('click', () => {
    clearSave(localStorage, seedFromUrl());
    state = createGameWithDifficulty(seedFromUrl(), difficultyFromUrl());
    pendingDoor = null; pendingCapstone = false;
    render();
  });
  controls.append(copyBtn, newBtn, resetBtn);
  h.append(title, sub, sel, controls);
  return h;
}

function canvasWrap(prefs: ResolvedA11yPrefs): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'pm-canvas-wrap';
  wrap.id = 'pm-main';
  wrap.setAttribute('tabindex', '-1');
  const canvas = document.createElement('canvas');
  canvas.className = 'pm-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `Maze. Player at ${state.position.x},${state.position.y}. Goal at ${state.goal.x},${state.goal.y}. ${state.doors.filter(d => d.locked).length} locked doors.`);
  drawGame(canvas, state, { highContrast: prefs.highContrast });
  wrap.appendChild(canvas);
  return wrap;
}

function statusBar(): HTMLElement {
  const bar = document.createElement('div');
  bar.className = 'pm-status';
  const moves = document.createElement('span');
  moves.textContent = `Moves: ${state.moves}`;
  const status = document.createElement('span');
  status.className = 'pm-status-badge ' + (state.status === 'won' ? 'won' : 'playing');
  status.setAttribute('role', 'status');
  status.textContent = state.status === 'won' ? '🏆 Won' : 'Playing';
  const artifacts = document.createElement('span');
  artifacts.textContent = `Artifacts: ${state.artifacts.length}/${state.doors.length + (state.capstone ? 1 : 0)}`;
  const cap = document.createElement('span');
  cap.className = 'pm-capstone-badge ' + (state.capstone?.locked ? 'locked' : 'unlocked');
  cap.textContent = state.capstone?.locked ? 'Capstone: locked' : 'Capstone: unlocked';
  const capBtn = document.createElement('button');
  capBtn.className = 'pm-btn pm-btn-secondary';
  capBtn.textContent = 'Capstone proof';
  capBtn.addEventListener('click', () => { pendingCapstone = true; pendingDoor = null; render(); });
  bar.append(moves, status, artifacts, cap, capBtn);
  return bar;
}

function promptArea(): HTMLElement {
  const area = document.createElement('div');
  area.className = 'pm-prompt';
  if (pendingCapstone && state.capstone) {
    area.appendChild(capstonePrompt(state.capstone));
  } else if (pendingDoor) {
    area.appendChild(doorPrompt(pendingDoor));
  } else {
    const hint = document.createElement('p');
    hint.className = 'pm-hint';
    hint.textContent = state.status === 'won'
      ? 'You reached the goal! 🎉'
      : 'Use arrow keys / WASD or the on-screen pad to move. Walk into a locked door to open the proof prompt.';
    area.appendChild(hint);
  }
  return area;
}

function doorPrompt(door: Door): HTMLElement {
  const box = document.createElement('div');
  box.className = 'pm-door-prompt';
  const title = document.createElement('div');
  title.className = 'pm-door-title';
  title.textContent = `Door ${door.id} — ${door.challenge.kind} challenge`;
  const hint = document.createElement('div');
  hint.className = 'pm-door-hint';
  hint.textContent = challengeHint(door.challenge);
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'pm-input';
  input.placeholder = inputPlaceholder(door.challenge);
  input.setAttribute('aria-label', 'Proof input');
  const submit = document.createElement('button');
  submit.className = 'pm-btn';
  submit.textContent = 'Submit proof';
  const cancel = document.createElement('button');
  cancel.className = 'pm-btn pm-btn-secondary';
  cancel.textContent = 'Cancel';
  const hintBtn = document.createElement('button');
  hintBtn.className = 'pm-btn pm-btn-secondary';
  hintBtn.textContent = 'Hint';
  const fillBtn = document.createElement('button');
  fillBtn.className = 'pm-btn pm-btn-secondary';
  fillBtn.textContent = 'Auto-fill';
  const hintOut = document.createElement('div');
  hintOut.className = 'pm-hint-out';

  submit.addEventListener('click', () => submitProofFor(door, input.value, hintOut));
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submitProofFor(door, input.value, hintOut); });
  cancel.addEventListener('click', () => { pendingDoor = null; render(); });
  hintBtn.addEventListener('click', () => {
    hintOut.textContent = hintFor(door);
  });
  fillBtn.addEventListener('click', () => {
    const auto = autoFill(door);
    if (auto !== undefined) { input.value = auto; hintOut.textContent = 'Auto-filled — review before submitting.'; }
    else hintOut.textContent = 'No auto-fill available.';
  });

  box.append(title, hint, input, submit, cancel, hintBtn, fillBtn, hintOut);
  setTimeout(() => input.focus(), 0);
  return box;
}

function capstonePrompt(cap: NonNullable<GameState['capstone']>): HTMLElement {
  const box = document.createElement('div');
  box.className = 'pm-door-prompt';
  const title = document.createElement('div');
  title.className = 'pm-door-title';
  title.textContent = 'Capstone — whole-maze proof';
  const hint = document.createElement('div');
  hint.className = 'pm-door-hint';
  hint.textContent = `Target: ${cap.challenge.target.slice(0, 16)}… — submit the canonical maze serialization.`;
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'pm-input';
  input.placeholder = 'canonical maze JSON';
  input.setAttribute('aria-label', 'Capstone proof input');
  const submit = document.createElement('button');
  submit.className = 'pm-btn';
  submit.textContent = 'Submit capstone';
  const cancel = document.createElement('button');
  cancel.className = 'pm-btn pm-btn-secondary';
  cancel.textContent = 'Cancel';
  const fillBtn = document.createElement('button');
  fillBtn.className = 'pm-btn pm-btn-secondary';
  fillBtn.textContent = 'Auto-fill';
  const out = document.createElement('div');
  out.className = 'pm-hint-out';
  submit.addEventListener('click', () => {
    const r = submitCapstone(state, input.value, Date.now());
    state = r.state;
    if (r.entry.ok) { pendingCapstone = false; }
    else out.textContent = `Rejected: ${r.entry.reason}`;
    render();
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit.click(); });
  cancel.addEventListener('click', () => { pendingCapstone = false; render(); });
  fillBtn.addEventListener('click', () => { input.value = capstoneProofFor(state); out.textContent = 'Auto-filled.'; });
  box.append(title, hint, input, submit, cancel, fillBtn, out);
  setTimeout(() => input.focus(), 0);
  return box;
}

function challengeHint(ch: Challenge): string {
  switch (ch.kind) {
    case 'hash': return `Target: ${ch.target.slice(0, 16)}… — find the preimage.`;
    case 'hmac': return `Message: "${ch.message.slice(0, 32)}" — prove knowledge of the key.`;
    case 'merkle': return `Leaf #${ch.index} — submit the Merkle proof (JSON array).`;
    default: return '';
  }
}

function inputPlaceholder(ch: Challenge): string {
  switch (ch.kind) {
    case 'hash': return 'preimage string';
    case 'hmac': return 'key string';
    case 'merkle': return '[{"hash":"…","position":"left"}]';
    default: return '';
  }
}

function merkleLeavesFor(idx: number): string[] {
  const seed = seedFromUrl();
  const cfg = state.difficulty ? difficultyConfig(state.difficulty) : difficultyConfig('medium');
  return Array.from({ length: cfg.merkleLeaves }, (_, i) => `${seed}:door:${idx}:leaf:${i}`);
}

function autoFill(door: Door): string | undefined {
  const idx = Number(door.id.split('-')[1]);
  const seed = seedFromUrl();
  const secret = `${seed}:door:${idx}`;
  const ch = door.challenge;
  if (ch.kind === 'hash') return secret;
  if (ch.kind === 'hmac') return secret;
  if (ch.kind === 'merkle') {
    return JSON.stringify(generateMerkleProof(merkleLeavesFor(idx), ch.index));
  }
  return undefined;
}

function hintFor(door: Door): string {
  const idx = Number(door.id.split('-')[1]);
  const seed = seedFromUrl();
  const secret = `${seed}:door:${idx}`;
  if (door.challenge.kind === 'hash') return `Hint: the preimage is "${secret}"`;
  if (door.challenge.kind === 'hmac') return `Hint: the key is "${secret}"`;
  if (door.challenge.kind === 'merkle') {
    const leaves = merkleLeavesFor(idx);
    return `Hint: leaves are ${leaves.map((l) => `"${l}"`).join(', ')}`;
  }
  return '';
}

function submitProofFor(door: Door, raw: string, hintOut: HTMLElement): void {
  const proof = parseProof(door.challenge, raw);
  if (proof === undefined) {
    hintOut.textContent = 'Could not parse proof.';
    return;
  }
  const r = submitProof(state, door.id, proof, Date.now());
  state = r.state;
  if (r.entry.ok) {
    pendingDoor = null;
    announce(`Proof accepted for door ${door.id}.`);
  } else {
    hintOut.textContent = `Rejected: ${r.entry.reason}`;
    announce(`Proof rejected: ${r.entry.reason}`);
  }
  render();
}

function parseProof(ch: Challenge, raw: string): unknown {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (ch.kind === 'hash') return trimmed;
  if (ch.kind === 'hmac') return signHmacChallenge(ch as any, trimmed);
  if (ch.kind === 'merkle') {
    try { return JSON.parse(trimmed); } catch { return undefined; }
  }
  return trimmed;
}

function logPanel(): HTMLElement {
  const panel = document.createElement('section');
  panel.className = 'pm-log';
  const h = document.createElement('h2');
  h.textContent = 'Verification log';
  panel.appendChild(h);
  if (state.log.entries.length === 0) {
    const p = document.createElement('p');
    p.className = 'pm-empty';
    p.textContent = 'No proofs checked yet.';
    panel.appendChild(p);
    return panel;
  }
  const list = document.createElement('ul');
  for (const e of state.log.entries.slice(-20).reverse()) {
    const li = document.createElement('li');
    li.className = 'pm-log-entry ' + (e.ok ? 'ok' : 'bad');
    li.textContent = `#${e.id} ${e.kind} — ${e.ok ? 'ACCEPT' : 'REJECT'}: ${e.reason}`;
    list.appendChild(li);
  }
  panel.appendChild(list);
  return panel;
}

function artifactsPanel(): HTMLElement {
  const panel = document.createElement('section');
  panel.className = 'pm-artifacts';
  const h = document.createElement('h2');
  h.textContent = 'Artifacts';
  panel.appendChild(h);
  if (state.artifacts.length === 0) {
    const p = document.createElement('p');
    p.className = 'pm-empty';
    p.textContent = 'None yet.';
    panel.appendChild(p);
    return panel;
  }
  const ul = document.createElement('ul');
  for (const a of state.artifacts) {
    const li = document.createElement('li');
    li.textContent = `🏅 ${a}`;
    ul.appendChild(li);
  }
  panel.appendChild(ul);
  return panel;
}

function a11yBar(): HTMLElement {
  const bar = document.createElement('div');
  bar.className = 'pm-controls';
  bar.setAttribute('role', 'group');
  bar.setAttribute('aria-label', 'Accessibility');
  const hc = document.createElement('button');
  hc.className = 'pm-btn pm-btn-secondary';
  const prefs = effectivePrefs();
  hc.textContent = `High contrast: ${prefs.highContrast ? 'on' : 'off'}`;
  hc.setAttribute('aria-pressed', String(prefs.highContrast));
  hc.addEventListener('click', () => {
    a11y = togglePref(a11y, 'highContrast', effectivePrefs());
    savePrefs(localStorage, a11y);
    render();
    announce(`High contrast ${effectivePrefs().highContrast ? 'on' : 'off'}`);
  });
  const rm = document.createElement('button');
  rm.className = 'pm-btn pm-btn-secondary';
  rm.textContent = `Reduced motion: ${prefs.reducedMotion ? 'on' : 'off'}`;
  rm.setAttribute('aria-pressed', String(prefs.reducedMotion));
  rm.addEventListener('click', () => {
    a11y = togglePref(a11y, 'reducedMotion', effectivePrefs());
    savePrefs(localStorage, a11y);
    render();
    announce(`Reduced motion ${effectivePrefs().reducedMotion ? 'on' : 'off'}`);
  });
  bar.append(hc, rm);
  return bar;
}

function bind(): void {
  window.addEventListener('keydown', (e) => {
    if (pendingDoor || pendingCapstone) {
      if (e.key === 'Escape') { pendingDoor = null; pendingCapstone = false; render(); }
      return;
    }
    const dir = keyToDir(e.key);
    if (!dir) return;
    // Don't hijack keys when typing in an input
    const tag = (document.activeElement?.tagName ?? '').toLowerCase();
    if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
    e.preventDefault();
    const r = move(state, dir);
    if (r.outcome.type === 'door-locked') {
      pendingDoor = r.outcome.door;
      state = r.state;
      render();
      announce(`Door ${r.outcome.door.id} locked. Proof required.`);
      return;
    }
    state = r.state;
    if (r.outcome.type === 'won' && state.capstone?.locked && !pendingCapstone) {
      pendingCapstone = true;
      announce('You reached the goal! Capstone proof required.');
    } else {
      if (r.outcome.type === 'won') announce('You reached the goal!');
      else announce(`Moved ${dir}.`);
    }
    render();
  });
}

function keyToDir(key: string): Direction | null {
  switch (key) {
    case 'ArrowUp': case 'w': case 'W': return 'north';
    case 'ArrowDown': case 's': case 'S': return 'south';
    case 'ArrowLeft': case 'a': case 'A': return 'west';
    case 'ArrowRight': case 'd': case 'D': return 'east';
    default: return null;
  }
}

init();
