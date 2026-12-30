import E from '../eventmanager.js';
import State from '../gamestate.js';
import Plan from '../plan.js';
import Graphics from './graphics.js';
import BoardGraphics from './gameboard.js';
import { ClockCard } from '../../ui/clock.ts';
import { NextCard } from '../../ui/next.ts';
import { element, PRESS } from '../../ui/dom.ts';
import { challengeDay } from '../../core/daily.ts';
import { DUSK_MOVES } from '../../core/day.ts';
import { DAILY } from '../../content/daily.ts';

// The interface around the game: a layer over the whole window, at a scale of its own
// so that its words can always be read (src/ui/fit.ts). The dock in it holds two
// panels: the keeper's, with the time of day, their level and their status, and the
// panel of what can be pressed, with the building raised next, the dusk skills, magic
// and the items. In a wide window the panels are at the board's sides; in a tall one,
// such as a phone held upright, what is in them lines up below the board, and on a phone
// held sideways below the world, with the board beside them (see layout.css). The story's boxes, the choices, the records and the menu are in the
// same layer, over the dock.

// How often the time of day and the next building are looked at again
var REFRESH_MS = 250;
// The board's classes that are its own; the rest say how its tiles look
var BOARD_CLASSES = ['gameBoard', 'litBorder', 'tilted', 'flipTilted'];
// What is gathered flies to these parts of the dock
var PLACES = { hearts: '.hearts', shield: '.shield', sword: '.sword', magic: '.magic > .button' };

var _layer = null, _dock = null, _keeper = null, _actions = null, _flights = null;
var clock = null, next = null;
// The two cards as they show now, to change them only when something did
var showing = { clock: null, next: null };
var refreshing = null;
var watching = null;
// What the engine lets the interface ask of the game: the time of day, and what the
// keeper works towards next
var asks = { clock: null, plan: null };

function text() {
	return Graphics.getText.apply(Graphics, arguments);
}

// The layer is on the page from the start
function layer() {
	if(_layer == null || !_layer.isConnected) {
		_layer = document.getElementById('hud');
		if(_layer == null) {
			_layer = element('div');
			_layer.id = 'hud';
			document.body.append(_layer);
		}
		keepPresses(_layer);
	}
	return _layer;
}

// A press on the interface is its own: the game under it does not hear of it, and a
// finger's touch is still followed by its click. Pressing anything but the spells
// closes them.
function keepPresses(layer) {
	PRESS.forEach(function(type) {
		layer.addEventListener(type, function(e) {
			if(!(e.target instanceof Element) || e.target.closest('.magic') == null) {
				E.trigger('toggleMenu');
			}
			e.stopPropagation();
		}, { passive: true });
	});
}

// The dock is made anew with each game, as the board is
function makeDock() {
	document.querySelectorAll('.dock, .flights').forEach(function(part) {
		part.remove();
	});
	_keeper = element('div', 'keeperPanel');
	_actions = element('div', 'actionPanel');
	_dock = element('div', 'dock', _keeper, _actions);
	layer().prepend(_dock);
	// The squares that fly off the board go over everything
	_flights = element('div', 'flights');
	layer().after(_flights);
	clock = new ClockCard(_keeper);
	next = new NextCard(_actions, function() {
		Plan.choose();
	});
	showing.clock = showing.next = null;
	followBoard(BoardGraphics.el());
	watchHeight();
}

// The board's classes say how high the level of each kind of tile is, which the
// shield, the sword and the squares that fly show too; and the dock comes and goes
// with the board
function followBoard(board) {
	function follow() {
		var classes = Array.from(board.classList).filter(function(name) {
			return BOARD_CLASSES.indexOf(name) < 0;
		});
		_dock.className = ['dock'].concat(classes).join(' ');
		_flights.className = ['flights'].concat(classes).join(' ');
	}
	if(watching != null) {
		watching.disconnect();
	}
	watching = new MutationObserver(follow);
	watching.observe(board, { attributes: true, attributeFilter: ['class'] });
	follow();
}

// Below the board, the dock may need more than one row: the board makes room for it
var heights = null;
function watchHeight() {
	if(typeof ResizeObserver == 'undefined') {
		return;
	}
	if(heights != null) {
		heights.disconnect();
	}
	heights = new ResizeObserver(function() {
		Graphics.layOut();
	});
	heights.observe(_dock);
}

function clockView() {
	var now = asks.clock ? asks.clock() : null;
	if(now == null) {
		return null;
	}
	var daily = State.daily;
	return {
		time: now.held ? 'held' : now.night ? 'night' : now.dusk ? 'dusk' : 'day',
		day: daily ? text('CLOCK_DAILY', Math.min(DAILY.nights, challengeDay(daily.startDay, State.dayNumber)), DAILY.nights) :
			text('DAY_N', State.dayNumber),
		name: text(now.held ? 'CLOCK_HELD' : now.night ? 'CLOCK_NIGHT' : now.dusk ? 'CLOCK_DUSK' : 'CLOCK_DAY'),
		left: now.left,
		total: now.total,
		moves: text('CLOCK_MOVES'),
		dusk: now.night ? 0 : DUSK_MOVES
	};
}

// What the keeper works towards; by night, no one builds
function nextView() {
	var plan = asks.plan && !document.body.classList.contains('night') ? asks.plan() : null;
	if(plan == null || plan.next == null) {
		return null;
	}
	var names = text('RESOURCE_NAMES');
	var type = plan.next.options.type.className;
	return {
		heading: text('NEXT_BUILDING'),
		name: Plan.buildingName(type),
		asked: State.prioritizedBuilding == type,
		bars: plan.bars.map(function(bar) {
			return { kind: bar.kind, label: names[bar.kind], blocks: bar.blocks, share: bar.share, waiting: bar.waiting };
		}),
		action: Plan.canChoose() ? text('NEXT_CHOOSE') : null
	};
}

function refresh() {
	var time = clockView(), building = nextView();
	if(time != null && JSON.stringify(time) !== showing.clock) {
		showing.clock = JSON.stringify(time);
		clock.show(time);
	}
	if(JSON.stringify(building) !== showing.next) {
		showing.next = JSON.stringify(building);
		next.show(building);
	}
}

export default {
	// Options: clock and plan, which ask the game the time of day and what the keeper
	// works towards next
	init: function(opts) {
		asks.clock = (opts && opts.clock) || null;
		asks.plan = (opts && opts.plan) || null;
		clearInterval(refreshing);
		makeDock();
		E.bind('gameLoaded', function() {
			clearInterval(refreshing);
			refreshing = setInterval(refresh, REFRESH_MS);
			refresh();
		});
		E.bind('phaseChange', refresh);
	},

	// The layer the interface is in, over the game
	layer: layer,

	// The panel with the keeper's status, and the one with what can be pressed
	keeper: function() {
		return _keeper;
	},

	actions: function() {
		return _actions;
	},

	// Where the squares fly that are gathered off the board
	flights: function() {
		return _flights;
	},

	// How tall the dock is below the board, in the interface's own pixels
	dockHeight: function() {
		return _dock != null && document.body.classList.contains('tall') ? _dock.offsetHeight : 0;
	},

	// The middle of a part of the dock on the screen, for what flies to it: the hearts,
	// the shield, the sword or the magic; null while it is not there
	placeOf: function(name) {
		var part = _dock && PLACES[name] ? _dock.querySelector(PLACES[name]) : null;
		var rect = part ? part.getBoundingClientRect() : null;
		return rect && rect.width > 0 ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : null;
	}
};
