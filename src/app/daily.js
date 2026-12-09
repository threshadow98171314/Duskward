import E from './eventmanager.js';
import State from './gamestate.js';
import DailyGraphics from './graphics/daily.js';
import { DAILY } from '../content/daily.ts';
import { challengeOver, dailyScore, nightsLasted } from '../core/daily.ts';
import { deviceStorage } from '../platform/achievements.ts';
import { keepResult } from '../platform/daily.ts';

// Today's challenge at work (src/core/daily.ts). It ends at the dawn after its last
// night, or where the keeper falls: the game holds, the score is kept if it is the
// best of the day on this device, and the result comes up to share.

var over = false;

function end(lasted) {
	if(over || !State.daily) {
		return;
	}
	over = true;
	E.trigger('hold');
	var counts = State.counts || {};
	var score = dailyScore(DAILY, {
		felled: counts.KILLED || 0,
		gathered: counts.GATHERED || 0,
		health: lasted ? State.health : 0
	});
	var result = {
		felled: score.felled,
		gathered: score.gathered,
		health: score.health,
		total: score.total,
		lasted: lasted
	};
	var kept = keepResult(deviceStorage(), State.daily.day, result);
	if(lasted) {
		E.trigger('dailyDone', [score.total]);
	}
	DailyGraphics.showResult({
		day: State.daily.day,
		vow: State.vows[0],
		result: result,
		nights: nightsLasted(State.daily.startDay, State.dayNumber),
		best: kept.best,
		isBest: kept.isBest
	});
}

export default {
	init: function() {
		over = false;
		E.bind('dayBreak', function() {
			if(State.daily && challengeOver(DAILY, State.daily.startDay, State.dayNumber)) {
				end(true);
			}
		});
		E.bind('dailyFell', function() {
			end(false);
		});
	},

	// Whether today's challenge has ended, and nothing more should come up over its result
	over: function() {
		return over;
	}
};
