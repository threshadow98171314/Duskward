// The achievements, in the order the records list them. Their names, and what
// each one asks of the keeper, are in the locale files (ACHIEVEMENTS). How they are
// earned is in src/core/achievements.ts; the game events they listen for are in
// src/app/achievements.js.

import type { AchievementDef } from '../core/achievements.ts';
import { MAX_LEVEL } from '../core/progress.ts';
import { BOSSES } from './bosses.ts';
import { MONSTERS } from './monsters.ts';
import { VOWS } from './vows.ts';

// The score of today's challenge that earns its second achievement
export const DAILY_HIGH = 1500;

// Sera tells of every monster the first time it comes, and of each boss as it
// arrives: once all of that is told, the bestiary is full
export const EVERY_MONSTER = [...Object.keys(MONSTERS).map((kind) => 'monster_' + kind), ...Object.keys(BOSSES)];

export const ACHIEVEMENTS: Record<string, AchievementDef> = {
	// The nights
	firstNight: { if: [{ count: 'NIGHTS', atLeast: 1 }] },
	tenInARow: { if: [{ count: 'ROW', atLeast: 10 }] },
	fiftyNights: { if: [{ count: 'NIGHTS', atLeast: 50 }] },
	unscathed: { on: 'nightUnscathed', if: [] },
	level10: { if: [{ atLeastLevel: 10 }] },
	topLevel: { if: [{ atLeastLevel: MAX_LEVEL }] },

	// The village
	castle: { if: [{ built: 'castle' }] },
	tower: { if: [{ built: 'tower' }] },
	lighthouse: { if: [{ built: 'lighthouse3' }] },
	altar: { if: [{ built: 'altar3' }] },

	// The board
	chain10: { if: [{ count: 'CHAIN', atLeast: 10 }] },
	bounty6: { on: 'bounty', if: [{ argAtLeast: 6 }] },

	// The fights
	horde: { if: [{ count: 'ATONCE', atLeast: 10 }] },
	hunter: { if: [{ count: 'KILLED', atLeast: 500 }] },
	spells: { if: [{ count: 'CAST', atLeast: 30 }] },
	loot: { if: [{ count: 'LOOT', atLeast: 30 }] },
	bestiary: { if: [{ toldAll: EVERY_MONSTER }] },
	dragon: { if: [{ count: 'DRAGONS', atLeast: 1 }] },
	eclipse: { if: [{ count: 'ECLIPSES', atLeast: 1 }] },

	// The choices, and how the story ends
	traveler: { if: [{ flag: 'traveler', is: 'stayed' }] },
	envoy: { if: [{ flag: 'envoy', is: 'refused' }], hidden: true },
	endingSky: { if: [{ flag: 'ending', is: 'sky' }] },
	endingValley: { if: [{ flag: 'ending', is: 'valley' }] },
	endingCult: { if: [{ flag: 'ending', is: 'cult' }], hidden: true },
	newGamePlus: { if: [{ count: 'PRESTIGE', atLeast: 1 }] },

	// New Game+ under vows
	firstVow: { if: [{ vows: 1 }] },
	threeVows: { on: 'eclipseFalls', if: [{ vows: 3 }] },
	everyVow: { on: 'eclipseFalls', if: [{ vows: Object.keys(VOWS).length }] },

	// Today's challenge, which its score ends
	dailyDone: { on: 'dailyDone', if: [], daily: true },
	dailyHigh: { on: 'dailyDone', if: [{ argAtLeast: DAILY_HIGH }], daily: true },
};
