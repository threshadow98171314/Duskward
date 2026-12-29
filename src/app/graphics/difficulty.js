import E from '../eventmanager.js';
import O from '../gameoptions.js';
import State from '../gamestate.js';
import Graphics from './graphics.js';
import { difficultyMenu } from '../../ui/menu.ts';

// The difficulty in the menu (src/ui/menu.ts): the usual one, or casual play. Today's
// challenge is played the same way by everyone, so there is no choice for it.

var _el = null;

function choose(casual) {
	O.set('casualMode', casual);
	E.trigger('difficultyChanged', [casual]);
}

export default {
	init: function() {
		if(_el) {
			_el.remove();
		}
		_el = difficultyMenu(Graphics.getText('DIFFICULTY'),
			{ usual: Graphics.getText('DIFFICULTY_USUAL'), casual: Graphics.getText('DIFFICULTY_CASUAL'), note: Graphics.getText('DIFFICULTY_NOTE') },
			O.get('casualMode', false), choose);
		Graphics.addToMenu(_el);
		E.bind('gameLoaded', function() {
			_el.hidden = !!State.daily;
		});
	}
};
