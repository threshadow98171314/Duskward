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
import { bestiaryList, journalList, openRecord } from '../../ui/records.ts';
import { achievementList } from '../../ui/achievements.ts';

// The keeper's records, from the menu: the journal (every chapter told so far,
// to read again), the bestiary (every monster met, with what Sera said of it), and
// the achievements earned on this device. The game waits while they are open.
// src/ui/records.ts and src/ui/achievements.ts draw them.

var G = null, _el = null;
function words(id) {
	return (G.getText('STORY') || {})[id] || G.getText('JOURNAL')[id] || id;
}

// A record hides none of the village: the menu it is opened from is put away, and it
// opens beside the board, or over it where there is no room beside it (see layout.css)
function open(title, list) {
	E.trigger('hold');
	G.closeMenu();
	openRecord(G.layer(), title, list, G.getText('CLOSE'), function() {
		E.trigger('letGo');
	});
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
