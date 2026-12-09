// Today's challenge: a short game that is the same for everyone on the same day.
// The date gives the seeds: of the board, of each night's blessings and omen, and
// of the one vow the day is played under (see vows.ts). The keeper starts in a
// village already standing (src/content/daily.ts) and plays until the dawn after
// the last night, or until they fall. The monsters felled, the resources gathered
// and the health left make the score. Nothing of it is saved but the best score of
// each day (src/platform/daily.ts).

import { createRandom } from './random.ts';

export interface DailyDef {
	// How many nights the challenge lasts
	nights: number;
	// The day of the game it starts on, and the keeper's level
	day: number;
	level: number;
	// The buildings standing, by class name: an upgrade with the building it replaced
	village: string[];
	// What each monster felled, each resource gathered and each point of health left is worth
	points: { felled: number; gathered: number; health: number };
}

// A day, as the challenge knows it: 2026-12-09, by the player's own calendar
export function dayKey(date: Date): string {
	const pad = (n: number) => String(n).padStart(2, '0');
	return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
}

export function isDayKey(key: string): boolean {
	return /^\d{4}-\d{2}-\d{2}$/.test(key);
}

// A seed for a day, the same everywhere and every time; each part of the day (the
// board, the nights) has its own (FNV-1a over the day and the part)
export function daySeed(key: string, part: string): number {
	const text = key + ':' + part;
	let hash = 0x811c9dc5;
	for (let i = 0; i < text.length; i++) {
		hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
	}
	return hash >>> 0;
}

const DAY_MS = 24 * 60 * 60 * 1000;

// The vow a day is played under, one of these. The days go in runs of as many days
// as there are vows, and each vow comes up once in each run, in an order of the
// run's own: no vow waits long for its day.
export function dayVow(vows: readonly string[], key: string): string {
	const [year, month, date] = key.split('-').map(Number);
	const day = Math.floor(Date.UTC(year, month - 1, date) / DAY_MS);
	if (!Number.isFinite(day)) {
		return vows[0];
	}
	const run = Math.floor(day / vows.length);
	const order = [...vows];
	const random = createRandom(daySeed('run ' + run, 'vow'));
	for (let i = order.length - 1; i > 0; i--) {
		const j = random.int(i + 1);
		[order[i], order[j]] = [order[j], order[i]];
	}
	return order[day - run * vows.length];
}

// The day of the challenge, from 1, on a day of the game
export function challengeDay(startDay: number, day: number): number {
	return day - startDay + 1;
}

// The nights the keeper has seen through: one for each dawn since the start
export function nightsLasted(startDay: number, day: number): number {
	return Math.max(0, day - startDay);
}

// Whether the challenge is over: the dawn after its last night has come
export function challengeOver(def: DailyDef, startDay: number, day: number): boolean {
	return nightsLasted(startDay, day) >= def.nights;
}

export interface DailyTally {
	felled: number;
	gathered: number;
	health: number;
}

export interface DailyScore extends DailyTally {
	total: number;
}

export function dailyScore(def: DailyDef, tally: DailyTally): DailyScore {
	const count = (value: number) => Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
	const felled = count(tally.felled), gathered = count(tally.gathered), health = count(tally.health);
	return {
		felled,
		gathered,
		health,
		total: felled * def.points.felled + gathered * def.points.gathered + health * def.points.health,
	};
}

// The village as it stands: each of its buildings, and whether an upgrade in the
// village stands in its place
export function standingVillage(village: readonly string[], replaces: (className: string) => string | undefined):
	{ className: string; obsolete: boolean }[] {
	const replaced = new Set(village.map(replaces));
	return village.map((className) => ({ className, obsolete: replaced.has(className) }));
}
