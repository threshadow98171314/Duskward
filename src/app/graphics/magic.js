import E from '../eventmanager.js';
import State from '../gamestate.js';
import G from './graphics.js';
import C from '../gamecontent.js';
import Magic from '../magic.js';
import Tips from './tips.js';
import { LastingEffects, MagicMenu } from '../../ui/magic.ts';

// The magic button and its spells, and the lasting effects beside it (src/ui/magic.ts)

var menu = null;
var lasting = null;

export default {
	init: function() {
		menu = new MagicMenu(G.actions(), {
			spells: function() {
				return Object.keys(C.Spells).map(function(name) {
					return { name: name, label: G.getText('SPELL_NAMES')[name], text: Tips.describe('SPELL_TEXTS', name, C.Spells[name]) };
				});
			},
			canCast: function() {
				return State.mana >= Magic.cost();
			},
			hint: function(canCast) {
				return canCast ? G.getText('SPELLS_READY', Magic.cost()) : G.getText('SPELLS_WAIT', Magic.cost(), State.mana || 0);
			},
			onCast: function(spell) {
				E.trigger('castSpell', [spell]);
			},
			// The game waits while the player reads what the spells do
			onOpen: function() {
				E.trigger('hold');
			},
			onClose: function() {
				E.trigger('letGo');
			}
		});
		lasting = new LastingEffects(G.actions());
		function show(current, total) {
			menu.setMana(current, total, G.getText('TIP_MAGIC', current || 0, total));
		}
		E.bind('updateMana', show);
		// Pressing anything else closes the spells
		E.bind('toggleMenu', function() {
			menu.close();
		});
		E.bind('newStateEffect', function(effect) {
			lasting.add(effect.className, effect.duration);
		});
		E.bind('endStateEffect', function(effect) {
			lasting.remove(effect.className);
		});
		E.bind('enableMagic', function() {
			show(State.mana, State.maxMana());
		});
	},

	// Puts the list of spells away; whether there was one
	close: function() {
		var wasOpen = menu != null && menu.isOpen();
		if(wasOpen) {
			menu.close();
		}
		return wasOpen;
	}
};
