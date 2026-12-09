// The best score of each day's challenge (src/core/daily.ts) played on this
// device. Like the achievements, it belongs to no saved game, so it is kept apart
// from the saves. Only the most recent days are kept.

import { type DailyScore, isDayKey } from '../core/daily.ts';

const KEY = 'daily';
const VERSION = 1;
const DAYS_KEPT = 30;

// A day's best, and whether the keeper lasted every night of it
export interface DailyResult extends DailyScore {
	lasted: boolean;
}

export type DailyBests = Record<string, DailyResult>;

// The few calls of localStorage this needs, so tests can pass their own
export type DailyStorage = Pick<Storage, 'getItem' | 'setItem'>;

function isResult(value: unknown): value is DailyResult {
	if (typeof value !== 'object' || value === null) {
		return false;
	}
	const result = value as Record<string, unknown>;
	return ['felled', 'gathered', 'health', 'total'].every((key) => typeof result[key] === 'number' &&
		Number.isFinite(result[key])) && typeof result.lasted === 'boolean';
}

// The best of each day played on this device; nothing, if nothing is kept or what
// is kept is damaged
export function readBests(storage: DailyStorage | null): DailyBests {
	const bests: DailyBests = {};
	try {
		const data: unknown = JSON.parse(storage?.getItem(KEY) ?? 'null');
		const kept = typeof data === 'object' && data !== null ? (data as { bests?: unknown }).bests : null;
		if (typeof kept === 'object' && kept !== null && !Array.isArray(kept)) {
			for (const [day, result] of Object.entries(kept)) {
				if (isDayKey(day) && isResult(result)) {
					bests[day] = result;
				}
			}
		}
	} catch {
		// Damaged, or storage is unavailable, as in some private browsing modes
	}
	return bests;
}

// Keeps a result of a day's challenge, if it is the best of that day, and says
// what the best is now and whether this was it. What is kept is read again first,
// so a better score from another tab is not written over.
export function keepResult(storage: DailyStorage | null, day: string, result: DailyResult):
	{ best: DailyResult; isBest: boolean } {
	const bests = readBests(storage);
	const before = bests[day];
	if (before !== undefined && before.total >= result.total) {
		return { best: before, isBest: false };
	}
	bests[day] = result;
	const kept = Object.fromEntries(Object.keys(bests).sort().slice(-DAYS_KEPT).map((key) => [key, bests[key]]));
	try {
		storage?.setItem(KEY, JSON.stringify({ version: VERSION, bests: kept }));
	} catch {
		// Storage is full or unavailable: the score is the best for as long as the page is open
	}
	return { best: result, isBest: true };
}
