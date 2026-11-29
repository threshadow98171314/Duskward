import E from '../eventmanager.js';
import Settings from '../settings.js';
import Graphics from './graphics.js';
import { settingsMenu } from '../../ui/menu.ts';
import { openRecord } from '../../ui/records.ts';
import { settingsList } from '../../ui/settings.ts';

// The settings panel (src/ui/settings.ts), opened from the menu, where every setting
// in src/app/settings.js is chosen. The game waits while it is open. The colourblind
// patterns also mark the page, for the squares that fly off the board (see the style sheet).

var _el = null;
var panel = null;

function text() {
	return Graphics.getText.apply(Graphics, arguments);
}

function open() {
	if(panel != null) {
		return;
	}
	E.trigger('hold');
	var list = settingsList(Settings.all().map(function(setting) {
		return {
			key: setting.key,
			label: text(setting.label),
			note: text(setting.note),
			choices: setting.choices.map(function(choice) {
				return { value: choice[0], label: text(choice[1]) };
			}),
			value: Settings.get(setting.key)
		};
	}), Settings.set);
	panel = openRecord(document.body, text('SETTINGS_TITLE'), list, text('CLOSE'), function() {
		panel = null;
		E.trigger('letGo');
	});
	panel.classList.add('settingsPanel');
}

function markPage() {
	document.body.classList.toggle('patterns', !!Settings.get('colorblindPatterns'));
}

export default {
	init: function() {
		if(_el) {
			_el.remove();
		}
		_el = settingsMenu(text('SETTINGS'), text('SETTINGS_OPEN'), open);
		Graphics.addToMenu(_el);
		markPage();
		E.bind('settingChanged', markPage);
	}
};
