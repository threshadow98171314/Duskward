import Base64 from '../vendor/base64.js';
import Building from './entity/building.js';
import Block from './entity/block.js';
import E from './eventmanager.js';
import Content from './gamecontent.js';
import { parseSave, serializeSave } from '../platform/save.ts';
import * as Combat from '../core/combat.ts';
import * as Progress from '../core/progress.ts';
import { randomSeed } from '../core/random.ts';
import { CONSEQUENCES } from '../content/story.ts';
import { consequences } from '../core/story.ts';
import { VOWS } from '../content/vows.ts';
import { knownVows, vowRules } from '../core/vows.ts';
import { DAILY } from '../content/daily.ts';
import { daySeed, dayVow, standingVillage } from '../core/daily.ts';

var loadedSlot = 0;
var GameState = {
	create: function() {
		this.fresh();
		E.trigger('newGame');
	},

	// Everything as a game begins
	fresh: function() {
		this.buildings = [];
		this.stores = [];
		this.level = 1;
		this.xp = 0;
		this.dayNumber = 1;
		this.items = {};
		this.gem = 0;
		this.mana = 0;
		this.counts = {};
		this.prestige = 0;
		this.prioritizedBuilding = null;
		this.storySeen = {};
		this.storyFlags = {};
		this.storyLog = [];
		this.plannedSeen = [];
		this.sunWholeOn = 1;
		this.seed = randomSeed();
		this.loadout = null;
		this.lastFallDay = 0;
		this.vows = [];
		this.daily = null;
		this.ward = 0;
		this.gauge = 0;
		this.health = this.maxHealth();
	},

	// Today's challenge (src/core/daily.ts): the village already standing, the
	// keeper already grown, and the board, the nights and the vow those of the day.
	// It is played in no slot, and never saved.
	createDaily: function(day) {
		this.fresh();
		this.dayNumber = DAILY.day;
		this.level = DAILY.level;
		this.seed = daySeed(day, 'nights');
		this.vows = [dayVow(Object.keys(VOWS), day)];
		this.buildings = standingVillage(DAILY.village, function(className) {
			return Content.getBuildingType(className).replaces;
		}).map(function(standing) {
			var building = new Building({ type: Content.getBuildingType(standing.className) });
			for(var resource in building.requiredResources) {
				building.requiredResources[resource] = 0;
			}
			building.built = true;
			building.obsolete = standing.obsolete;
			return building;
		});
		this.health = this.maxHealth();
		this.daily = { day: day, startDay: DAILY.day };
	},
	
	getExportCode: function(slot) {
		try {
			var savedState = localStorage["slot" + slot];
			return savedState ? Base64.encode(savedState) : null;
		} catch(e) {
			return null;
		}
	},
	
	getSlotInfo: function(slot) {
		try {
			var savedState = parseSave(localStorage["slot" + slot]);
			if(savedState) {
				return {
					maxHealth: GameState.maxHealth(savedState.level),
					day: savedState.dayNumber,
					prestiged: savedState.prestige > 0
				};
			}
		} catch(e) {
			// localStorage is unavailable, e.g. in some private browsing modes
		}
		return 'empty';
	},

	load: function(slot) {
		slot = slot || loadedSlot;
		try {
			var savedState = parseSave(localStorage["slot" + slot]);
			if(savedState) {
				this.buildings = [];
				for(var i in savedState.buildings) {
					this.buildings.push(Building.makeBuilding(savedState.buildings[i]));
				}
				this.stores = [];
				for (var i in savedState.stores) {
					this.stores.push(Block.makeBlock(savedState.stores[i]));
				}
				this.items = savedState.items || {};
				this.level = savedState.level;
				this.xp = savedState.xp;
				this.dayNumber = savedState.dayNumber || 1;
				this.gem = savedState.gem || 0;
				this.mana = savedState.mana || 0;
				this.counts = savedState.counts || {};
				this.prestige = savedState.prestige || 0;
				this.health = savedState.health || this.maxHealth();
				this.prioritizedBuilding = savedState.prioritizedBuilding;
				this.storySeen = savedState.storySeen || {};
				this.storyFlags = savedState.storyFlags || {};
				this.storyLog = savedState.storyLog || [];
				this.plannedSeen = savedState.plannedSeen || [];
				this.sunWholeOn = savedState.sunWholeOn || 1;
				this.seed = savedState.seed || randomSeed();
				this.loadout = savedState.loadout || null;
				this.lastFallDay = savedState.lastFallDay || 0;
				this.vows = Array.isArray(savedState.vows) ? savedState.vows : [];
				this.daily = null;
				this.ward = 0;
				this.gauge = savedState.gauge || 0;
			} else {
				this.create(slot);
			}
		} catch(e) {
			this.create(slot);
		}
		loadedSlot = slot;
		return this;
	},
	
	save: function() {
		// Today's challenge is never saved
		if(this.daily) {
			return this;
		}
		if(typeof Storage != 'undefined' && localStorage) {
			var state = {
				buildings: [],
				stores: [],
				level: this.level,
				xp: this.xp,
				dayNumber: this.dayNumber,
				items: this.items,
				gem: this.gem,
				mana: this.mana,
				counts: this.counts,
				prestige: this.prestige,
				health: this.health,
				prioritizedBuilding: this.prioritizedBuilding,
				storySeen: this.storySeen,
				storyFlags: this.storyFlags,
				storyLog: this.storyLog,
				plannedSeen: this.plannedSeen,
				sunWholeOn: this.sunWholeOn,
				seed: this.seed,
				loadout: this.loadout,
				vows: this.vows || [],
				gauge: this.gauge
			};
			for(var b in this.buildings) {
				var building = this.buildings[b];
				state.buildings.push(Building.makeBuilding(building));
			}
			for(var s in this.stores) {
				var store = this.stores[s];
				state.stores.push(Block.makeBlock(store));
			}
			localStorage["slot" + loadedSlot] = serializeSave(state);
		}
		return this;
	},

	// Returns whether the code held a save this version of the game can read
	import: function(slotNum, importCode) {
		try {
			var savedState = parseSave(Base64.decode(importCode));
			if(savedState) {
				localStorage["slot" + slotNum] = serializeSave(savedState);
				return true;
			}
		} catch(e) {
			// localStorage is unavailable
		}
		return false;
	},
	
	deleteSlot: function(slotNum) {
		if(typeof Storage != 'undefined' && localStorage) {
			localStorage.removeItem('slot' + slotNum);
		}
	},
	
	// New Game+: the village starts over, under the vows taken on for it. The most
	// vows ever taken at once is counted.
	doPrestige: function(vows) {
		this.buildings.length = 0;
		this.stores.length = 0;
		this.prestige = this.prestige ? this.prestige + 1 : 1;
		this.vows = knownVows(VOWS, vows || []);
		if(this.vows.length > 0) {
			this.setIfHigher('VOWS', this.vows.length);
		}
		this.save();
	},

	// What the vows of this game change (src/core/vows.ts)
	vowRules: function() {
		return vowRules(VOWS, this.vows || []);
	},
	
	savePersistents: function() {
		if(!this.daily && typeof Storage != 'undefined' && localStorage) {
			var savedState = parseSave(localStorage["slot" + loadedSlot]);
			if(savedState) {
				savedState.counts = this.counts;
				savedState.health = this.health;
				savedState.storySeen = this.storySeen;
				savedState.storyFlags = this.storyFlags;
				savedState.storyLog = this.storyLog;
				savedState.lastFallDay = this.lastFallDay;
				localStorage["slot" + loadedSlot] = serializeSave(savedState);
			}
		}
	},
	
	removeBlock: function(block) {
		this.stores.splice(this.stores.indexOf(block), 1);
	},
	
	hasBase: (function() {
		var _hasBase = false;
		return function() {
			return _hasBase || (function() {
				for(var b in GameState.buildings) {
					var building = GameState.buildings[b];
					if(building.options.type.isBase && building.built) {
						return _hasBase = true;
					}
				}
				return false;
			})();
		};
	})(),
	
	hasBuilding: function(type, ignoreObsolete) {
		for(var i in this.buildings) {
			var building = this.buildings[i];
			if(building.options.type.className == type.className && building.built && 
					(!ignoreObsolete || !building.obsolete)) {
				return true;
			}
		}
		return false;
	},
	
	getBuilding: function(type) {
		for(var i in this.buildings) {
			var building = this.buildings[i];
			if(building.options.type.className == type.className) {
				return building;
			}
		}
		return null;
	},
	
	maxHealth: function(lvl) {
		return Progress.maxHealth(lvl || this.level);
	},

	// The highest tile level among built buildings that work a kind of tile, or 1:
	// wood for the sawmill, stone for the blacksmith
	highestTileLevel: function(tileMod) {
		var highest = 1;
		for(var i in this.buildings) {
			var building = this.buildings[i];
			if(building.options.type.tileMod == tileMod &&
					building.options.type.tileLevel > highest &&
					building.built) {
				highest = building.options.type.tileLevel;
			}
		}
		return highest;
	},

	maxShield: function() {
		return Combat.maxShield(this.highestTileLevel('wood'));
	},

	maxSword: function() {
		return Combat.maxSword(this.highestTileLevel('stone'));
	},

	swordDamage: function() {
		return Combat.swordDamage(this.highestTileLevel('stone'));
	},
	
	maxMana: function() {
		return 3;
	},

	// Highest built level of an upgradable building, e.g. 'lighthouse' -> lighthouse3 -> 3
	buildingLevel: function(className) {
		var level = 0;
		for(var i in this.buildings) {
			var building = this.buildings[i];
			var name = building.options.type.className;
			if(building.built && name.indexOf(className) == 0) {
				var n = +(name.substring(className.length) || 1);
				level = n > level ? n : level;
			}
		}
		return level;
	},

	maxWard: function() {
		// Part of the ward may have been given to the cult
		var lost = consequences(CONSEQUENCES, this.storyFlags || {}).reduce(function(sum, effect) {
			return effect.type == 'wardMax' ? sum + effect.add : sum;
		}, 0);
		// A vow can thin it
		return Math.ceil(Math.max(0, 5 + 5 * this.buildingLevel('lighthouse') + lost) * this.vowRules().wardShare);
	},

	skillLevel: function() {
		return this.buildingLevel('altar');
	},

	maxGauge: function() {
		return 100;
	},
	
	magicEnabled: function() {
		return this.gem >= 4;
	},
	
	count: function(key, num) {
		var value = this.counts[key] || 0;
		value += num;
		this.counts[key] = value;
	},
	
	setIfHigher: function(key, num) {
		if(typeof this.counts == 'undefined') return;
		
		var value = this.counts[key] || 0;
		value = num > value ? num : value;
		this.counts[key] = value;
	}
};

export default GameState;
