import E from '../eventmanager.js';
import State from '../gamestate.js';
import Graphics from './graphics.js';
import Hud from './hud.js';
import MagicGraphics from './magic.js';
import { element, onPress } from '../../ui/dom.ts';
import { IconButton, pixelIcon } from '../../ui/buttons.ts';
import { homeMenu, MenuPanel, screenMenu } from '../../ui/menu.ts';
import { Fullscreen } from '../../platform/fullscreen.ts';

// What works the window rather than the game: the buttons at its corner for the full
// screen, for pausing and for the menu, the keys that do the same, and the screen
// that says the game is paused. In the menu, besides what the other modules add to
// it, are the full screen again and the way back to the title.

// The buttons and the menu are made once, and stay through every game
var fullscreen = null;
var menu = null;
var enlarge = null, enlargeRow = null, home = null;

function text() {
	return Graphics.getText.apply(Graphics, arguments);
}

function inGame() {
	return !document.body.classList.contains('titleScreen');
}

function isPaused() {
	return document.body.classList.contains('paused');
}

function togglePause() {
	if(inGame()) {
		E.trigger(isPaused() ? 'unpause' : 'pause');
	}
}

function toggleFullscreen() {
	fullscreen.toggle();
}

// The full screen may come and go without the buttons, such as with the Esc key
function showFullscreen() {
	var on = fullscreen.on();
	var label = text(on ? 'FULLSCREEN_OFF' : 'FULLSCREEN');
	enlarge.set(on ? 'shrink' : 'enlarge', text('WITH_KEY', label, 'F'));
	enlargeRow.set(label);
}

function make() {
	fullscreen = new Fullscreen(document);
	enlarge = new IconButton('fullscreenButton', 'enlarge', text('WITH_KEY', text('FULLSCREEN'), 'F'), toggleFullscreen);
	enlarge.element.hidden = !fullscreen.possible();
	var pause = new IconButton('pauseButton', 'pause', text('WITH_KEY', text('PAUSE'), 'P'), togglePause);
	var open = new IconButton('menuButton', 'menu', text('WITH_KEY', text('MENU'), 'M'), function() {
		menu.toggle();
	});
	// The spinner turns for a moment as the game is saved
	var spinner = element('div', 'saveSpinner');
	for(var i = 0; i < 8; i++) {
		spinner.append(element('div'));
	}

	// The game waits while the menu is open
	menu = new MenuPanel(Hud.layer(), text('MENU'), text('CLOSE'), function() {
		E.trigger('hold');
	}, function() {
		home.reset();
		E.trigger('letGo');
	});
	enlargeRow = screenMenu(text('FULLSCREEN'), toggleFullscreen);
	enlargeRow.element.hidden = !fullscreen.possible();
	home = homeMenu({
		label: text('HOME'),
		ask: function() {
			return text(State.daily ? 'HOME_ASK_DAILY' : 'HOME_ASK');
		},
		yes: text('HOME_YES'),
		no: text('HOME_NO')
	}, function() {
		window.location.reload();
	});
	menu.add(enlargeRow.element);
	menu.add(home.element);

	Hud.layer().append(element('div', 'systemButtons', spinner, enlarge.element, pause.element, open.element));
	// While the game is paused, a press anywhere carries on with it
	var paused = element('div', 'pauseScreen', pixelIcon('play'),
		element('div', 'pauseTitle', text('PAUSED')), element('div', 'pauseHint', text('PAUSED_HINT')));
	onPress(paused, function() {
		E.trigger('unpause');
		return false;
	}, ['click']);
	Hud.layer().append(paused);

	fullscreen.onChange(showFullscreen);
	document.addEventListener('keydown', pressKey);
}

// Esc closes what is open over the game, or else pauses it
function escape() {
	var record = Hud.layer().querySelector('.records:not(.hidden) .recordsClose');
	if(MagicGraphics.close()) {
		return;
	}
	if(menu.isOpen()) {
		menu.close();
	} else if(record != null) {
		record.click();
	} else {
		togglePause();
	}
}

// Letters typed into a box are only that, and a key held down counts once. A slider
// takes the arrow keys, and leaves the rest.
function pressKey(e) {
	var target = e.target instanceof Element ? e.target : null;
	if(e.repeat || e.ctrlKey || e.metaKey || e.altKey || (target != null && target.closest('input:not([type="range"]), textarea, select') != null)) {
		return;
	}
	switch(e.key) {
	case 'f': case 'F':
		if(fullscreen.possible()) {
			toggleFullscreen();
		}
		return;
	case 'Escape':
		if(inGame()) {
			escape();
		}
		return;
	case 'p': case 'P':
		MagicGraphics.close();
		togglePause();
		return;
	case ' ':
		// On a button, the space bar presses it
		if(inGame() && (target == null || target.closest('button, a') == null)) {
			MagicGraphics.close();
			togglePause();
			e.preventDefault();
		}
		return;
	case 'm': case 'M':
		if(inGame() && !isPaused()) {
			MagicGraphics.close();
			menu.toggle();
		}
	}
}

export default {
	init: function() {
		if(menu == null) {
			make();
		}
		menu.close();
	},

	// Adds a part to the menu
	addToMenu: function(part) {
		menu.add(part);
	},

	// Puts the menu away, if it is open
	closeMenu: function() {
		menu.close();
	}
};
