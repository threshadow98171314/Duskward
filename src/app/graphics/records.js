import E from '../eventmanager.js';
import State from '../gamestate.js';
import Graphics from './graphics.js';
import Achievements from '../achievements.js';
import { CHAPTERS } from '../../content/story.ts';
import { MONSTERS } from '../../content/monsters.ts';
import { BOSSES } from '../../content/bosses.ts';
import { ACHIEVEMENTS } from '../../content/achievements.ts';
import { earnedCount } from '../../core/achievements.ts';
import { recordsMenu } from '../../ui/menu.ts';
import { bestiaryList, journalList, openRecord, placeRecord, recordPlace } from '../../ui/records.ts';
import { achievementList } from '../../ui/achievements.ts';
import { MENU_BAR } from '../../ui/fit.ts';

// The keeper's records, from the menu: the journal (every chapter told so far,
// to read again), the bestiary (every monster met, with what Sera said of it), and
// the achievements earned on this device. The game waits while they are open.
// src/ui/records.ts and src/ui/achievements.ts draw them.

var G = null, _el = null;
// The record open now, kept in its place as the window changes
var panel = null;
var listening = false;
// What the game takes up on the page: the board, the world and the story's place
// above it, and what sits at its sides and below it
var GAME_PARTS = ['#gameContainer', '.gameBoard', '.statusContainer', '.xpBar', '.duskSkills', '.states', '.magic', '.inventory', '.dock'];

function boxOf(rect) {
	return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

function around(a, b) {
	var left = Math.min(a.left, b.left), top = Math.min(a.top, b.top);
	return {
		left: left,
		top: top,
		width: Math.max(a.left + a.width, b.left + b.width) - left,
		height: Math.max(a.top + a.height, b.top + b.height) - top
	};
}

// Beside the game where the page has room for it, else over the board
function place() {
	var game = null;
	GAME_PARTS.forEach(function(selector) {
		document.querySelectorAll(selector).forEach(function(part) {
			var rect = part.getBoundingClientRect();
			if(rect.width > 0 && rect.height > 0) {
				game = game ? around(game, boxOf(rect)) : boxOf(rect);
			}
		});
	});
	var board = boxOf(G.board().getBoundingClientRect());
	return recordPlace(game || board, board,
		{ width: document.documentElement.clientWidth, height: document.documentElement.clientHeight }, MENU_BAR);
}

function keepInPlace() {
	if(panel != null) {
		placeRecord(panel, place());
	}
}

function words(id) {
	return (G.getText('STORY') || {})[id] || G.getText('JOURNAL')[id] || id;
}

// A record hides none of the game: the menu it is opened from is put away, and it
// opens beside the game, or over the board where there is no room beside it
function open(title, list) {
	E.trigger('hold');
	G.closeMenu();
	panel = openRecord(document.body, title, list, G.getText('CLOSE'), function() {
		panel = null;
		E.trigger('letGo');
	});
	keepInPlace();
	if(!listening) {
		listening = true;
		window.addEventListener('resize', keepInPlace);
	}
}

// Every chapter told, newest first
function journal() {
	var log = (State.storyLog || []).slice().reverse();
	// Saves from before the journal kept its order only know what was told
	var logged = {};
	log.forEach(function(entry) {
		logged[entry[0]] = true;
	});
	Object.keys(CHAPTERS).forEach(function(id) {
		if((State.storySeen || {})[id] && !logged[id]) {
			log.push([id, null]);
		}
	});
	var names = G.getText('CHARACTER_NAMES');
	var entries = log.filter(function(entry) {
		return CHAPTERS[entry[0]] != null;
	}).map(function(entry) {
		return {
			day: entry[1] == null ? G.getText('JOURNAL_EARLIER') : G.getText('DAY_N', entry[1]),
			lines: CHAPTERS[entry[0]].lines.map(function(line) {
				return { who: names[line.who], say: words(line.say) };
			})
		};
	});
	open(G.getText('JOURNAL_TITLE'), journalList(entries, G.getText('JOURNAL_EMPTY')));
}

// The Dawnwyrm is pictured by its head, which moves as it breathes; the Eclipse has
// a picture of its own in the style sheet
var BOSS_PICTURES = {
	dragon: { sprite: 'dragonhead', row: 0 }
};

// Every monster met; the rest are only shadows
function bestiary() {
	var told = State.storySeen || {};
	var names = G.getText('MONSTER_NAMES');
	var monsters = Object.keys(MONSTERS).map(function(kind) {
		var def = MONSTERS[kind];
		return {
			known: !!told['monster_' + kind],
			name: names[kind],
			sprite: def.sprite,
			stats: G.getText('BESTIARY_STATS', def.health, def.damage),
			line: words('monster_' + kind)
		};
	});
	var bosses = Object.keys(BOSSES).map(function(kind) {
		var picture = BOSS_PICTURES[kind] || { boss: kind };
		return {
			known: !!told[kind],
			name: names[kind],
			sprite: picture.sprite,
			row: picture.row,
			boss: picture.boss,
			stats: G.getText('BESTIARY_BOSS', BOSSES[kind].health),
			line: words(kind)
		};
	});
	open(G.getText('BESTIARY_TITLE'), bestiaryList(monsters.concat(bosses)));
}

// The day an achievement was earned, as year/month/day
function dateOf(time) {
	var date = new Date(time);
	return date.getFullYear() + '/' + (date.getMonth() + 1) + '/' + date.getDate();
}

// Every achievement, earned or not. One kept secret shows nothing of itself until
// it is earned.
function achievements() {
	var earned = Achievements.earned();
	var texts = G.getText('ACHIEVEMENTS');
	var ids = Object.keys(ACHIEVEMENTS);
	var entries = ids.map(function(id) {
		var at = earned[id];
		var secret = ACHIEVEMENTS[id].hidden && at == null;
		return {
			name: secret ? '？？？' : texts[id].name,
			text: secret ? G.getText('ACHIEVEMENT_SECRET') : texts[id].text,
			earned: at == null ? null : G.getText('ACHIEVEMENT_ON', dateOf(at))
		};
	});
	open(G.getText('ACHIEVEMENTS_TITLE'),
		achievementList(entries, G.getText('ACHIEVEMENTS_COUNT', earnedCount(ACHIEVEMENTS, earned), ids.length)));
}

export default {
	init: function() {
		G = Graphics;
		if(_el) {
			_el.remove();
		}
		_el = recordsMenu(G.getText('RECORDS'), [
			{ label: G.getText('JOURNAL_TITLE'), open: journal },
			{ label: G.getText('BESTIARY_TITLE'), open: bestiary },
			{ label: G.getText('ACHIEVEMENTS_TITLE'), open: achievements }
		]);
		G.addToMenu(_el);
	}
};
