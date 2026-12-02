// Canvas maze renderer. Framework-agnostic: takes a GameState, draws it.
import type { GameState } from '../core/game.js';

export const CELL = 28;

export function canvasSize(state: GameState): { w: number; h: number } {
  return { w: state.maze.width * CELL, h: state.maze.height * CELL };
}

export function drawGame(canvas: HTMLCanvasElement, state: GameState, opts: { highContrast?: boolean } = {}): void {
  const hc = opts.highContrast === true;
  const { w, h } = canvasSize(state);
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // background
  ctx.fillStyle = hc ? '#000000' : '#0f1420';
  ctx.fillRect(0, 0, w, h);

  // cells
  for (const cell of state.maze.cells) {
    const x = cell.x * CELL, y = cell.y * CELL;
    ctx.fillStyle = hc ? '#111111' : '#161d2e';
    ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
  }

  // walls
  ctx.strokeStyle = hc ? '#ffffff' : '#3b4a6b';
  ctx.lineWidth = 2;
  for (const cell of state.maze.cells) {
    const x = cell.x * CELL, y = cell.y * CELL;
    ctx.beginPath();
    if (cell.north) { ctx.moveTo(x, y); ctx.lineTo(x + CELL, y); }
    if (cell.south) { ctx.moveTo(x, y + CELL); ctx.lineTo(x + CELL, y + CELL); }
    if (cell.west) { ctx.moveTo(x, y); ctx.lineTo(x, y + CELL); }
    if (cell.east) { ctx.moveTo(x + CELL, y); ctx.lineTo(x + CELL, y + CELL); }
    ctx.stroke();
  }

  // goal
  const gx = state.goal.x * CELL + CELL / 2, gy = state.goal.y * CELL + CELL / 2;
  ctx.fillStyle = hc ? '#ffff00' : '#f5c542';
  ctx.beginPath();
  ctx.arc(gx, gy, CELL * 0.28, 0, Math.PI * 2);
  ctx.fill();

  // doors
  for (const d of state.doors) {
    const cx = d.x * CELL + CELL / 2, cy = d.y * CELL + CELL / 2;
    ctx.fillStyle = hc ? (d.locked ? '#ff6666' : '#00ff66') : (d.locked ? '#e05252' : '#3ecf6e');
    ctx.beginPath();
    ctx.arc(cx, cy, CELL * 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = hc ? '#000000' : '#0f1420';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // player
  const px = state.position.x * CELL + CELL / 2, py = state.position.y * CELL + CELL / 2;
  ctx.fillStyle = hc ? '#00ffff' : '#4da3ff';
  ctx.beginPath();
  ctx.arc(px, py, CELL * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = hc ? '#ffffff' : '#ffffff';
  ctx.lineWidth = 2;
  ctx.stroke();
}
