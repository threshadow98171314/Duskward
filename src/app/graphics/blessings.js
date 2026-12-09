import Graphics from './graphics.js';
import { offerChoice } from '../../ui/choices.ts';

// The dusk choice: Sera's offer of blessings for the night, as cards with the gift
// and the price spelled out, and the skills to take into the night (src/ui/choices.ts).
// Also the badge in the status that shows the chosen blessing until morning.

function G() {
	return Graphics;
}

function percent(scale) {
	return Math.round(scale * 100);
}

// What a boon does, in words, from its numbers; or a vow's rule (src/core/vows.ts)
function describe(boon) {
	switch(boon.type) {
	case 'fill':
		return G().getText('BOON_FILL')[boon.what];
	case 'nightMoves':
		return G().getText(boon.moves > 0 ? 'BOON_NIGHT_LONGER' : 'BOON_NIGHT_SHORTER', Math.abs(boon.moves));
	case 'monsterHealth':
		return G().getText('BOON_MONSTER_HEALTH', percent(boon.scale) - 100);
	case 'monsterDamage':
		return G().getText('BOON_MONSTER_DAMAGE', boon.add);
	case 'spawns':
		return G().getText('BOON_SPAWNS', boon.scale);
	case 'xp':
		return boon.scale >= 1 ? G().getText('BOON_XP_UP', boon.scale) : G().getText('BOON_XP_DOWN', percent(boon.scale));
	case 'calm':
		return G().getText('BOON_CALM');
	case 'loot':
		return boon.scale >= 1 ? G().getText('BOON_LOOT', boon.scale) : G().getText('BOON_LOOT_DOWN', percent(boon.scale));
	case 'arrivals':
		return G().getText('BOON_ARRIVALS', boon.count, G().getText('MONSTER_NAMES')[boon.monster]);
	case 'chainCall':
		return G().getText('BOON_CHAIN_CALL', boon.waves);
	case 'dayMoves':
		return G().getText(boon.moves > 0 ? 'RULE_DAY_LONGER' : 'RULE_DAY_SHORTER', Math.abs(boon.moves));
	case 'hunger':
		return G().getText('RULE_HUNGER', boon.add);
	case 'offers':
		return G().getText('RULE_OFFERS', boon.count);
	case 'wardShare':
		return G().getText('RULE_WARD_SHARE', percent(boon.share));
	}
	return '';
}

// A blessing's card: what it gives, and what it costs
function card(id, blessing) {
	return {
		name: G().getText('BLESSING_NAMES')[id],
		gift: blessing.gift.map(describe).join(G().getText('LIST_JOIN')),
		price: blessing.price.length > 0 ? blessing.price.map(describe).join(G().getText('LIST_JOIN')) : G().getText('NO_PRICE')
	};
}

// What the badge says under the mouse: the omen's words, and the blessing's gift and price
var badgeTip = null;

function showBadge(omen, id, omenText, blessing) {
	G().status().showBadge(G().getText('OMEN_NAMES')[omen.id],
		id ? G().getText('TONIGHT', G().getText('BLESSING_NAMES')[id]) : null);
	var lines = [omenText];
	if(id) {
		var chosen = card(id, blessing);
		lines.push(G().getText('TONIGHT', chosen.name), chosen.gift, G().getText('TIP_PRICE', chosen.price));
	}
	badgeTip = { title: G().getText('OMEN', G().getText('OMEN_NAMES')[omen.id]), lines: lines };
}

export default {
	init: function() {
	},

	// Shows tonight's omen, the vows of the game and the choice; done(blessing or null,
	// skills or null) once the keeper has chosen
	offer: function(omen, ids, skills, done, blessings, vows) {
		blessings = blessings || {};
		var omenText = G().getText('OMEN_WORDS')[omen.id];
		if(omen.effects.length > 0) {
			omenText += G().getText('OMEN_EFFECTS', omen.effects.map(describe).join(G().getText('LIST_JOIN')));
		}
		offerChoice(document.getElementById('gameContainer'), {
			omen: { name: G().getText('OMEN', G().getText('OMEN_NAMES')[omen.id]), text: omenText },
			note: vows && vows.length > 0 ? G().getText('VOWS_KEPT', vows.map(function(id) {
				return G().getText('VOW_NAMES')[id];
			}).join(G().getText('LIST_JOIN'))) : undefined,
			speaker: G().getText('SERA'),
			text: G().getText('DUSK_CHOICE'),
			skills: skills ? {
				title: G().getText('SKILL_LOADOUT'),
				skills: skills.unlocked.map(function(name) {
					return { name: name, label: G().getText('SKILL_' + name.toUpperCase()) };
				}),
				picked: skills.loadout
			} : undefined,
			cards: ids.map(function(id) {
				return card(id, blessings[id]);
			}),
			skip: G().getText('NO_BLESSING')
		}, function(chosen, loadout) {
			var id = chosen == null ? null : ids[chosen];
			showBadge(omen, id, omenText, blessings[id]);
			done(id, loadout);
		});
	},

	clear: function() {
		G().status().clearBadge();
		badgeTip = null;
	},

	// The badge's tip, while it is up
	badgeTip: function() {
		return badgeTip;
	},

	describe: describe
};
