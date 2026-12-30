import EventManager from '../eventmanager.js';
import TextStore from '../textStore.js';
import Options from '../gameoptions.js';
import BoardGraphics from './gameboard.js';
import WorldGraphics from './world.js';
import LootGraphics from './loot.js';
import MagicGraphics from './magic.js';
import AudioGraphics from './audio.js';
import Hud from './hud.js';
import System from './system.js';
import Sprites from './sprites.js';
import { StatusBar, heartsFor } from '../../ui/status.ts';
import { Notices } from '../../ui/notices.ts';
import { TitleScreen } from '../../ui/title.ts';
import { EndScreen } from '../../ui/ending.ts';
import { DOCK_HEIGHT, fitTitle, fitWindow, TITLE_HORIZON, WORLD_HEIGHT } from '../../ui/fit.ts';
import { sharpness } from '../../render/surface.ts';
import { followEdges, windowEdges } from '../../platform/edges.ts';
import State from '../gamestate.js';
import Settings from '../settings.js';
import { ACHIEVEMENTS } from '../../content/achievements.ts';
import { earnedCount } from '../../core/achievements.ts';
import { deviceStorage, readEarned } from '../../platform/achievements.ts';
import VowGraphics from './vows.js';
import DailyGraphics from './daily.js';
import { DAILY } from '../../content/daily.ts';
import { challengeDay, challengeOver, dayKey } from '../../core/daily.ts';

var textStore;
var _ww = null, _wh = null;
// At the edges of the sky the sun or moon hangs this far above the ground
var SUN_LOW_ABOVE = 80;
// The keeper's status beside the board, and the words that come up over it (src/ui)
var status = null;
var notices = null;
var isDragon = false;
// The keeper, as the engine finds them
var keeper = function() {
	return null;
};

function handleDrawRequest(requestString, options) {
	var moduleString = requestString.substring(0, requestString.indexOf('.'));
	requestString = requestString.substring(requestString.indexOf('.') + 1);
	
	var module = null;
	switch(moduleString.toLowerCase()) {
		case 'board':
			module = BoardGraphics;
			break;
		case 'world':
			module = WorldGraphics;
			break;
		case 'loot':
			module = LootGraphics;
			break;
		case 'magic':
			module = MagicGraphics;
			break;
		case 'audio':
			module = AudioGraphics;
			break;
	}
	
	var time = 0;
	if(module != null && module.handleDrawRequest) {
		time = module.handleDrawRequest(requestString, options);
	}
	
	setTimeout(function() {
		EventManager.trigger('graphicsActionComplete');
	}, time);
}

// The sun and moon take this long to move, and rise from the far left of the sky
var CELESTIAL_MOVE = 500;
var SKY_EDGE = 15;
// A building takes this long to rise; the buildings rising now, with their timers
var BUILD_TIME = 5000;
var BUILDING_WIDTH = 60;
// How far in front of the keeper their blows land
var BLOW_REACH = 14;
var raising = new Map();
// The dragon shows up this high in the sky, and the ground shakes this hard as it roars
var DRAGON_FLIES_FROM = 200;
var ROAR_SHAKE = 8;

// Sparks fly where the keeper's blow lands, in front of them
function keeperHit() {
	var dude = keeper();
	if(dude) {
		Graphics.effects().sparks(dude.p() + (dude.facing == 'left' ? -BLOW_REACH : BLOW_REACH));
	}
}

// Dust rises along the foot of a building that has just stood up
function buildingStands(building) {
	Graphics.effects().dust(building.p(), BUILDING_WIDTH);
}

// Tiles of these kinds fade out, change their pictures (the board's classes say
// each kind's level, and whether the dragon has changed them), and fade back in
function changeTiles(tileTypes, classToAdd, classToRemove) {
	BoardGraphics.hideKinds(tileTypes);
	setTimeout(function() {
		var board = BoardGraphics.el().classList;
		classNames(classToRemove).forEach(function(name) {
			board.remove(name);
		});
		classNames(classToAdd).forEach(function(name) {
			board.add(name);
		});
		BoardGraphics.showKinds(tileTypes);
	}, 300);
}

// The classes in a list of them, which may be empty
function classNames(list) {
	return list.split(/\s+/).filter(Boolean);
}

// The end screen (src/ui/ending.ts), made the first time it comes down
var endScreen = null;
function ending() {
	if(endScreen == null) {
		endScreen = new EndScreen(Hud.layer(), {
			clear: Graphics.getText('CLEAR'),
			continue: Graphics.getText('CONTINUE'),
			newGamePlus: Graphics.getText('NEWGAMEPLUS')
		}, continueGame, newGamePlus);
	}
	return endScreen;
}

// The world blows up in light, and the counts of the game come down
function gameOver(counts) {
	document.body.classList.add('bigExplosion');
	setTimeout(function() {
		ending().show(Object.keys(counts || {}).map(function(key) {
			return [Graphics.getText(key) || 0, counts[key]];
		}));
	}, 2000);
}

function continueGame() {
	EventManager.trigger('phaseChange', [false]);
	ending().hide();
	BoardGraphics.el().classList.remove('dragonFight');
	var page = document.body.classList;
	setTimeout(function() {
		page.add('fadeOut');
	}, 1400);
	setTimeout(function() {
		page.remove('bigExplosion', 'fadeOut');
	}, 2800);
}

// New Game+ begins under the vows the keeper takes on; or the end comes back down,
// if they turn back
function newGamePlus() {
	ending().hide();
	VowGraphics.choose(State.vows, function(vows) {
		if(vows == null) {
			ending().comeBack();
			return;
		}
		BoardGraphics.el().classList.remove('dragonFight');
		var page = document.body.classList;
		page.remove('night');
		setTimeout(function() {
			page.add('fadeOut');
			EventManager.trigger('prestige', [vows]);
		}, 1400);
		setTimeout(function() {
			page.remove('bigExplosion', 'fadeOut');
		}, 2800);
	});
}

function dropBlock(block, building) {
	Graphics.updateCosts(building);
}

// The title screen (src/ui/title.ts), with a slot for each saved game
var titleScreen = null;
function title() {
	if(titleScreen == null) {
		titleScreen = new TitleScreen(document.getElementById('loadingScreen'), {
			newGame: Graphics.getText('NEWGAME'),
			import: Graphics.getText('IMPORT'),
			export: Graphics.getText('EXPORT'),
			delete: Graphics.getText('DELETE'),
			confirm: Graphics.getText('CONFIRM'),
			cancel: Graphics.getText('CANCEL'),
			importCode: Graphics.getText('IMPORT_CODE'),
			exportCode: Graphics.getText('EXPORT_CODE'),
			areYouSure: Graphics.getText('ARE_YOU_SURE'),
			importInvalid: Graphics.getText('IMPORT_INVALID'),
			day: function(day) {
				return Graphics.getText('DAY_N', day);
			}
		}, {
			choose: function(slot) {
				EventManager.trigger('slotChosen', [slot]);
			},
			exportCode: function(slot) {
				return State.getExportCode(slot);
			},
			importCode: function(slot, code) {
				EventManager.trigger('importSlot', [slot, code]);
			},
			remove: function(slot) {
				EventManager.trigger('deleteSlot', [slot]);
			}
		});
	}
	return titleScreen;
}

// A save slot's game, as the title screen shows it; null for an empty slot
function savedGame(slotInfo) {
	return slotInfo === 'empty' ? null : slotInfo;
}

// Fits everything into the window (src/ui/fit.ts): the game as large as it goes, the
// title, and the interface around them. The style sheets lay it all out from what is
// written on the page here (see layout.css), and each canvas is made as sharp as the
// screen shows it. On the title, the land lies lower, and comes up as a game starts. A
// phone's notch and the bar at its foot take up some of the window: only the land goes on
// behind them.
// A window with less room than this beside the board, in the interface's pixels, is short
var SHORT_BESIDE = 440;
// How large a cell of the board is on the screen
var cellOnScreen = 0;
// Whether the land is still coming up from where the title had it
var landRises = false;
function layOut() {
	var root = document.documentElement, body = document.body.classList;
	var edges = windowEdges(document);
	var page = { width: root.clientWidth - edges.left - edges.right, height: root.clientHeight - edges.top - edges.bottom };
	var density = window.devicePixelRatio || 1;
	var dock = Hud.dockHeight() || DOCK_HEIGHT;
	var fit = fitWindow(page, BoardGraphics.size(), dock, density);
	var world = fit.world;
	var titleFit = fitTitle(page);
	var sizes = {
		'page-width': page.width,
		'page-height': page.height,
		'board-left': fit.board.left,
		'board-top': fit.board.top,
		'board-width': fit.board.width,
		'board-height': fit.board.height,
		'world-left': world.left,
		'ground': world.ground,
		'column': fit.column,
		'frame': BoardGraphics.border(),
		'panel': fit.panel,
		'dock-height': dock,
		'horizon': page.height * TITLE_HORIZON
	};
	Object.keys(sizes).forEach(function(name) {
		root.style.setProperty('--' + name, sizes[name] + 'px');
	});
	root.style.setProperty('--scale', fit.scale);
	root.style.setProperty('--zoom', world.scale / fit.scale);
	root.style.setProperty('--hud', fit.hud);
	root.style.setProperty('--title', titleFit.scale);
	body.toggle('wide', fit.wide);
	body.toggle('tall', !fit.wide);
	body.toggle('beside', fit.beside);
	body.toggle('broad', fit.broad);
	body.toggle('roomy', fit.roomy);
	body.toggle('short', fit.wide && (page.height - fit.board.top) / fit.hud < SHORT_BESIDE);
	body.toggle('titleAcross', titleFit.wide);
	cellOnScreen = BoardGraphics.cellSize() * fit.scale;

	// The land reaches the edges of the window, whatever the game's scale is, and a little
	// past them, as a browser may draw it a pixel off
	var low = body.contains('titleScreen') || landRises;
	var ground = low ? Math.max(page.height * TITLE_HORIZON, world.ground) : world.ground;
	WorldGraphics.fit(sharpness(world.scale, density), {
		left: Math.ceil((edges.left + world.left) / world.scale) + 1,
		right: Math.ceil((page.width + edges.right - world.left - world.width) / world.scale) + 1,
		top: Math.max(0, Math.ceil((edges.top + ground) / world.scale - WORLD_HEIGHT) + 1),
		below: Math.ceil((page.height + edges.bottom - world.ground) / world.scale) + 1
	}, fit.beside ? Math.round((fit.board.left - world.left - world.width) / world.scale) : Infinity);
	BoardGraphics.fit(sharpness(fit.scale, density));
}

// The page changes size with the window, and as the full screen comes and goes; and a
// phone's notch changes sides as it is turned
var listeningToResize = false;
function followWindow() {
	if(!listeningToResize) {
		listeningToResize = true;
		window.addEventListener('resize', layOut);
		followEdges(document, layOut);
	}
}

function activateHyperspace() {
	document.body.classList.add('hyperspace');
	setTimeout(function() {
		document.body.classList.remove('hyperspace');
	}, 1000);
}

function setPaused(p) {
	document.body.classList.toggle('paused', p);
}

var Graphics = {
	init: function(opts) {
		isDragon = false;
		keeper = opts.keeper || keeper;
		document.body.classList.remove('night');
		document.body.classList.toggle('ios', !!opts.ios);

		textStore = new TextStore(Options.get('language') || TextStore.detectLocale());
		document.documentElement.lang = textStore.localeName == 'zh-TW' ? 'zh-Hant-TW' : 'en';

		EventManager.bind('draw', handleDrawRequest);
		
		EventManager.bind('pause', setPaused.bind(this, true));
		EventManager.bind('unpause', setPaused.bind(this, false));
		EventManager.bind('monsterKilled', this.monsterKilled);
		EventManager.bind('sharpHit', keeperHit);
		EventManager.bind('bluntHit', keeperHit);
		EventManager.bind('buildingComplete', buildingStands);
		EventManager.bind('healthChanged', this.updateHealthBar);
		EventManager.bind('dayBreak', this.handleDayBreak);
		EventManager.bind('gameOver', gameOver);
		EventManager.bind('blockDown', dropBlock);
		EventManager.bind('keySequenceComplete', activateHyperspace);
		EventManager.bind('longLoad', function() {
			title().longLoad(Graphics.getText('LONG_LOAD'), Graphics.getText('NO_SOUND'),
				window.location + (window.location.search.length > 0 ? '&' : '?') + 'silent');
		});

		BoardGraphics.init();
		WorldGraphics.init({ plan: opts.plan });
		Hud.init({ clock: opts.clock, plan: opts.plan });
		System.init();
		status = new StatusBar(Hud.keeper(), WorldGraphics.element());
		notices = new Notices(WorldGraphics.element(), BoardGraphics.el());
		LootGraphics.init();
		MagicGraphics.init();
		if(!opts.silent) {
			AudioGraphics.init();
		}
		layOut();
		followWindow();
		// The land comes up from where the title had it, and the sky is cut to size only
		// once it is there. The page leaves the title right after the game has loaded.
		EventManager.bind('gameLoaded', function() {
			landRises = true;
			setTimeout(function() {
				WorldGraphics.onceLandRests(function() {
					landRises = false;
					layOut();
				});
			}, 0);
		});
	},

	// Fits everything into the window again
	layOut: layOut,
	
	isReady: function() {
		return Sprites.isReady() && textStore && textStore.isReady();
	},
	
	getText: function(key) {
		return textStore.get.apply(textStore, arguments);
	},

	getLocale: function() {
		return textStore.localeName;
	},
	
	// The size of the world, as laid out on the page
	worldWidth: function() {
		if(_ww == null) {
			_ww = parseFloat(getComputedStyle(WorldGraphics.element()).width);
		}
		return _ww;
	},

	worldHeight: function() {
		if(_wh == null) {
			_wh = parseFloat(getComputedStyle(WorldGraphics.element()).height);
		}
		return _wh;
	},

	// The world's element, above the board
	world: function() {
		return WorldGraphics.element();
	},

	// Adds a part to the menu
	addToMenu: function(part) {
		System.addToMenu(part);
	},

	// Puts the menu away, if it is open
	closeMenu: function() {
		System.closeMenu();
	},
	
	// The sun or moon climbs to the top of the sky at midday, and sinks again towards
	// the mountains as the day goes on
	moveCelestial: function(entity) {
		var pos = entity.p();
		var low = Graphics.worldHeight() - SUN_LOW_ABOVE;
		var height = (Math.abs(pos - Graphics.worldWidth() / 2) / (Graphics.worldWidth() / 2)) * low;
		WorldGraphics.sky().moveSun(pos, Math.floor(height), CELESTIAL_MOVE);
	},

	updateSun: function(celestial) {
		WorldGraphics.sky().showSun(celestial.animationRow, celestial.frame);
	},

	// How much of the sun the Eclipse has eaten, from 0 to 1
	setSunBite: function(bite) {
		WorldGraphics.sky().setBite(bite);
	},

	// Where the village's buildings stand, each keeping a light burning at night
	setVillageLights: function(xs) {
		WorldGraphics.sky().setLights(xs);
	},

	// The duskshards found so far, gathered in the tower that stands at x
	setShards: function(count, x) {
		WorldGraphics.village().setShards(count, x);
	},
	
	setNight: function(night) {
		document.body.classList.toggle('night', !!night);
	},
	
	// Day turns to night or back: the sun (or moon) sets, the other rises at the far
	// left. The game waits for it, at the speed chosen in the settings.
	phaseTransition: function(celestial, callback) {
		var sky = WorldGraphics.sky();
		var below = Graphics.worldHeight() + 10;
		sky.moveSun(celestial.p(), below, Settings.duration(CELESTIAL_MOVE));
		document.body.classList.toggle('night');
		var _g = this;
		setTimeout(function() {
			celestial.animation(document.body.classList.contains('night') ? 1 : 0);
			sky.moveSun(SKY_EDGE, below, 0);
			setTimeout(function() {
				_g.raiseCelestial(celestial);
				if(callback != null) {
					callback();
				}
			}, Settings.duration(500));
		}, Settings.duration(900));
	},
	
	raiseCelestial: function(celestial) {
		celestial.p(15);
		this.moveCelestial(celestial);
	},
	
	// A building joins the village: standing if it has been raised, otherwise still underground
	addBuilding: function(building, standing) {
		WorldGraphics.village().add(building, {
			sprite: building.options.spriteName,
			row: building.animationRow || 0,
			x: building.p(),
			standing: standing
		});
	},

	removeBuilding: function(building) {
		WorldGraphics.village().remove(building);
	},

	// The bars of materials delivered to a building, split into the blocks each takes;
	// once there are any, the building it will replace lifts for it
	updateCosts: function(building) {
		var show = false;
		var costs = [];
		for(var r in building.requiredResources) {
			var total = building.options.type.cost[r];
			var has = total - building.requiredResources[r];
			if(has > 0) show = true;
			costs.push({ kind: r, share: has / total, blocks: total });
		}
		WorldGraphics.village().setCosts(building, costs);
		if(show) {
			var replaces = building.getReplaces(State);
			if(replaces) {
				Graphics.markUpgrading(replaces, building);
			}
		}
	},

	// The building on a point of the screen that the keeper can be asked to see to first
	buildingAt: function(clientX, clientY) {
		return WorldGraphics.village().buildingAtClient(clientX, clientY);
	},

	// The star over the building the keeper sees to first; null takes it down
	markPriority: function(building) {
		WorldGraphics.village().setPriority(building);
	},
	
	// The cell of the board under a point on the screen, or null
	tileAt: function(clientX, clientY) {
		return BoardGraphics.cellAt(clientX, clientY);
	},

	// The size of a cell of the board on the screen
	tileOnScreen: function() {
		return cellOnScreen;
	},

	// Flashes, beams, blasts and loot over the world and the board, and shaking it
	effects: function() {
		return BoardGraphics.effects();
	},

	selectTile: function(cell) {
		BoardGraphics.select(cell);
	},

	deselectTile: function() {
		BoardGraphics.select(null);
	},

	// Points out a move on the board: its two cells nudge towards each other; null stops
	hintMove: function(a, b) {
		BoardGraphics.hint(a, b);
	},

	// A building lifts while its upgrade gathers materials, and can be clicked for it
	markUpgrading: function(building, upgrade) {
		WorldGraphics.village().setUpgrade(building, upgrade || null);
	},
	
	// The keeper raises a building out of the ground; the building it replaces sinks away
	raiseBuilding: function(building, callback) {
		var village = WorldGraphics.village();
		if(building.options.type.isBase) {
			village.hidePile(true);
		}
		var replaces = building.getReplaces(State);
		if(replaces) {
			village.setSunk(replaces, true);
		}
		village.raise(building, BUILD_TIME);
		clearTimeout(raising.get(building));
		raising.set(building, setTimeout(function() {
			raising.delete(building);
			if(building.options.type.isBase) {
				village.hidePile(false);
			}
			village.raised(building);
			if(building.options.type.tileMod) {
				changeTiles(
					[building.options.type.tileMod],
					building.options.type.tileMod + building.options.type.tileLevel,
					building.options.type.tileMod + (building.options.type.tileLevel - 1)
				);
			}
			callback(building);
		}, BUILD_TIME));
	},

	// Night fell before the building stood: it drops back into the ground
	sinkBuilding: function(building) {
		clearTimeout(raising.get(building));
		raising.delete(building);
		WorldGraphics.village().sink(building);
		var replaces = building.getReplaces(State);
		if(replaces) {
			WorldGraphics.village().setSunk(replaces, false);
		}
	},

	openChest: function(chest) {
		WorldGraphics.actors().openChest(chest);
	},
	
	// The board's element, which holds the world and the tiles
	board: function() {
		return BoardGraphics.el();
	},

	// The layer of the interface, over the game (src/app/graphics/hud.js), and the
	// panel in it that holds what can be pressed
	layer: function() {
		return Hud.layer();
	},

	actions: function() {
		return Hud.actions();
	},

	// The keeper's status: hearts, shield, sword, experience, the ward and tonight's
	// blessing (src/ui/status.ts)
	status: function() {
		return status;
	},

	// Words that come up over the world and the board (src/ui/notices.ts)
	notices: function() {
		return notices;
	},

	updateExperience: function(xp, toLevel) {
		status.setExperience(xp, toLevel, Graphics.getText('TIP_LEVEL', State.level));
	},

	updateHealth: function(health, maxHealth) {
		status.setHealth(health, maxHealth);
	},

	updateShield: function(shield, maxShield) {
		status.setShield(shield, maxShield);
	},

	updateSword: function(sword, maxSword) {
		status.setSword(sword, maxSword);
	},

	fadeOut: function(callback) {
		BoardGraphics.el().classList.add('hidden');
		if(callback) {
			setTimeout(callback, 1000);
		}
	},
	
	// The spinners turn for a moment as the game is saved; today's challenge never is
	notifySave: function() {
		if(State.daily) {
			return;
		}
		var spinners = document.querySelectorAll('.saveSpinner');
		spinners.forEach(function(spinner) {
			spinner.classList.add('active');
		});
		setTimeout(function() {
			spinners.forEach(function(spinner) {
				spinner.classList.remove('active');
			});
		}, 1500);
	},
	
	// A beam of light comes down on the keeper and spreads across the sky
	levelUp: function(dude) {
		Graphics.effects().levelBeam(dude.p());
	},
	
	// Monsters' health bars are drawn with them (src/render/actors.ts); a boss's is its own
	updateHealthBar: function(entity) {
		if(entity.isBoss) {
			Graphics.setBossHealth(entity.hp(), entity.getMaxHealth());
		}
	},
	
	// The day's number comes up as it breaks. Today's challenge counts its own days,
	// and its last dawn brings the result instead.
	handleDayBreak: function(dayNumber) {
		Graphics.endDragonFight();
		if(State.daily) {
			if(!challengeOver(DAILY, State.daily.startDay, dayNumber)) {
				notices.dayBreak(Graphics.getText('DAILY_DAY', challengeDay(State.daily.startDay, dayNumber), DAILY.nights));
			}
			return;
		}
		notices.dayBreak(Graphics.getText('DAY_N', dayNumber));
	},
	
	// A monster falls: its health bar goes, and a breath of shadow leaves it
	monsterKilled: function(monster) {
		WorldGraphics.actors().killMonster(monster);
		Graphics.effects().smoke(monster.p());
	},
	
	// The game is ready to play: the title screen shows the saved games
	enablePlayButton: function() {
		document.title = Graphics.getText('TITLE');
		title().show(Graphics.getText('SUBTITLE'), [0, 1, 2].map(function(slot) {
			return savedGame(State.getSlotInfo(slot));
		}));
		// The achievements earned on this device, once there are any
		var earned = earnedCount(ACHIEVEMENTS, readEarned(deviceStorage()));
		if(earned > 0) {
			title().note(Graphics.getText('ACHIEVEMENTS_COUNT', earned, Object.keys(ACHIEVEMENTS).length));
		}
		// Today's challenge, by the player's own calendar
		var today = dayKey(new Date());
		title().daily(DailyGraphics.entry(today), function() {
			EventManager.trigger('dailyChosen', [today]);
		});
	},
	
	// The board goes back to normal once the dragon is beaten, or day breaks
	endDragonFight: function() {
		if(isDragon) {
			changeTiles(['clay', 'cloth', 'grain'], '', 'dragonFight');
			isDragon = false;
			Graphics.setBossHealth(0, 0);
		}
	},

	setBossHealth: function(hp, max) {
		status.setBossHealth(hp, max);
	},
	
	// The dragon flies down onto the field, the board tilting under it, and roars
	landDragon: function(dragon, cb) {
		isDragon = true;
		dragon.setPosture('idle');
		dragon.p(dragon.view.x);
		dragon.animation(1, true, function(frame) {
			if(frame == 2) {
				EventManager.trigger('flap');
			}
		});
		dragon.setNeckMount({ x: 50, y: 47 });
		dragon.comeDown(DRAGON_FLIES_FROM, 1000);
		var tiltClass = dragon.options.flip ? 'flipTilted' : 'tilted';
		setTimeout(function() {
			EventManager.trigger('landDragon');
			dragon.animation(0);
			dragon.animationOnce(2, function(frame) {
				dragon.setNeckMount((function() {
					switch(frame) {
						case 0:
							return { x: 50, y: 47 };
						case 1:
							return { x: 30, y: 75 };
						case 2:
							return { x: 20, y: 105 };
						case 3:
							return null;
					}
				})());
			});
			dragon.setPosture('idle', 500);
			BoardGraphics.el().classList.add(tiltClass);
			changeTiles(['clay', 'cloth', 'grain'], 'dragonFight', '');
		}, 1000);
		setTimeout(function() {
			Graphics.setBossHealth(dragon.hp(), dragon.getMaxHealth());
			BoardGraphics.el().classList.remove(tiltClass);
			dragon.setPosture('windup', 500);
		}, 1500);
		setTimeout(function() { EventManager.trigger('roar'); dragon.setPosture('roar', 500); }, 2000);
		setTimeout(function() { Graphics.effects().shake(ROAR_SHAKE, 1000); }, 2500);
		setTimeout(function() { dragon.setPosture('idle', 500); }, 3500);
		if(cb) {
			setTimeout(cb, 4000);
		}
	},
	
	// A code was brought into a slot: it shows the game it held
	replaceSlot: function(slotIndex, slotInfo) {
		title().replace(slotIndex, savedGame(slotInfo));
	},

	// The code held no save: the slot keeps it, to be fixed
	rejectImport: function(slotIndex) {
		title().rejectImport(slotIndex);
	}
};

export default Graphics;
