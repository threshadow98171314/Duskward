import Util from './util.js';
import EventManager from './eventmanager.js';
import Resources from './resources.js';
import Content from './gamecontent.js';
import State from './gamestate.js';
import * as Board from '../core/board.ts';
import { createRandom } from '../core/random.ts';

// The rules live in src/core/board.ts. This module keeps the board for the game,
// turns what the rules report into events and draw requests, and waits for each
// animation to finish before settling the next wave.

var board = null;
var random = null;
var swapSide = null;
var lastSwitch = null;
var moved = false;
var checkQueued = false;
// The player asked to fast-forward the chain being settled
var hurried = false;
// What the board asks of the rest of the game: whether it is paused, whether it is
// night, and whether the Eclipse is out. The engine says how to tell as it starts
// the board; on its own (as in the tests), the board plays by day and never stops.
var asks = null;
// What to do once the animation being drawn is over
var waiting = null;

function never() {
	return false;
}

// The board waits for each animation to be drawn before it goes on
function waitFor(next) {
	if(waiting != null) {
		throw "Already waiting on graphics!";
	}
	waiting = next;
}

function graphicsDone() {
	if(typeof waiting == 'function') {
		var next = waiting;
		waiting = null;
		next();
	}
}

var GameBoard = {
	SEP: 'X',
	options : {
		rows : 8,
		columns : 8
	},
	init : function(opts) {
		opts = opts || {};
		// Tests and replays can pass their own random number generator
		random = opts.random ? opts.random : createRandom();
		asks = {
			paused: opts.paused || never,
			night: opts.night || never,
			eclipseOut: opts.eclipseOut || never
		};
		waiting = null;
		Util.extend(this.options, { rows: opts.rows, columns: opts.columns, mobile: opts.mobile });
		Resources.loaded = false;
		board = Board.createBoard(this.options.rows, this.options.columns);
		lastSwitch = null;
		checkQueued = false;
		hurried = false;

		EventManager.bind('graphicsActionComplete', graphicsDone);
		EventManager.bind("refreshBoard", refreshBoard);
		EventManager.bind("createTileEffect", createEffect);
		EventManager.bind("tilesSwapped", expireEffects);
		EventManager.bind("dayBreak", releaseAllBinds);
		EventManager.bind("afterUnpaused", function() {
			if(checkQueued) {
				checkMatches();
			}
		});

		window.tiles = function() {
			for(var row = 0; row < board.rows; row++) {
				console.log(board.tiles.slice(row * board.columns, (row + 1) * board.columns).join(''));
			}
		};
	},

	switchTiles: function(pos1, pos2) {
		var cb = checkMatches;
		if(!pos1 && !pos2 && lastSwitch) {
			// We are reverting a switch
			pos1 = lastSwitch.pos2;
			pos2 = lastSwitch.pos1;
			cb = function() {};
		}

		swapSide = pos1.col < GameBoard.options.columns / 2 ? 'left' : 'right';
		lastSwitch = {
			pos1: pos1,
			pos2: pos2
		};
		Board.swapTiles(board, { row: pos1.row, column: pos1.col }, { row: pos2.row, column: pos2.col });
		moved = true;

		waitFor(cb);
		EventManager.trigger('draw', ['board.swap', {
			pos1: pos1,
			pos2: pos2
		}]);
	},

	// The board draws its tiles from this seed from now on, so the same seed and the
	// same moves give the same board: today's challenge is played on the board of the day
	reseed: function(seed) {
		random = createRandom(seed);
	},

	addEffectRandomly: function(effectType) {
		createEffect(random.int(GameBoard.options.rows), random.int(GameBoard.options.columns), effectType);
	},

	bindRandomTile: function() {
		GameBoard.addEffectRandomly('shadowBind');
	},

	isBound: function(row, col) {
		return Board.isBound(board, { row: row, column: col });
	},

	// The tile in a cell, by its code, and the effect on it with the moves it has
	// left, if any; null before there is a board
	tileAt: function(row, col) {
		return board == null ? null : Board.tileAt(board, row, col);
	},

	effectAt: function(row, col) {
		return board == null ? null : Board.effectAt(board, row, col);
	},

	// A move to point out to a player who has stopped, as two cells, or null
	hint: function() {
		return board == null ? null : Board.hintMove(board);
	},

	availableTiles: function() {
		return Object.keys(tileMap());
	},

	// Moves wait while an animation is drawn
	canMove: function() {
		return waiting == null;
	},

	// Plays the rest of the chain being settled at full speed
	hurry: function() {
		if(board.chain > 0) {
			hurried = true;
		}
	},

	shouldDrawResourceEffect: function(resourceType) {
		return resourceType == Content.ResourceType.Grain || State.hasBase();
	}
};

// Whether the building that brings a kind of tile onto the board stands
function unlocked(resourceType) {
	return State.hasBuilding(Content.getBuildingType(resourceType.unlockedBy));
}

// How likely each kind of tile is to appear; buildings unlock more kinds
function tileMap() {
	var map = {
		'g' : 2,
		'w' : 2,
		's' : 2
	};

	if(unlocked(Content.ResourceType.Clay)) {
		map.c = 2;
	}
	if(unlocked(Content.ResourceType.Cloth)) {
		map.l = 2;
	}
	if(unlocked(Content.ResourceType.Lantern)) {
		map.f = 1;
	}
	// Lantern light is the one thing that hurts the Eclipse
	if(asks.eclipseOut()) {
		map.f = 2;
	}

	return map;
}

// The board graphics take the tiles column by column, each column ending in SEP
function tileString() {
	var s = '';
	for(var col = 0; col < board.columns; col++) {
		for(var row = 0; row < board.rows; row++) {
			s += Board.tileAt(board, row, col);
		}
		s += GameBoard.SEP;
	}
	return s;
}

function fill() {
	Board.fillBoard(board, tileMap(), random);
	waitFor(function() {});
	EventManager.trigger("draw", ['board.fill', tileString()]);
}

function noMoreMoves() {
	// Refresh the board and incur penalties
	refreshBoard();
	EventManager.trigger('noMoreMoves');
}

function refreshBoard() {
	board.effects.fill(null);
	board.pendingPowers = [];
	waitFor(fill);
	EventManager.trigger("draw", ['board.clear', {}]);
}

function checkMatches() {
	if(asks.paused()) {
		checkQueued = true;
		return;
	}
	checkQueued = false;

	var hadPowers = board.pendingPowers.length > 0;
	var wave = Board.resolveWave(board, {
		weights: tileMap(),
		gems: !asks.night() && State.magicEnabled()
	}, random);

	wave.placed.forEach(function(power) {
		drawEffect(power.row, power.column, power.type);
	});
	if(hadPowers) {
		EventManager.trigger('powerCreated');
	}

	if(wave.matched) {
		if(lastSwitch) {
			State.count('SWAPPED', 1);
		}
		wave.bursts.forEach(announceBurst);
		wave.released.forEach(function(position) {
			drawRemoveEffect(position.row, position.column, 'shadowBind');
		});

		var resourcesGained = {};
		for(var tile in wave.gathered) {
			resourcesGained[Content.getResourceType(tile).className] = wave.gathered[tile];
		}
		lastSwitch = null;

		waitFor(checkMatches);
		EventManager.trigger('draw', ['board.match', {
			removed: wave.removed.map(function(cleared) {
				return {
					position: { row: cleared.row, col: cleared.column },
					type: cleared.tile ? Content.getResourceType(cleared.tile) : null
				};
			}),
			added: wave.added.map(function(added) {
				return { row: added.row, col: added.column, char: added.tile };
			}),
			isNight: asks.night(),
			side: swapSide,
			chain: wave.chain,
			hurried: hurried
		}]);
		EventManager.trigger('tilesCleared', [resourcesGained, swapSide, moved]);
		if(wave.chain > 1) {
			EventManager.trigger('chainCombo', [wave.chain]);
		}
		if(wave.gauge > 0) {
			EventManager.trigger('gaugeGain', [wave.gauge]);
		}
	} else {
		hurried = false;
		EventManager.trigger('tilesSwapped', [lastSwitch == null]);
		State.setIfHigher('CHAIN', wave.chain);
		if(lastSwitch) {
			// Revert the switch
			GameBoard.switchTiles();
		} else if(!Board.movesAvailable(board)) {
			noMoreMoves();
		}
	}
	moved = false;
}

function announceBurst(burst) {
	var at = { row: burst.row, column: burst.column };
	switch(burst.type) {
	case 'lanternPower':
		EventManager.trigger('lanternBurst', [at]);
		break;
	case 'sunPower':
		EventManager.trigger('sunBurst', [at]);
		break;
	case 'explosive':
		EventManager.trigger('hurtDude', [Board.EXPLOSION_DAMAGE]);
		EventManager.trigger('tileExplode', [at]);
		break;
	}
}

function drawEffect(row, column, effectType) {
	EventManager.trigger('drawEffect', [{
		row: row,
		column: column,
		effectType: effectType
	}]);
}

function drawRemoveEffect(row, column, effectType) {
	EventManager.trigger('drawRemoveEffect', [{
		row: row,
		column: column,
		effectType: effectType
	}]);
}

function createEffect(row, column, effectType) {
	if(Board.addEffect(board, { row: row, column: column }, effectType)) {
		drawEffect(row, column, effectType);
	}
}

function releaseAllBinds() {
	Board.releaseAllBinds(board).forEach(function(position) {
		drawRemoveEffect(position.row, position.column, 'shadowBind');
	});
}

// Effects that wear off count down after every move that made a match
function expireEffects(matched) {
	if(matched) {
		Board.expireEffects(board).forEach(function(effect) {
			drawRemoveEffect(effect.row, effect.column, effect.type);
		});
	}
}

export default GameBoard;
