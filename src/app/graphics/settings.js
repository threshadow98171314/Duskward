import E from '../eventmanager.js';
import Settings from '../settings.js';
import Graphics from './graphics.js';
import { settingsMenu } from '../../ui/menu.ts';
import { openRecord } from '../../ui/records.ts';
import { installRow, settingsList } from '../../ui/settings.ts';
import { element } from '../../ui/dom.ts';
import { Installer } from '../../platform/install.ts';

// The settings panel (src/ui/settings.ts), opened from the menu, where every setting
// in src/app/settings.js is chosen. The game waits while it is open. The colourblind
// patterns also mark the page, for the squares that fly off the board (see the style sheet).
// At the foot of the panel, the game can be installed as an app (src/platform/install.ts).

var _el = null;
var panel = null;
// The browser may offer to install the game any time after the page opens
var installer = new Installer(window);
var installSlot = null;

function text() {
	return Graphics.getText.apply(Graphics, arguments);
}

function open() {
	if(panel != null) {
		return;
	}
	E.trigger('hold');
	Graphics.closeMenu();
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
	installSlot = element('div', 'installSlot');
	list.append(installSlot);
	showInstall();
	panel = openRecord(Graphics.layer(), text('SETTINGS_TITLE'), list, text('CLOSE'), function() {
		panel = null;
		installSlot = null;
		E.trigger('letGo');
	});
	panel.classList.add('settingsPanel');
}

// The row for installing the game, as things stand now; none where it cannot be
function showInstall() {
	if(installSlot == null) {
		return;
	}
	var way = installer.way();
	installSlot.replaceChildren();
	if(way != 'none') {
		installSlot.append(installRow({
			label: text('INSTALL'),
			note: text('INSTALL_NOTE'),
			button: text('INSTALL_BUTTON'),
			safari: text('INSTALL_SAFARI'),
			installed: text('INSTALL_DONE')
		}, way, function() {
			installer.install();
		}));
	}
}
installer.onChange(showInstall);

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
