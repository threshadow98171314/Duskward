// Vows: rules the keeper takes on for a whole game of New Game+, making the long
// night harder in return for more experience. A vow's rules are of two kinds. Some
// are the boons a blessing or an omen brings for a night (see blessings.ts), which
// a vow brings every night. The rest change the day, the dusk or the ward.

import type { Boon } from './blessings.ts';

export type Rule =
	| Boon
	// Moves added to each day (taken away if negative)
	| { type: 'dayMoves'; moves: number }
	// Health lost to hunger with each move by day, on top of the one there always is
	| { type: 'hunger'; add: number }
	// How many blessings Sera offers at dusk
	| { type: 'offers'; count: number }
	// The share of its full strength the ward can hold
	| { type: 'wardShare'; share: number };

export interface VowDef {
	// What the vow asks of the keeper
	rules: Rule[];
	// What it gives back: experience, as a scale
	xp: number;
}

// What the vows taken add up to
export interface VowRules {
	// The boons of every night, the vows' experience among them
	night: Boon[];
	dayMoves: number;
	hunger: number;
	// The blessings offered at dusk, if a vow says
	offers: number | null;
	wardShare: number;
}

// A day keeps at least this many moves, whatever the vows
export const FEWEST_DAY_MOVES = 10;

// What these vows change. A vow the game does not have (from a save of a later
// version, or a damaged one) changes nothing.
export function vowRules(defs: Record<string, VowDef>, vows: readonly unknown[]): VowRules {
	const rules: VowRules = { night: [], dayMoves: 0, hunger: 0, offers: null, wardShare: 1 };
	for (const id of knownVows(defs, vows)) {
		const def = defs[id];
		rules.night.push({ type: 'xp', scale: def.xp });
		for (const rule of def.rules) {
			switch (rule.type) {
				case 'dayMoves':
					rules.dayMoves += rule.moves;
					break;
				case 'hunger':
					rules.hunger += rule.add;
					break;
				case 'offers':
					rules.offers = Math.min(rules.offers ?? rule.count, rule.count);
					break;
				case 'wardShare':
					rules.wardShare *= rule.share;
					break;
				default:
					rules.night.push(rule);
			}
		}
	}
	return rules;
}

// The vows among these the game has, each once, in the order the game lists them
export function knownVows(defs: Record<string, VowDef>, vows: readonly unknown[]): string[] {
	return Object.keys(defs).filter((id) => vows.includes(id));
}

// The experience these vows give, as one scale
export function vowXp(defs: Record<string, VowDef>, vows: readonly unknown[]): number {
	return knownVows(defs, vows).reduce((scale, id) => scale * defs[id].xp, 1);
}
