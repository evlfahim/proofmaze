// Seeded maze generator (recursive backtracker / DFS).
// Deterministic: same seed + dimensions => identical maze.

export interface MazeCell {
  x: number;
  y: number;
  north: boolean; // wall present
  east: boolean;
  south: boolean;
  west: boolean;
}

export interface Maze {
  seed: string;
  width: number;
  height: number;
  cells: MazeCell[]; // row-major
}

export function hashSeed(seed: string): number {
  // FNV-1a 32-bit
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function mulberry32(a: number): () => number {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function cellIndex(maze: Maze, x: number, y: number): number {
  return y * maze.width + x;
}

export function inBounds(maze: Maze, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < maze.width && y < maze.height;
}

export function generateMaze(seed: string, width = 15, height = 15): Maze {
  if (width < 2 || height < 2) throw new Error('maze must be at least 2x2');
  const rand = mulberry32(hashSeed(seed));
  const cells: MazeCell[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      cells.push({ x, y, north: true, east: true, south: true, west: true });
    }
  }
  const visited = new Array<boolean>(width * height).fill(false);
  const stack: number[] = [0];
  visited[0] = true;
  while (stack.length > 0) {
    const idx = stack[stack.length - 1]!;
    const cell = cells[idx]!;
    const options: { nx: number; ny: number; dir: 'north' | 'east' | 'south' | 'west' }[] = [];
    if (cell.y > 0 && !visited[idx - width]) options.push({ nx: cell.x, ny: cell.y - 1, dir: 'north' });
    if (cell.x < width - 1 && !visited[idx + 1]) options.push({ nx: cell.x + 1, ny: cell.y, dir: 'east' });
    if (cell.y < height - 1 && !visited[idx + width]) options.push({ nx: cell.x, ny: cell.y + 1, dir: 'south' });
    if (cell.x > 0 && !visited[idx - 1]) options.push({ nx: cell.x - 1, ny: cell.y, dir: 'west' });
    if (options.length === 0) { stack.pop(); continue; }
    const pick = options[Math.floor(rand() * options.length)]!;
    const ni = cellIndex({ width } as Maze, pick.nx, pick.ny);
    const ncell = cells[ni]!;
    // knock down shared wall
    if (pick.dir === 'north') { cell.north = false; ncell.south = false; }
    if (pick.dir === 'south') { cell.south = false; ncell.north = false; }
    if (pick.dir === 'east') { cell.east = false; ncell.west = false; }
    if (pick.dir === 'west') { cell.west = false; ncell.east = false; }
    visited[ni] = true;
    stack.push(ni);
  }
  return { seed, width, height, cells };
}

export interface Neighbor { x: number; y: number; dir: 'north' | 'east' | 'south' | 'west' }

export function openNeighbors(maze: Maze, x: number, y: number): Neighbor[] {
  const cell = maze.cells[cellIndex(maze, x, y)];
  if (!cell) return [];
  const out: Neighbor[] = [];
  if (!cell.north && y > 0) out.push({ x, y: y - 1, dir: 'north' });
  if (!cell.east && x < maze.width - 1) out.push({ x: x + 1, y, dir: 'east' });
  if (!cell.south && y < maze.height - 1) out.push({ x, y: y + 1, dir: 'south' });
  if (!cell.west && x > 0) out.push({ x: x - 1, y, dir: 'west' });
  return out;
}

export function reachableFrom(maze: Maze, sx: number, sy: number): boolean[] {
  const seen = new Array<boolean>(maze.width * maze.height).fill(false);
  const q: [number, number][] = [[sx, sy]];
  seen[cellIndex(maze, sx, sy)] = true;
  while (q.length > 0) {
    const [x, y] = q.shift()!;
    for (const n of openNeighbors(maze, x, y)) {
      const i = cellIndex(maze, n.x, n.y);
      if (!seen[i]) { seen[i] = true; q.push([n.x, n.y]); }
    }
  }
  return seen;
}
