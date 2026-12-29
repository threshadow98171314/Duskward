import Graphics from './graphics.js';
import BlessingGraphics from './blessings.js';
import { chooseVows } from '../../ui/vows.ts';
import { VOWS } from '../../content/vows.ts';
import { vowXp } from '../../core/vows.ts';

// The vows to take on as New Game+ begins, put by Sera over the end of the game
// (src/ui/vows.ts), each with what it asks and the experience it gives back.

function G() {
	return Graphics;
}

// An experience scale, as it is written: ×1.15, ×2.52
function scale(value) {
	return String(Math.round(value * 100) / 100);
}

export default {
	// done(vows) with the vows taken on, or done(null) if the keeper turned back.
	// The vows of the game before are picked to begin with.
	choose: function(before, done) {
		var names = G().getText('VOW_NAMES');
		chooseVows(Graphics.layer(), {
			speaker: G().getText('SERA'),
			text: G().getText('VOW_CHOICE'),
			vows: Object.keys(VOWS).map(function(id) {
				return {
					id: id,
					name: names[id],
					asks: VOWS[id].rules.map(BlessingGraphics.describe).join(G().getText('LIST_JOIN')),
					gives: G().getText('BOON_XP_UP', scale(VOWS[id].xp))
				};
			}),
			picked: before || [],
			total: function(picked) {
				return picked.length == 0 ? G().getText('VOWS_NONE') :
					G().getText('VOWS_TOTAL', picked.length, scale(vowXp(VOWS, picked)));
			},
			begin: G().getText('VOWS_BEGIN'),
			back: G().getText('VOWS_BACK')
		}, done);
	}
};
