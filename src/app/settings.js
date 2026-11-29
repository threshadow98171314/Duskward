import E from './eventmanager.js';
import O from './gameoptions.js';

// The settings: what each is until chosen, and its choices. They are kept in the
// game's options, for every save on this device; the game is told the moment one
// changes ('settingChanged', with its name and value), so that it shows at once.
// They are chosen in a panel opened from the menu (src/app/graphics/settings.js).

// Each setting: its option, what it is until chosen, the texts of its name and of
// what it does, and its choices, each a value with the text that names it
var ON_OFF = [[true, 'ON'], [false, 'OFF']];

var SETTINGS = [
	{
		// How fast the waits after a move go by: the board's animations, and day turning
		// to night and back
		key: 'animationSpeed',
		fallback: 1,
		label: 'SETTING_ANIMATION_SPEED',
		note: 'SETTING_ANIMATION_SPEED_NOTE',
		choices: [[0.75, 'SPEED_SLOW'], [1, 'SPEED_NORMAL'], [1.5, 'SPEED_FAST'], [2, 'SPEED_FASTER']]
	},
	{ key: 'idleHints', fallback: true, label: 'SETTING_IDLE_HINTS', note: 'SETTING_IDLE_HINTS_NOTE', choices: ON_OFF },
	{ key: 'mouseTips', fallback: true, label: 'SETTING_MOUSE_TIPS', note: 'SETTING_MOUSE_TIPS_NOTE', choices: ON_OFF },
	{
		// Signs on the special tiles and marks on the materials, besides their colours
		key: 'colorblindPatterns',
		fallback: false,
		label: 'SETTING_PATTERNS',
		note: 'SETTING_PATTERNS_NOTE',
		choices: ON_OFF
	}
];

function find(key) {
	return SETTINGS.find(function(setting) {
		return setting.key == key;
	});
}

// A setting as it is now: as chosen, or what it is until one is chosen. A value no
// longer among its choices counts as never chosen.
function get(key) {
	var setting = find(key);
	if(setting == null) {
		return O.get(key, null);
	}
	var value = O.get(key, setting.fallback);
	return setting.choices.some(function(choice) {
		return choice[0] === value;
	}) ? value : setting.fallback;
}

function set(key, value) {
	O.set(key, value);
	E.trigger('settingChanged', [key, value]);
}

var Settings = {
	all: function() {
		return SETTINGS;
	},
	get: get,
	set: set,

	// How long an animation of so many milliseconds takes at the speed chosen
	duration: function(ms) {
		return ms / Settings.get('animationSpeed');
	}
};

export default Settings;
