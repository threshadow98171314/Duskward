import E from '../eventmanager.js';
import GameBoard from '../gameboard.js';
import Content from '../gamecontent.js';
import Graphics from './graphics.js';
import Settings from '../settings.js';
import Hud from './hud.js';
import { BoardView } from '../../render/board.ts';
import { EffectsView } from '../../render/effects.ts';
import { ResourceFlights } from '../../ui/flights.ts';
import { WORLD_HEIGHT } from '../../ui/fit.ts';
import { element } from '../../ui/dom.ts';

// The board on screen. The tiles are drawn on a canvas (src/render/board.ts); this
// module turns the board's draw requests into the view's animations, with the
// timing the rest of the game waits on, and keeps the grid of tiles as drawn. What
// a match gathers flies off the board as HTML (src/ui/flights.ts). Every animation
// here goes at the speed chosen in the settings (src/app/settings.js).

var G = null;
var _el = null;
var view = null;
var effects = null;
var flights = null;
// The bits off the tiles fly this far past the sides of the board
var BITS_FLY = 45;
// A long chain, a powder keg and the power tiles going off shake the board
var LONG_CHAIN = 8;
var tiles = [];
var CELL = 60;
var BOARD_PAD = 2;
var BOARD_BORDER = 2;
var FILL_DELAY = 100;
// The board's classes as last read: each kind of tile's level, and the dragon fight
var boardClasses = null;
var LEVEL_CLASS = /^(grain|wood|stone|clay|cloth|mana|lantern)(\d+)$/;

// How long an animation of so many milliseconds takes at the speed chosen
function ms(time) {
	return Settings.duration(time);
}

// Long chains speed up as they go, and tapping the board hurries the rest along
function paceOf(opts) {
	if(opts.hurried || opts.chain >= 13) {
		return 0.25;
	} else if(opts.chain >= 7) {
		return 0.5;
	} else if(opts.chain >= 4) {
		return 0.75;
	}
	return 1;
}

function el() {
	if (_el == null) {
		clearBoard();
		_el = createBoard(GameBoard.options.rows, GameBoard.options.columns);
		_el.classList.add('hidden');
		document.getElementById('gameContainer').appendChild(_el);
	}
	return _el;
}

function setTile(row, col, tile) {
	tiles[row] = tiles[row] || [];
	tiles[row][col] = tile;
}

function getTile(row, col) {
	return tiles[row] ? tiles[row][col] : null;
}

function clearBoard() {
	document.querySelectorAll('.gameBoard').forEach(function(board) {
		board.remove();
	});
}

function createBoard(rows, cols) {
	var el = element('div', 'gameBoard litBorder');
	// Tiles are bigger on phones
	var phone = !!GameBoard.options.mobile;
	CELL = phone ? 70 : 60;
	el.style.width = CELL * cols + 'px';
	el.style.height = CELL * rows + 'px';
	var canvas = element('canvas', 'boardCanvas');
	var tileContainer = element('div', 'tileContainer', canvas);
	tileContainer.id = 'tileContainer';
	el.appendChild(tileContainer);
	if(view != null) {
		view.stop();
	}
	view = new BoardView(canvas, { rows: rows, columns: cols, cell: CELL, pad: BOARD_PAD, scale: phone ? 1.15 : 1 });
	view.beforeDraw = followPage;
	view.setNight(document.body.classList.contains('night'), false);
	view.start();
	makeEffects(el, cols, rows);
	flights = null;
	// For debugging from the browser console
	window.boardView = function() {
		return view;
	};
	return el;
}

// Effects over the board and over the world, each on a canvas in front of it; the world
// takes its own in (see ./world.js). The whole board moves while it shakes, and the
// world with it.
function makeEffects(board, cols, rows) {
	var canvases = { board: element('canvas', 'effectsCanvas'), world: element('canvas', 'effectsCanvas') };
	board.appendChild(canvases.board);
	if(effects != null) {
		effects.stop();
	}
	effects = new EffectsView(canvases, {
		world: { width: CELL * cols + 2 * BOARD_PAD, height: WORLD_HEIGHT },
		board: { rows: rows, columns: cols, cell: CELL, pad: BOARD_PAD }
	});
	effects.onShake = function(dx, dy) {
		board.style.translate = dx || dy ? dx + 'px ' + dy + 'px' : '';
	};
	effects.start();
}

// The view follows the page: night falls on the body, and the board's classes say
// each kind of tile's level and whether the dragon has changed them (see changeTiles).
// With the colourblind patterns on, it also shows the moves each powder keg has left.
function followPage() {
	view.setNight(document.body.classList.contains('night'));
	view.patterns = !!Settings.get('colorblindPatterns');
	if(view.patterns) {
		tiles.forEach(function(row, r) {
			(row || []).forEach(function(tile, c) {
				if(tile && tile.effects.has('explosive')) {
					var effect = GameBoard.effectAt(r, c);
					tile.count = effect ? effect.duration : undefined;
				}
			});
		});
	}
	var classes = _el ? _el.className : '';
	if(classes !== boardClasses) {
		boardClasses = classes;
		var levels = {};
		classes.split(/\s+/).forEach(function(name) {
			var match = LEVEL_CLASS.exec(name);
			if(match) {
				levels[match[1]] = Math.max(levels[match[1]] || 1, Number(match[2]));
			}
		});
		view.levels = levels;
		effects.levels = levels;
		view.dragonFight = /(^|\s)dragonFight(\s|$)/.test(classes);
	}
}

function drawSwapTiles(opts) {
	var t1 = getTile(opts.pos1.row, opts.pos1.col);
	var t2 = getTile(opts.pos2.row, opts.pos2.col);
	setTile(opts.pos1.row, opts.pos1.col, t2);
	setTile(opts.pos2.row, opts.pos2.col, t1);
	view.slide(t1, opts.pos2.row, opts.pos2.col, 0, ms(200));
	view.slide(t2, opts.pos1.row, opts.pos1.col, 0, ms(200));
	return ms(200);
}

function drawBoardClear() {
	for(var row in tiles) {
		for(var col in tiles[row]) {
			removeTile(row, col);
		}
	}
	return ms(300);
}

// The new tiles drop in one by one, from the far corner
function drawFillBoard(tileString) {
	var rows = GameBoard.options.rows, cols = GameBoard.options.columns;
	var mTime = (rows + cols) * FILL_DELAY;
	tileString.split(GameBoard.SEP).slice(0, cols).forEach(function(column, col) {
		column.split('').forEach(function(tileChar, row) {
			var tile = newTile(row, col, tileChar);
			var delay = 200 + mTime - ((row + (cols - col)) * FILL_DELAY);
			view.slide(tile, row, col, ms(delay), ms(200));
			setTimeout(function() {
				E.trigger('tileDrop');
			}, ms(delay + 100));
		});
	});
	return ms(mTime + 200);
}

// Where what is gathered goes, as a point in the board's own pixels: off one side of
// the world; to the stockpile, at the left of the village; or to a part of the
// interface. The window decides where all of these are.
var STOCKPILE = 30;
function placeOnBoard(place, side) {
	var at = null;
	if(place == 'side') {
		at = inWorld(side == 'left' ? 0 : G.worldWidth());
	} else if(place != 'stores') {
		at = Hud.placeOf(place) || Hud.placeOf('hearts');
	}
	at = at || inWorld(STOCKPILE);
	var rect = _el.getBoundingClientRect();
	var scale = rect.width / size().width;
	return scale > 0 ? [(at.x - rect.left) / scale, (at.y - rect.top) / scale] : [0, 0];
}

// A place in the world on the screen, a little above the ground
var ABOVE_GROUND = 20;
function inWorld(x) {
	var rect = G.world().getBoundingClientRect();
	var scale = rect.width / G.worldWidth();
	return { x: rect.left + x * scale, y: rect.bottom - ABOVE_GROUND * scale };
}

// What a matched tile gathers flies off to where it goes: by day, to the stockpile,
// the keeper or their magic; by night, to the shield, the sword or off one side.
// The places are looked up once for a whole match.
function drawMatchEffect(pos, type, isNight, side, places) {
	if(type != null && GameBoard.shouldDrawResourceEffect(type)) {
		var place = type.effectDest[isNight ? 'night' : 'day'];
		places[place] = places[place] || placeOnBoard(place, side);
		flights = flights || new ResourceFlights(Hud.flights(), CELL);
		flights.send(pos.row, pos.col, type.className, places[place]);
	}
}

// The board's size with its frame
function size() {
	var frame = 2 * (BOARD_PAD + BOARD_BORDER);
	return { width: CELL * GameBoard.options.columns + frame, height: CELL * GameBoard.options.rows + frame };
}

// Matched tiles fade away, the tiles above them drop into their places, and new
// tiles drop in from above the board
function drawMatch(opts) {
	var pace = paceOf(opts);
	var dropping = [];
	// Fewer bits fly off the tiles of a chain played out fast
	var bits = pace <= 0.5 ? 2 : 5;
	var places = {};
	(opts.removed || []).forEach(function(removed) {
		var pos = removed.position;
		removeTile(pos.row, pos.col);
		drawMatchEffect(pos, removed.type, opts.isNight, opts.side, places);
		if(removed.type) {
			effects.tileBits(pos.row, pos.col, removed.type.className, bits);
		}
		// Each tile above it drops a cell
		for(var r = pos.row - 1; r >= 0; r--) {
			var t = getTile(r, pos.col);
			if(t) {
				t.row++;
				dropping.push(t);
			}
		}
	});
	(opts.added || []).forEach(function(added) {
		dropping.push(newTile(added.row, added.col, added.char));
	});
	// A matched tile can drop before its own turn to go comes; it stays gone
	var moved = [];
	dropping.forEach(function(t) {
		if(moved.indexOf(t) < 0 && t.fade == null) {
			moved.push(t);
			setTile(t.row, t.column, t);
			view.slide(t, t.row, t.column, ms(200 * pace), ms(200 * pace));
		}
	});

	if(opts.chain >= LONG_CHAIN && !opts.hurried) {
		effects.shake(2, 250);
	}
	setTimeout(function() {
		E.trigger('tileDrop');
	}, ms(300 * pace));
	return ms(400 * pace);
}

// A new tile waits above the board, a board's height up, to drop into its cell
function newTile(row, col, tileChar) {
	var tile = view.add(Content.getResourceType(tileChar).className, row, col, row - GameBoard.options.rows);
	setTile(row, col, tile);
	return tile;
}

function removeTile(row, col) {
	var t = getTile(row, col);
	setTile(row, col, null);
	if(t) {
		view.fade(t, ms(200));
	}
}

function drawTileEffect(options) {
	var tile = getTile(options.row, options.column);
	if(tile) {
		view.setEffect(tile, options.effectType, true);
	}
}

function removeTileEffect(options) {
	var tile = getTile(options.row, options.column);
	if(tile) {
		view.setEffect(tile, options.effectType, false);
	}
}

function explode(options) {
	view.explode({ row: options.row, column: options.column });
	effects.shake(5, 400);
}

export default {
	init: function() {
		G = Graphics;
		tiles.length = 0;
		_el = null;
		boardClasses = null;
		el();

		E.bind('drawEffect', drawTileEffect);
		E.bind('drawRemoveEffect', removeTileEffect);
		E.bind('tileExplode', explode);
		E.bind('gameLoaded', function() {
			el().classList.remove('hidden');
		});
	},

	// The board's element
	el: el,

	// The board's size with its frame, in the game's pixels
	size: size,

	// How wide the frame's line is on this screen: a browser has it end on a whole pixel
	// of the screen
	border: function() {
		return parseFloat(getComputedStyle(_el).borderTopWidth) || BOARD_BORDER;
	},

	// Makes the canvases as sharp as the screen shows them
	fit: function(ratio) {
		view.fit(ratio);
		effects.fit('board', ratio, { left: BITS_FLY, right: BITS_FLY, top: 0 });
		view.draw();
		effects.draw();
	},

	handleDrawRequest: function(requestString, options) {
		switch(requestString.toLowerCase()) {
			case 'clear':
				return drawBoardClear(options);
			case 'fill':
				return drawFillBoard(options);
			case 'swap':
				return drawSwapTiles(options);
			case 'match':
				return drawMatch(options);
		}
	},

	// The cell under a point on the screen, as { row, column }, or null
	cellAt: function(clientX, clientY) {
		return view.cellAtClient(clientX, clientY);
	},

	cellSize: function() {
		return CELL;
	},

	// Effects over the world and the board, and the board shaking (src/render/effects.ts)
	effects: function() {
		return effects;
	},

	// The level each kind of tile has reached, as the board's classes say
	levels: function() {
		return view ? view.levels : {};
	},

	// Marks the tile in a cell as picked up; null puts it down
	select: function(cell) {
		view.select(cell ? getTile(cell.row, cell.column) : null);
	},

	// Where a cell is on the screen
	cellRect: function(cell) {
		return view ? view.clientRectOf(cell) : null;
	},

	// Points out a move, two cells as { row, column }; null takes the hint away
	hint: function(a, b) {
		if(view) {
			view.hint(a || null, b || null);
		}
	},

	// Tiles of these kinds fade out while their pictures change, then back in
	hideKinds: function(kinds) {
		view.hideKinds(kinds);
	},

	showKinds: function(kinds) {
		view.showKinds(kinds);
	}
};
