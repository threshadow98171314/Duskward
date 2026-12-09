import E from './eventmanager.js';
import State from './gamestate.js';
import Graphics from './graphics/graphics.js';
import { ACHIEVEMENTS } from '../content/achievements.ts';
import { earnedNow } from '../core/achievements.ts';
import { VOWS } from '../content/vows.ts';
import { knownVows } from '../core/vows.ts';
import { deviceStorage, keepEarned, readEarned } from '../platform/achievements.ts';
import { AchievementToasts } from '../ui/achievements.ts';

// Achievements at work: after each game event below, the game looks for the
// achievements it earns (see src/content/achievements.ts), keeps them for the whole
// device (src/platform/achievements.ts), and says so over the world. The search
// waits for the event to play out, so a count it raises is counted first.

// Game events achievements listen for, with the argument their conditions read
var EVENTS = {
	gameLoaded: null,
	dayBreak: function(day) { return day; },
	phaseChange: null,
	levelUp: null,
	buildingComplete: null,
	tilesSwapped: null,
	bounty: function(kinds) { return kinds; },
	monsterSpawned: null,
	monsterKilled: null,
	lootGained: null,
	castSpell: null,
	dragonDefeated: null,
	eclipseFalls: null,
	storyChoice: null,
	nightUnscathed: null,
	dailyDone: function(score) { return score; }
};

// A night counts as unscathed once this many monsters fall in it
var UNSCATHED_KILLS = 5;

// Everything earned on this device. Anything that could not be kept (with the
// storage full, say) stays earned until the game starts over.
var earned = {};
// Events waiting to be looked at
var waiting = [];
var toasts = null;
// Tonight so far, or null by day
var night = null;

function G() {
	return Graphics;
}

function state() {
	return {
		day: State.dayNumber,
		level: State.level,
		counts: State.counts || {},
		flags: State.storyFlags || {},
		told: State.storySeen || {},
		vows: knownVows(VOWS, State.vows || []).length,
		daily: !!State.daily,
		built: (State.buildings || []).filter(function(building) {
			return building.built;
		}).map(function(building) {
			return building.options.type.className;
		})
	};
}

function happen(event, arg) {
	waiting.push([event, arg]);
	if(waiting.length == 1) {
		setTimeout(lookAround, 0);
	}
}

// The events waiting have played out: what do they earn?
function lookAround() {
	var now = state();
	var found = [];
	earned = Object.assign(readEarned(deviceStorage()), earned);
	waiting.splice(0).forEach(function(event) {
		earnedNow(ACHIEVEMENTS, earned, now, event[0], event[1]).forEach(function(id) {
			earned[id] = Date.now();
			found.push(id);
		});
	});
	if(found.length > 0) {
		earned = Object.assign(keepEarned(deviceStorage(), found, Date.now()), earned);
		announce(found);
	}
}

// One achievement comes up by name; several at once (as an older save loads) together
function announce(ids) {
	var texts = G().getText('ACHIEVEMENTS');
	var names = ids.map(function(id) {
		return texts[id].name;
	});
	var shown = names.slice(0, 3).join(G().getText('LIST_JOIN')) + (names.length > 3 ? '…' : '');
	toasts.show(ids.length == 1 ? G().getText('ACHIEVEMENT_EARNED') : G().getText('ACHIEVEMENTS_EARNED', ids.length), shown);
}

// A night when the keeper loses no health, and fells a few monsters
function watchTheNight() {
	E.bind('phaseChange', function(toNight) {
		if(toNight) {
			night = { hurt: 0, kills: 0 };
		}
	});
	E.bind('keeperHurt', function(amount) {
		if(night != null) {
			night.hurt += amount;
		}
	});
	E.bind('monsterKilled', function() {
		if(night != null) {
			night.kills++;
		}
	});
	E.bind('dayBreak', function() {
		if(night != null && night.hurt == 0 && night.kills >= UNSCATHED_KILLS) {
			E.trigger('nightUnscathed');
		}
		night = null;
	});
}

export default {
	init: function() {
		toasts = toasts || new AchievementToasts(function() {
			return G().world();
		});
		earned = readEarned(deviceStorage());
		night = null;
		waiting.length = 0;
		watchTheNight();
		Object.keys(EVENTS).forEach(function(event) {
			E.bind(event, function() {
				happen(event, EVENTS[event] ? EVENTS[event].apply(null, arguments) : undefined);
			});
		});
	},

	// Every event an achievement can be earned on
	events: function() {
		return Object.keys(EVENTS);
	},

	// Everything earned on this device, with when
	earned: function() {
		earned = Object.assign(readEarned(deviceStorage()), earned);
		return earned;
	}
};
