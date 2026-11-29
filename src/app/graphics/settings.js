import E from '../eventmanager.js';
import O from '../gameoptions.js';
import Graphics from './graphics.js';
import { settingsMenu } from '../../ui/menu.ts';
import { openRecord } from '../../ui/records.ts';
import { settingsList } from '../../ui/settings.ts';

// The settings, opened from the menu (src/ui/settings.ts). Each is kept in the game's
// options, for every save on this device, and the game is told the moment one
// changes ('settingChanged', with its name and value) so that it shows at once. The
// game waits while the settings are open.

// Each setting: its option and what it is without one, its words, and its choices
var SETTINGS = [
	{ key: 'idleHints', fallback: true, label: 'SETTING_IDLE_HINTS', note: 'SETTING_IDLE_HINTS_NOTE', choices: onOff },
	{ key: 'mouseTips', fallback: true, label: 'SETTING_MOUSE_TIPS', note: 'SETTING_MOUSE_TIPS_NOTE', choices: onOff }
];

var _el = null;
var panel = null;

function text() {
	return Graphics.getText.apply(Graphics, arguments);
}

function onOff() {
	return [{ value: true, label: text('ON') }, { value: false, label: text('OFF') }];
}

function find(key) {
	return SETTINGS.find(function(setting) {
		return setting.key == key;
	});
}

function get(key) {
	var setting = find(key);
	return O.get(key, setting ? setting.fallback : null);
}

function change(key, value) {
	O.set(key, value);
	E.trigger('settingChanged', [key, value]);
}

function open() {
	if(panel != null) {
		return;
	}
	E.trigger('hold');
	var list = settingsList(SETTINGS.map(function(setting) {
		return {
			key: setting.key,
			label: text(setting.label),
			note: text(setting.note),
			choices: setting.choices(),
			value: get(setting.key)
		};
	}), change);
	panel = openRecord(document.body, text('SETTINGS_TITLE'), list, text('CLOSE'), function() {
		panel = null;
		E.trigger('letGo');
	});
	panel.classList.add('settingsPanel');
}

export default {
	init: function() {
		if(_el) {
			_el.remove();
		}
		_el = settingsMenu(text('SETTINGS'), text('SETTINGS_OPEN'), open);
		Graphics.addToMenu(_el);
	},

	// A setting as it is now: as chosen, or what it is until one is chosen
	get: get
};
