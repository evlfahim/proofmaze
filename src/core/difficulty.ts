// Difficulty tiers: maze size, door count, Merkle leaf count, capstone.

export type Difficulty = 'easy' | 'medium' | 'hard';

export interface DifficultyConfig {
  name: Difficulty;
  width: number;
  height: number;
  doorCount: number;
  merkleLeaves: number;
  capstone: boolean;
}

export const DIFFICULTIES: Record<Difficulty, DifficultyConfig> = {
  easy: { name: 'easy', width: 9, height: 9, doorCount: 2, merkleLeaves: 4, capstone: true },
  medium: { name: 'medium', width: 15, height: 15, doorCount: 3, merkleLeaves: 8, capstone: true },
  hard: { name: 'hard', width: 21, height: 21, doorCount: 5, merkleLeaves: 16, capstone: true },
};

export const DIFFICULTY_ORDER: Difficulty[] = ['easy', 'medium', 'hard'];

export function isDifficulty(v: unknown): v is Difficulty {
  return v === 'easy' || v === 'medium' || v === 'hard';
}

export function difficultyConfig(d: Difficulty): DifficultyConfig {
  return DIFFICULTIES[d];
}
