import BoardGraphics from './gameboard.js';
import GameState from '../gamestate.js';
import Resources from '../resources.js';
import Settings from '../settings.js';
import { SkyView } from '../../render/sky.ts';
import { GroundView } from '../../render/ground.ts';
import { VillageView } from '../../render/village.ts';
import { ActorsView } from '../../render/actors.ts';
import { DarknessView, NIGHT_SHADE } from '../../render/darkness.ts';
import { element, settle } from '../../ui/dom.ts';

// The world above the board, drawn on canvases: the sky behind everything else
// (src/render/sky.ts), the village's buildings and stockpile in front of it (src/render/village.ts),
// and the keeper, the monsters, the chests and what flies between them in front of
// the buildings (src/render/actors.ts), and behind them the dragon or the Eclipse
// while it is out (src/render/dragon.ts, src/render/eclipse.ts), and the effects over all
// of it (src/render/effects.ts). The sky, and the earth the village stands on
// (src/render/ground.ts), are the land: it lies behind the board too, and goes on to the
// edges of the window. The board may also be beside the world (src/ui/fit.ts).

// The keeper and the monsters are drawn at most this far past the world's sides and top
var ACTORS_SIDE = 120;
var ACTORS_TOP = 100;

var _el = null;
var land = null;
var farNight = null;
var ground = null;
var sky = null;
var village = null;
var actors = null;
var darkness = null;

function el() {
	if(_el == null) {
		_el = element('div', 'world');
		BoardGraphics.el().appendChild(_el);
		makeSky();
		makeVillage();
		makeActors();
		makeDarkness();
		_el.append(BoardGraphics.effects().canvases.world);
	}
	return _el;
}

// The world's size, as laid out on the page
function sizeOf(world) {
	var style = getComputedStyle(world);
	return { width: parseFloat(style.width), height: parseFloat(style.height) };
}

// The land is there from the title on, whatever game is played before it
function makeLand() {
	if(land != null && land.isConnected) {
		return;
	}
	var day = element('canvas', 'ground dayGround'), night = element('canvas', 'ground nightGround');
	farNight = element('div', 'farNight');
	farNight.style.backgroundImage = NIGHT_SHADE;
	land = element('div', 'panorama', day, night, farNight);
	document.getElementById('gameContainer').prepend(land);
	ground = new GroundView(day, night);
}

function makeSky() {
	makeLand();
	var canvas = element('canvas', 'skyCanvas');
	if(sky != null) {
		sky.stop();
	}
	land.querySelectorAll(':scope > .skyCanvas').forEach(function(old) {
		old.remove();
	});
	land.prepend(canvas);
	sky = new SkyView(canvas, sizeOf(_el));
	// The sky follows the page: night and dusk fall on the body. Behind the title, it is
	// always dusk.
	var page = document.body.classList;
	function isDusk() {
		return page.contains('dusk') || page.contains('titleScreen');
	}
	sky.setNight(page.contains('night'), false);
	sky.setDusk(isDusk(), false);
	sky.beforeDraw = function() {
		sky.setNight(page.contains('night'));
		sky.setDusk(isDusk());
	};
	sky.start();
}

// A block in the stockpile, as the village draws it
function stored(block) {
	return { key: block, kind: block.options.type.className, share: block.quantity() / block.max };
}

// Asks the game what the keeper works towards next (see World.plan)
var plan = null;
var shownNext = null;

// Whether any materials have been delivered to a building
function delivered(building) {
	var cost = building.options.type.cost;
	return Object.keys(cost).some(function(kind) {
		return building.requiredResources[kind] < cost[kind];
	});
}

// The building the keeper works towards next shows from the start: its bars, with
// what is on its way to it, and its outline where it will stand; or, for an
// upgrade, the building it upgrades lifts for it, and settles again if the keeper
// turns to something else before anything is delivered
function follow(next, bars) {
	if(next !== shownNext) {
		var before = shownNext && shownNext.getReplaces(GameState);
		if(before && !delivered(shownNext)) {
			village.setUpgrade(before, null);
		}
		var replaces = next && next.getReplaces(GameState);
		if(replaces) {
			village.setUpgrade(replaces, next);
		}
		shownNext = next;
	}
	village.setNext(next, next != null && next.getReplaces(GameState) == null);
	if(next != null) {
		village.setCosts(next, bars);
	}
}

function makeVillage() {
	var canvas = element('canvas', 'villageCanvas');
	_el.prepend(canvas);
	if(village != null) {
		village.stop();
	}
	village = new VillageView(canvas, sizeOf(_el));
	// Buildings fade into the night; the colours of the materials follow the tiles' levels.
	// The stockpile shows the stores once the village has them.
	var page = document.body.classList;
	village.setNight(page.contains('night'), false);
	village.beforeDraw = function() {
		village.setNight(page.contains('night'));
		village.levels = BoardGraphics.levels();
		village.stockpile = Resources.loaded ? GameState.stores.map(stored) : null;
		village.patterns = !!Settings.get('colorblindPatterns');
		var next = plan ? plan() : null;
		follow(next && next.next, next && next.bars);
	};
	village.start();
}

function makeActors() {
	var canvas = element('canvas', 'actorsCanvas');
	_el.querySelector(':scope > .villageCanvas').after(canvas);
	if(actors != null) {
		actors.stop();
	}
	actors = new ActorsView(canvas, sizeOf(_el));
	// The keeper wears their night sprite by night; a carried block takes its tiles' colour
	var page = document.body.classList;
	actors.setNight(page.contains('night'), false);
	actors.beforeDraw = function() {
		actors.setNight(page.contains('night'));
		actors.levels = BoardGraphics.levels();
		actors.patterns = !!Settings.get('colorblindPatterns');
	};
	actors.start();
}

// The dark of night in front of the world, lit by the keeper's lantern and the
// village's windows
function makeDarkness() {
	var canvas = element('canvas', 'darkCanvas');
	_el.querySelector(':scope > .actorsCanvas').after(canvas);
	if(darkness != null) {
		darkness.stop();
	}
	darkness = new DarknessView(canvas, sizeOf(_el));
	var page = document.body.classList;
	darkness.setNight(page.contains('night'), false);
	darkness.beforeDraw = function() {
		darkness.setNight(page.contains('night'));
		darkness.keeper = actors.keeperX();
		darkness.windows = sky.lightsAt();
	};
	darkness.start();
}

export default {
	// Options: plan, which asks what the keeper works towards next
	init: function(opts) {
		plan = (opts && opts.plan) || null;
		shownNext = null;
		_el = null;
		el();
	},

	// The world's element
	element: function() {
		return el();
	},

	// Calls back once the land has come up from where the title had it, however long the
	// page takes over it
	onceLandRests: function(then) {
		settle(land);
		var moves = land.getAnimations ? land.getAnimations() : [];
		Promise.all(moves.map(function(move) {
			return move.finished;
		})).then(then, then);
	},

	// Makes the canvases as sharp as the screen shows them, and the land as large as the
	// window: land says how far it goes on past the world, to its left and right, above it
	// and below the ground. What goes on in the world goes as far, but for the board: that
	// may be this far to its right, and then night falls behind it, on what land there is on
	// its other side. A canvas that changes is blank until it is drawn again.
	fit: function(ratio, land, board) {
		el();
		var middle = village.size.width / 2;
		var left = land.left, right = Math.min(land.right, board), top = land.top;
		farNight.style.left = village.size.width + right + 'px';
		farNight.style.width = land.right - right + 'px';
		sky.fit(ratio, { left: left, right: land.right, top: top });
		ground.fit({ left: middle + left, right: middle + land.right, down: land.below });
		village.fit(ratio);
		actors.fit(ratio, { left: Math.min(ACTORS_SIDE, left), right: Math.min(ACTORS_SIDE, right), top: Math.min(ACTORS_TOP, top) });
		darkness.fit(left, right);
		BoardGraphics.effects().fit('world', ratio, { left: left, right: right, top: top });
		[sky, village, actors, darkness].forEach(function(view) {
			view.draw();
		});
	},

	sky: function() {
		el();
		return sky;
	},

	village: function() {
		el();
		return village;
	},

	actors: function() {
		el();
		return actors;
	}
};
