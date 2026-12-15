// The vows a keeper can take on as New Game+ begins, in the order they are offered.
// Their names are in the locale files (VOW_NAMES); what each asks and gives is
// written out from its numbers, as a blessing's card is. See src/core/vows.ts.

import type { VowDef } from '../core/vows.ts';

export const VOWS: Record<string, VowDef> = {
	// The nights
	longNights: { rules: [{ type: 'nightMoves', moves: 3 }], xp: 1.15 },
	thickShadows: { rules: [{ type: 'monsterHealth', scale: 1.15 }], xp: 1.3 },
	shadesAbroad: { rules: [{ type: 'chainCall', waves: 2 }], xp: 1.15 },
	// The days
	shortDays: { rules: [{ type: 'dayMoves', moves: -5 }], xp: 1.1 },
	famine: { rules: [{ type: 'hunger', add: 1 }], xp: 1.1 },
	// Dusk, the ward and the chests
	scantBlessings: { rules: [{ type: 'offers', count: 2 }], xp: 1.05 },
	thinWard: { rules: [{ type: 'wardShare', share: 0.5 }], xp: 1.05 },
	scarceChests: { rules: [{ type: 'loot', scale: 0.5 }], xp: 1.1 },
};
