import { validatePuzzle } from './puzzle-model.ts';
import type { Difficulty, Puzzle } from './puzzle-model.ts';
import { isRecord } from '../../../core/validation.ts';

export type Direction = [row: number, column: number];
export interface WordPlacement { word: string; start: number; end: number }
export interface FoundWord extends WordPlacement { revealed?: true }
export interface Game {
  rows: string[];
  placements: WordPlacement[];
  found: FoundWord[];
  // Exact pool subset belonging to this generated layout (legacy boards omit it).
  selectedWords?: string[];
  // Revealed clue answers stay visible until this board is replaced.
  revealedAnswers?: string[];
  // True once this generated layout has been solved, even after Start over.
  completed?: true;
  // The current attempt was surrendered; unanswered words score zero.
  gaveUp?: true;
}

export function hasCompletedBoard(game?: Game): boolean {
  return !!game && (game.completed === true ||
    (game.placements.length > 0 && game.found.length === game.placements.length));
}

export function isFinishedGame(game?: Game): boolean {
  return !!game && (game.gaveUp === true ||
    (game.placements.length > 0 && game.found.length === game.placements.length));
}

export function wordScore(game: Game, word: string): 0 | 0.5 | 1 {
  const found = game.found.find((entry) => entry.word === word);
  if (found?.revealed || game.revealedAnswers?.includes(word)) return 0.5;
  return found ? 1 : 0;
}

export function boardScore(game: Game): { earned: number; possible: number } {
  return {
    earned: game.placements.reduce((sum, placement) => sum + wordScore(game, placement.word), 0),
    possible: game.placements.length,
  };
}

export function directionsFor(difficulty: Difficulty): Direction[] {
  const forward: Direction[] = [[0, 1], [1, 0]];
  if (difficulty !== 'easy') forward.push([1, 1], [-1, 1]);
  return difficulty === 'hard' ? [...forward, ...forward.map(([r, c]): Direction => [-r, -c])] : forward;
}

export function lineCells(start: number | null, end: number | null, size: number): number[] {
  if (start === null || end === null) return [];
  if (![start, end].every((cell) => Number.isInteger(cell) && cell >= 0 && cell < size * size)) return [];
  const row = Math.floor(start / size);
  const col = start % size;
  const dr = Math.floor(end / size) - row;
  const dc = end % size - col;
  if (dr && dc && Math.abs(dr) !== Math.abs(dc)) return [];
  const length = Math.max(Math.abs(dr), Math.abs(dc)) + 1;
  return Array.from({ length }, (_, index) =>
    (row + Math.sign(dr) * index) * size + col + Math.sign(dc) * index);
}

export function wordOnLine(rows: readonly string[], start: number, end: number): string {
  const size = rows.length;
  return lineCells(start, end, size).map((cell) => rows[Math.floor(cell / size)][cell % size]).join('');
}

// Validate stored boards directly so backup imports never have to regenerate puzzles.
export function validateGame(puzzle: unknown, game: unknown): asserts game is Game {
  validatePuzzle(puzzle);
  const { size, words, difficulty, selection } = puzzle;
  if (!isRecord(game) ||
      !['rows', 'placements', 'found'].every((key) => Object.hasOwn(game, key)) ||
      Object.keys(game).some((key) => !['rows', 'placements', 'found', 'completed', 'revealedAnswers', 'selectedWords', 'gaveUp'].includes(key)) ||
      (Object.hasOwn(game, 'completed') && game.completed !== true) ||
      (Object.hasOwn(game, 'gaveUp') && game.gaveUp !== true) ||
      !Array.isArray(game.rows) || game.rows.length !== size ||
      game.rows.some((row) => typeof row !== 'string' || row.length !== size || !/^[A-Z]+$/.test(row)) ||
      !Array.isArray(game.placements) ||
      !Array.isArray(game.found)) {
    throw new Error('The saved word search grid or progress is invalid.');
  }
  const selected = game.selectedWords;
  if (selection) {
    if (!Array.isArray(selected) || selected.length < selection.min ||
        selected.length > selection.max || new Set(selected).size !== selected.length ||
        selected.some((word: unknown) => typeof word !== 'string' || !words.includes(word))) {
      throw new Error('The saved word search contains an invalid random word selection.');
    }
  } else if (Object.hasOwn(game, 'selectedWords')) {
    throw new Error('This word search does not use random word selection.');
  }
  const activeWords: string[] = selection ? selected as string[] : words;
  if (game.placements.length !== activeWords.length ||
      game.found.length > activeWords.length ||
      (game.gaveUp === true && game.found.length === activeWords.length)) {
    throw new Error('The saved word search has an incorrect number of active words.');
  }
  if (Object.hasOwn(game, 'revealedAnswers')) {
    const revealedAnswers = game.revealedAnswers;
    if (!Array.isArray(revealedAnswers) ||
        revealedAnswers.length > words.length ||
        revealedAnswers.some((word: unknown) => typeof word !== 'string' || !words.includes(word)) ||
        new Set(revealedAnswers).size !== revealedAnswers.length) {
      throw new Error('The saved word search contains invalid revealed answers.');
    }
  }
  const rows = game.rows as string[];
  function checkLines(lines: unknown[], isSolution: boolean): void {
    const seen = new Set<string>();
    for (const line of lines) {
      if (!isRecord(line) ||
          !['word', 'start', 'end'].every((key) => Object.hasOwn(line, key)) ||
          Object.keys(line).some((key) =>
            !['word', 'start', 'end', ...(!isSolution ? ['revealed'] : [])].includes(key)) ||
          (Object.hasOwn(line, 'revealed') && (isSolution || line.revealed !== true)) ||
          typeof line.word !== 'string' ||
          typeof line.start !== 'number' || typeof line.end !== 'number' ||
          !activeWords.includes(line.word) || seen.has(line.word)) {
        throw new Error('The saved word search contains invalid or duplicate word locations.');
      }
      const text = wordOnLine(rows, line.start, line.end);
      if (text !== line.word && (isSolution || [...text].reverse().join('') !== line.word)) {
        throw new Error('A saved word location does not match the grid.');
      }
      if (isSolution) {
        const dr = Math.sign(Math.floor(line.end / size) - Math.floor(line.start / size));
        const dc = Math.sign(line.end % size - line.start % size);
        if (!directionsFor(difficulty).some(([r, c]) => dr === r && dc === c)) {
          throw new Error('A saved word direction does not match the difficulty.');
        }
      }
      seen.add(line.word);
    }
  }
  checkLines(game.placements, true);
  checkLines(game.found, false);
  const placementWords = new Set((game.placements as WordPlacement[]).map((entry) => entry.word));
  if (activeWords.some((word) => !placementWords.has(word))) {
    throw new Error('The saved word search is missing selected answers.');
  }
}

export function matchSelection(puzzle: Puzzle, game: Game, start: number, end: number): WordPlacement | null {
  const text = wordOnLine(game.rows, start, end);
  const reversed = [...text].reverse().join('');
  const matches = (game.selectedWords ?? puzzle.words)
    .filter((entry) => entry === text || entry === reversed);
  const word = matches.find((entry) => !game.found.some((found) => found.word === entry)) ?? matches[0];
  return word ? { word, start, end } : null;
}
