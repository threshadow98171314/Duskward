// The achievements earned on this device. They belong to every saved game at
// once, so they are kept apart from the saves: deleting a save keeps them, and a
// save's code carries none of them.

const KEY = 'achievements';
const VERSION = 1;

// When each achievement was earned, in milliseconds since 1970
export type Earned = Record<string, number>;

// The few calls of localStorage this needs, so tests can pass their own
export type AchievementStorage = Pick<Storage, 'getItem' | 'setItem'>;

// What this device has earned. Nothing, if it has nothing kept or what it kept
// is damaged.
export function readEarned(storage: AchievementStorage | null): Earned {
	const earned: Earned = {};
	try {
		const data: unknown = JSON.parse(storage?.getItem(KEY) ?? 'null');
		const kept = typeof data === 'object' && data !== null ? (data as { earned?: unknown }).earned : null;
		if (typeof kept === 'object' && kept !== null && !Array.isArray(kept)) {
			for (const [id, at] of Object.entries(kept)) {
				if (typeof at === 'number' && Number.isFinite(at)) {
					earned[id] = at;
				}
			}
		}
	} catch {
		// Damaged, or storage is unavailable, as in some private browsing modes
	}
	return earned;
}

// Keeps these as earned now, and returns everything earned. What is kept is read
// again first, so another tab's achievements are not written over; one earned
// before keeps the day it was first earned.
export function keepEarned(storage: AchievementStorage | null, ids: readonly string[], now: number): Earned {
	const earned = readEarned(storage);
	for (const id of ids) {
		if (!(id in earned)) {
			earned[id] = now;
		}
	}
	try {
		storage?.setItem(KEY, JSON.stringify({ version: VERSION, earned }));
	} catch {
		// Storage is full or unavailable: they are earned for as long as the page is open
	}
	return earned;
}

// The page's storage, if it has any it can use
export function deviceStorage(): AchievementStorage | null {
	try {
		return typeof localStorage === 'undefined' ? null : localStorage;
	} catch {
		return null;
	}
}
