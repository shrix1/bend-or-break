/**
 * The numbers of a match.
 * forgive: how much of the outline is let off all round, in body heights (0.017 is about 3 cm); the same on every level.
 * least: share of the body that has to be in the steel to count as a hit.
 */
export const RULES = { start: 100, full: 200, clear: 10, hit: 20, floor: 10, forgive: 0.017, least: 0.003 };
export const ROUNDS = ['EASY', 'MEDIUM', 'HARD'] as const;
export const COLOURS: [number, number] = [0xe23a22, 0x1f5fe0];
