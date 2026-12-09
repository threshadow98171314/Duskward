// Today's challenge (src/core/daily.ts): three nights from the sixth day, for a
// keeper of the fifth level, in a village with its home, its workshops, the
// lighthouse and the altar already standing.

import type { DailyDef } from '../core/daily.ts';

export const DAILY: DailyDef = {
	nights: 3,
	day: 6,
	level: 5,
	village: ['shack', 'house', 'bricklayer', 'weaver', 'blacksmith', 'sawmill', 'lighthouse', 'altar'],
	points: { felled: 10, gathered: 1, health: 5 },
};
