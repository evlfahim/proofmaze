// Browser UI controller: wires the core game to the DOM.
import {
  createGame, move, submitProof, doorAt, serializeGame, deserializeGame,
  type GameState, type Direction, type Door,
} from '../core/game.js';
import { signHmacChallenge, generateMerkleProof, type Challenge } from '../core/proofs.js';
import { drawGame } from './renderer.js';

const app = document.getElementById('app')!;

let state: GameState = createGame('proofmaze', 15, 15, 3);
let pendingDoor: Door | null = null;

function seedFromUrl(): string {
  const m = location.hash.match(/seed=([^&]+)/);
  return m ? decodeURIComponent(m[1]!) : 'proofmaze';
}

function init(): void {
  state = createGame(seedFromUrl(), 15, 15, 3);
  render();
  bind();
}

function render(): void {
  app.innerHTML = '';
  app.appendChild(header());
  app.appendChild(canvasWrap());
  app.appendChild(statusBar());
  app.appendChild(promptArea());
  app.appendChild(logPanel());
  app.appendChild(artifactsPanel());
  app.appendChild(pad());
}

function pad(): HTMLElement {
  const pad = document.createElement('div');
  pad.className = 'pm-pad';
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
      return;
    }
    state = r.state;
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
  h.append(title, sub);
  return h;
}

function canvasWrap(): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'pm-canvas-wrap';
  const canvas = document.createElement('canvas');
  canvas.className = 'pm-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Maze');
  drawGame(canvas, state);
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
  status.textContent = state.status === 'won' ? '🏆 Won' : 'Playing';
  const artifacts = document.createElement('span');
  artifacts.textContent = `Artifacts: ${state.artifacts.length}/${state.doors.length}`;
  bar.append(moves, status, artifacts);
  return bar;
}

function promptArea(): HTMLElement {
  const area = document.createElement('div');
  area.className = 'pm-prompt';
  if (pendingDoor) {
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

function autoFill(door: Door): string | undefined {
  const idx = Number(door.id.split('-')[1]);
  const seed = seedFromUrl();
  const secret = `${seed}:door:${idx}`;
  const ch = door.challenge;
  if (ch.kind === 'hash') return secret;
  if (ch.kind === 'hmac') return secret;
  if (ch.kind === 'merkle') {
    const leaves = [`${seed}:door:${idx}:leaf:0`, `${seed}:door:${idx}:leaf:1`, `${seed}:door:${idx}:leaf:2`, `${seed}:door:${idx}:leaf:3`];
    return JSON.stringify(generateMerkleProof(leaves, ch.index));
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
    const leaves = [`${seed}:door:${idx}:leaf:0`, `${seed}:door:${idx}:leaf:1`, `${seed}:door:${idx}:leaf:2`, `${seed}:door:${idx}:leaf:3`];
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
  } else {
    hintOut.textContent = `Rejected: ${r.entry.reason}`;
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

function bind(): void {
  window.addEventListener('keydown', (e) => {
    if (pendingDoor) {
      if (e.key === 'Escape') { pendingDoor = null; render(); }
      return;
    }
    const dir = keyToDir(e.key);
    if (!dir) return;
    e.preventDefault();
    const r = move(state, dir);
    if (r.outcome.type === 'door-locked') {
      pendingDoor = r.outcome.door;
      state = r.state;
      render();
      return;
    }
    state = r.state;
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
