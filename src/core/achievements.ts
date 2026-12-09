// Achievements: marks of what a keeper has done, kept for the whole device rather
// than for one saved game. Each is earned once, when its conditions hold. Some are
// earned as an event happens and read its argument, the way a chapter of the story
// does (see story.ts); the rest are earned whenever the game's state shows them,
// such as a count reaching a number. Those can already be earned in a save made
// before there were achievements, so the game also looks for them as a save loads.

import { holds, type Condition, type StoryState } from './story.ts';

export type AchievementCondition =
	| Condition
	// A building of this kind is built
	| { built: string }
	// Every one of these chapters has been told: Sera tells of each monster the
	// first time it comes, so this is how the bestiary is full
	| { toldAll: readonly string[] }
	// At least this many vows are taken on (see vows.ts)
	| { vows: number };

export interface AchievementDef {
	// The event that earns it, when its conditions read the event's argument.
	// Without one, it is earned whenever its conditions hold.
	on?: string;
	if: AchievementCondition[];
	// Kept secret, name and all, until it is earned
	hidden?: boolean;
	// Earned in today's challenge (see daily.ts), and only there: the challenge
	// starts with a village and a keeper the player did not raise themselves
	daily?: boolean;
}

export interface AchievementState extends StoryState {
	// The class names of the buildings built
	built: readonly string[];
	// How many vows this game is played under
	vows: number;
	// Whether this is today's challenge
	daily?: boolean;
}

function met(condition: AchievementCondition, arg: unknown, state: AchievementState): boolean {
	if ('built' in condition) {
		return state.built.includes(condition.built);
	} else if ('toldAll' in condition) {
		return condition.toldAll.every((id) => state.told[id] === true);
	} else if ('vows' in condition) {
		return state.vows >= condition.vows;
	}
	return holds(condition, arg, state);
}

// The achievements not yet earned that are earned now: those of the event, if
// there is one, and those that need no event, in the order they are written
export function earnedNow(defs: Record<string, AchievementDef>, earned: Record<string, unknown>,
	state: AchievementState, event?: string, arg?: unknown): string[] {
	return Object.keys(defs).filter((id) => {
		const def = defs[id];
		return !(id in earned) && (def.daily === true) === (state.daily === true) &&
			(def.on === undefined || def.on === event) && def.if.every((condition) => met(condition, arg, state));
	});
}

// How many of the achievements are earned; anything else kept as earned (such as
// an achievement a later version of the game has dropped) does not count
export function earnedCount(defs: Record<string, AchievementDef>, earned: Record<string, unknown>): number {
	return Object.keys(defs).filter((id) => id in earned).length;
}
