// Checks that the content fits together: names are unique, everything refers to
// things that exist, and numbers are in range. The game checks its content when
// it loads, so a mistake in a data file stops it right away with a clear message.

import type { BuildingDef, Effect, ItemDef, LootRarity, ResourceDef, SkillDef, SpellDef, StateEffectDef, Use } from './types.ts';
import type { AchievementDef } from '../core/achievements.ts';
import type { BlessingDef, Boon } from '../core/blessings.ts';
import type { BossDef, MonsterDef } from '../core/field.ts';
import type { Call, OmenDef } from '../core/night.ts';
import type { Sprite, SpriteSheet } from './sprites.ts';
import type { Rule, VowDef } from '../core/vows.ts';
import type { DailyDef } from '../core/daily.ts';

export interface Content {
	resources: Record<string, ResourceDef>;
	buildings: Record<string, BuildingDef>;
	items: Record<string, ItemDef>;
	lootRarity: LootRarity;
	lootPools: Record<string, string[]>;
	spells: Record<string, SpellDef>;
	skills: Record<string, SkillDef>;
	stateEffects: Record<string, StateEffectDef>;
	// Every monster that can be called up: those on the field, and the dragon
	monsters: readonly string[];
	monsterDefs: Record<string, MonsterDef>;
	calls: Call[];
	// What spells can do to the board
	boardSpells: readonly string[];
	bosses: Record<string, BossDef>;
	blessings: Record<string, BlessingDef>;
	omens: Record<string, OmenDef>;
	quietOmen: string;
	// Where the sprites are drawn from
	sheets: Record<string, SpriteSheet>;
	sprites: Record<string, Sprite>;
	achievements: Record<string, AchievementDef>;
	vows: Record<string, VowDef>;
	daily: DailyDef;
}

// Returns every problem found; an empty list means the content is sound
export function validateContent(content: Content): string[] {
	const problems: string[] = [];
	const problem = (where: string, what: string) => problems.push(where + ': ' + what);

	const resources = Object.entries(content.resources);
	const resourceNames = new Set(resources.map(([, r]) => r.className));
	const buildings = Object.entries(content.buildings);
	const buildingNames = new Set(buildings.map(([, b]) => b.className));
	const monsters = new Set(content.monsters);

	unique(resources.map(([, r]) => r.className), 'resource', problem);
	unique(resources.map(([, r]) => r.char), 'resource code', problem);
	unique(buildings.map(([, b]) => b.className), 'building', problem);

	for (const [key, resource] of resources) {
		const where = 'resource ' + key;
		if (resource.char.length !== 1) {
			problem(where, `code "${resource.char}" should be one letter`);
		}
		const conditions = Object.keys(resource.nightEffect);
		conditions.forEach((condition, i) => {
			if (condition === 'default' ? i !== conditions.length - 1 : !buildingNames.has(condition)) {
				problem(where, condition === 'default' ? "'default' night effect should come last" : 'night effect for unknown building ' + condition);
			}
			const effect = resource.nightEffect[condition];
			const [kind, monster] = effect.split(':');
			if (kind === 'spawn' ? !monsters.has(monster) : !['shield', 'sword', 'dawn'].includes(effect)) {
				problem(where, 'unknown night effect ' + effect);
			}
		});
		if (resource.attracts !== undefined && !monsters.has(resource.attracts)) {
			problem(where, 'draws unknown monster ' + resource.attracts);
		}
		if (resource.unlockedBy !== undefined && !buildingNames.has(resource.unlockedBy)) {
			problem(where, 'comes with unknown building ' + resource.unlockedBy);
		}
		for (const [boss, strike] of Object.entries(resource.provokes ?? {})) {
			if (content.bosses[boss]?.strikes[strike] === undefined) {
				problem(where, `provokes unknown attack ${strike} of ${boss}`);
			}
		}
		for (const [boss, amount] of Object.entries(resource.wounds ?? {})) {
			if (content.bosses[boss] === undefined || !(amount > 0)) {
				problem(where, 'wounds unknown boss ' + boss);
			}
		}
		for (const [building, multiplier] of Object.entries(resource.multipliers)) {
			if (!buildingNames.has(building)) {
				problem(where, 'multiplier for unknown building ' + building);
			}
			if (!(multiplier > 0)) {
				problem(where, `multiplier ${multiplier} for ${building} should be above zero`);
			}
		}
	}

	for (const [name, sprite] of Object.entries(content.sprites)) {
		const sheet = content.sheets[sprite.sheet];
		if (sheet === undefined) {
			problem('sprite ' + name, 'is on unknown sheet ' + sprite.sheet);
		} else if (!(sprite.width > 0 && sprite.height > 0 && sprite.frames >= 1 && sprite.rows >= 1 && sprite.x >= 0 && sprite.y >= 0 &&
			sprite.x + sprite.width * sprite.frames <= sheet.width && sprite.y + sprite.height * sprite.rows <= sheet.height)) {
			problem('sprite ' + name, 'does not fit on its sheet');
		}
	}

	for (const [key, building] of buildings) {
		const where = 'building ' + key;
		if (content.sprites[building.spriteName] === undefined) {
			problem(where, 'unknown sprite ' + building.spriteName);
		}
		for (const [resource, blocks] of Object.entries(building.cost)) {
			if (!resourceNames.has(resource)) {
				problem(where, 'costs unknown resource ' + resource);
			}
			if (!Number.isInteger(blocks) || blocks < 1) {
				problem(where, `costs ${blocks} ${resource}; costs are whole blocks`);
			}
		}
		for (const field of ['replaces', 'requires', 'prestigeDependency'] as const) {
			const other = building[field];
			if (other !== undefined && !buildingNames.has(other)) {
				problem(where, `${field} unknown building ${other}`);
			}
		}
		if (building.replaces === building.className) {
			problem(where, 'replaces itself');
		}
		if (building.tileMod !== undefined && !resourceNames.has(building.tileMod)) {
			problem(where, 'changes unknown tiles ' + building.tileMod);
		}
		if (building.tileLevel !== undefined && building.tileMod === undefined) {
			problem(where, 'has a tile level but no tiles to change');
		}
		if (!Number.isInteger(building.requiredLevel) || building.requiredLevel < 1) {
			problem(where, 'required level should be a whole number from 1');
		}
		if (building.onBuilt?.type === 'stockpile' && (building.onBuilt.rows < 1 || building.onBuilt.columns < 1)) {
			problem(where, 'stockpile should have room');
		}
	}
	// Upgrades must lead back to a building that stands on its own
	for (const [key, building] of buildings) {
		const seen = new Set<string>();
		let current: BuildingDef | undefined = building;
		while (current?.replaces !== undefined && !seen.has(current.className)) {
			seen.add(current.className);
			const replaced: string = current.replaces;
			current = buildings.find(([, b]) => b.className === replaced)?.[1];
		}
		if (current !== undefined && current.replaces !== undefined) {
			problem('building ' + key, 'upgrades in a circle');
		}
	}

	for (const [name, monster] of Object.entries(content.monsterDefs)) {
		const where = 'monster ' + name;
		for (const stat of ['health', 'damage', 'xp', 'speed', 'width', 'height'] as const) {
			if (!(monster[stat] > 0)) {
				problem(where, stat + ' should be above zero');
			}
		}
		const sprite = content.sprites[monster.sprite];
		if (sprite === undefined) {
			problem(where, 'unknown sprite ' + monster.sprite);
		} else if (sprite.width !== monster.width || sprite.height !== monster.height) {
			problem(where, `is ${monster.width}×${monster.height} but its sprite is ${sprite.width}×${sprite.height}`);
		}
		const attacks = monster.parts.filter((part) => part.type === 'melee' || part.type === 'ranged');
		if (attacks.length !== 1) {
			problem(where, 'should have one way to attack, melee or ranged');
		}
		for (const part of monster.parts) {
			if (part.type === 'melee' && (part.hits.length === 0 || part.hits.some((frame) => frame < 0 || frame > 3))) {
				problem(where, 'melee hits should land on frames 0 to 3');
			}
			if (part.type === 'cast' && !content.boardSpells.includes(part.spell)) {
				problem(where, 'casts unknown spell ' + part.spell);
			}
			if ((part.type === 'cast' || part.type === 'teleport') && !(part.first >= 0 && part.every > 0)) {
				problem(where, part.type + ' should come round after a while');
			}
		}
		if (monster.loot !== undefined && content.items[monster.loot] === undefined) {
			problem(where, 'drops unknown item ' + monster.loot);
		}
	}
	for (const [name, boss] of Object.entries(content.bosses)) {
		const where = 'boss ' + name;
		for (const strike of [boss.close, boss.far]) {
			if (boss.strikes[strike] === undefined) {
				problem(where, 'falls back on unknown strike ' + strike);
			}
		}
		for (const [strikeName, strike] of Object.entries(boss.strikes)) {
			if (!(strike.lands >= 0 && strike.ends >= strike.lands)) {
				problem(where, strikeName + ' should land before it ends');
			}
			if (strike.summon !== undefined && !monsters.has(strike.summon.monster)) {
				problem(where, strikeName + ' summons unknown monster ' + strike.summon.monster);
			}
		}
		if (boss.loot !== undefined && content.items[boss.loot] === undefined) {
			problem(where, 'drops unknown item ' + boss.loot);
		}
	}
	const fills = ['health', 'shield', 'sword', 'ward', 'gauge'];
	const checkBoons = (where: string, boons: Boon[]) => {
		for (const boon of boons) {
			if (boon.type === 'fill' && !fills.includes(boon.what)) {
				problem(where, 'fills unknown ' + boon.what);
			} else if (boon.type === 'nightMoves' && !Number.isInteger(boon.moves)) {
				problem(where, 'changes the night by part of a move');
			} else if ((boon.type === 'monsterHealth' || boon.type === 'spawns' || boon.type === 'xp' || boon.type === 'loot') &&
					!(boon.scale > 0)) {
				problem(where, boon.type + ' should scale by more than zero');
			} else if (boon.type === 'spawns' && !Number.isInteger(boon.scale)) {
				problem(where, 'spawns should scale by whole monsters');
			} else if (boon.type === 'arrivals' && (!monsters.has(boon.monster) || !(boon.count >= 1))) {
				problem(where, 'brings unknown monster ' + boon.monster);
			} else if (boon.type === 'chainCall' && !(boon.waves >= 2)) {
				problem(where, 'calls on chains too short');
			}
		}
	};
	for (const [name, blessing] of Object.entries(content.blessings)) {
		if (blessing.gift.length === 0) {
			problem('blessing ' + name, 'gives nothing');
		}
		checkBoons('blessing ' + name, [...blessing.gift, ...blessing.price]);
	}
	for (const [name, omen] of Object.entries(content.omens)) {
		checkBoons('omen ' + name, omen.effects);
		if (!(omen.weight > 0)) {
			problem('omen ' + name, 'should come up sometimes');
		}
	}
	if (content.omens[content.quietOmen] === undefined) {
		problem('omens', 'no quiet omen ' + content.quietOmen);
	}
	for (const [name, vow] of Object.entries(content.vows)) {
		const where = 'vow ' + name;
		if (vow.rules.length === 0) {
			problem(where, 'asks nothing');
		}
		if (!(vow.xp > 1)) {
			problem(where, 'should give more experience');
		}
		checkBoons(where, vow.rules.filter(isBoon));
		for (const rule of vow.rules) {
			if (rule.type === 'dayMoves' && !Number.isInteger(rule.moves)) {
				problem(where, 'changes the day by part of a move');
			} else if (rule.type === 'hunger' && !(Number.isInteger(rule.add) && rule.add > 0)) {
				problem(where, 'hunger should grow by whole points');
			} else if (rule.type === 'offers' && !(Number.isInteger(rule.count) && rule.count >= 1)) {
				problem(where, 'Sera should offer at least one blessing');
			} else if (rule.type === 'wardShare' && !(rule.share > 0 && rule.share < 1)) {
				problem(where, 'the ward should keep part of its strength');
			}
		}
	}
	for (const call of content.calls) {
		const where = 'call for ' + call.monster;
		if (!monsters.has(call.monster)) {
			problem(where, 'unknown monster');
		}
		if (call.when === 'chain' ? !(call.waves >= 2) : !(call.fromDay >= 1 && call.flock >= 1 && call.growEvery >= 1 && call.most >= call.flock)) {
			problem(where, 'numbers out of range');
		}
	}

	const items = new Set(Object.keys(content.items));
	const rarities = Object.entries(content.lootRarity);
	rarities.forEach(([rarity, chance], i) => {
		if (!(chance > 0 && chance <= 1) || (i > 0 && chance <= rarities[i - 1][1])) {
			problem('loot rarity ' + rarity, 'chances should rise from above 0 up to 1');
		}
		const pool = content.lootPools[rarity];
		if (pool === undefined || pool.length === 0) {
			problem('loot rarity ' + rarity, 'has no items');
		}
	});
	if (rarities.length > 0 && rarities[rarities.length - 1][1] !== 1) {
		problem('loot rarity', 'the last rarity should catch every roll (1)');
	}
	for (const [rarity, pool] of Object.entries(content.lootPools)) {
		if (content.lootRarity[rarity] === undefined) {
			problem('loot pool ' + rarity, 'has no chance of dropping');
		}
		for (const item of pool) {
			if (!items.has(item)) {
				problem('loot pool ' + rarity, 'unknown item ' + item);
			}
		}
	}

	const checkUse = (where: string, use: Use) => {
		for (const effect of Array.isArray(use) ? use : [...use.day, ...use.night]) {
			checkEffect(where, effect, content, problem);
		}
	};
	for (const [name, item] of Object.entries(content.items)) {
		checkUse('item ' + name, item.use);
	}
	for (const [name, spell] of Object.entries(content.spells)) {
		checkUse('spell ' + name, spell.use);
	}
	for (const [name, skill] of Object.entries(content.skills)) {
		checkUse('skill ' + name, skill.use);
		if (!Number.isInteger(skill.level) || skill.level < 1) {
			problem('skill ' + name, 'level should be a whole number from 1');
		}
	}
	unique(Object.values(content.skills).map((skill) => String(skill.level)), 'skill level', problem);
	for (const [name, effect] of Object.entries(content.stateEffects)) {
		if (!(effect.duration > 0)) {
			problem('state effect ' + name, 'should last a while');
		}
	}

	checkDaily(content, problem);

	const vowCount = Object.keys(content.vows).length;
	for (const [name, achievement] of Object.entries(content.achievements)) {
		const where = 'achievement ' + name;
		if (achievement.on === undefined && achievement.if.length === 0) {
			problem(where, 'needs an event or a condition, or it is earned at once');
		}
		for (const condition of achievement.if) {
			if (('arg' in condition || 'argAtLeast' in condition) && achievement.on === undefined) {
				problem(where, "reads an event's argument but names no event");
			} else if ('built' in condition && !buildingNames.has(condition.built)) {
				problem(where, 'unknown building ' + condition.built);
			} else if ('toldAll' in condition && condition.toldAll.length === 0) {
				problem(where, 'asks for no chapters');
			} else if ('vows' in condition && !(Number.isInteger(condition.vows) && condition.vows >= 1 && condition.vows <= vowCount)) {
				problem(where, 'asks for ' + condition.vows + ' vows, of ' + vowCount);
			}
		}
	}

	return problems;
}

function checkEffect(where: string, effect: Effect, content: Content, problem: (where: string, what: string) => void) {
	switch (effect.type) {
		case 'heal':
		case 'gainMana':
			if (!(effect.share > 0 && effect.share <= 1)) {
				problem(where, `${effect.type} share ${effect.share} should be above 0, up to 1`);
			}
			break;
		case 'damageAll':
		case 'harvestEach':
			if (!(effect.amount > 0)) {
				problem(where, effect.type + ' amount should be above zero');
			}
			break;
		case 'extendDay':
			if (!(effect.moves > 0)) {
				problem(where, 'extendDay should add moves');
			}
			break;
		case 'stateEffect':
			if (content.stateEffects[effect.effect] === undefined) {
				problem(where, 'unknown state effect ' + effect.effect);
			}
			break;
		case 'cue':
			if (effect.name === '') {
				problem(where, 'cue without a name');
			}
			break;
	}
}

// Today's challenge starts in a village that could stand: every building in it is
// one the game has, could be built at the keeper's level, and has what it needs
// (and what it upgrades) standing beside it, around a home for the stockpile
function checkDaily(content: Content, problem: (where: string, what: string) => void) {
	const daily = content.daily;
	const whole = (value: number, least: number) => Number.isInteger(value) && value >= least;
	if (!whole(daily.nights, 1)) {
		problem('daily', 'should last at least a night');
	}
	if (Object.keys(content.vows).length === 0) {
		problem('daily', 'needs vows to be played under');
	}
	if (!whole(daily.day, 1) || !whole(daily.level, 1)) {
		problem('daily', 'should start on a whole day and level, from 1');
	}
	for (const [what, points] of Object.entries(daily.points)) {
		if (!(points >= 0)) {
			problem('daily', what + ' cannot be worth less than nothing');
		}
	}
	const defs = Object.values(content.buildings);
	const standing = new Set(daily.village);
	let homes = 0;
	for (const className of daily.village) {
		const def = defs.find((building) => building.className === className);
		if (def === undefined) {
			problem('daily', 'unknown building ' + className);
			continue;
		}
		if (def.requiredLevel > daily.level) {
			problem('daily', className + ' needs a keeper of level ' + def.requiredLevel);
		}
		for (const needed of [def.requires, def.replaces]) {
			if (needed !== undefined && !standing.has(needed)) {
				problem('daily', className + ' stands without ' + needed);
			}
		}
		if (def.isBase && !defs.some((other) => other.replaces === className && standing.has(other.className))) {
			homes++;
		}
	}
	if (homes !== 1) {
		problem('daily', 'needs one home for the stockpile, not ' + homes);
	}
}

// The rules of a vow that are also a night's boons
function isBoon(rule: Rule): rule is Boon {
	return rule.type !== 'dayMoves' && rule.type !== 'hunger' && rule.type !== 'offers' && rule.type !== 'wardShare';
}

function unique(names: string[], what: string, problem: (where: string, what: string) => void) {
	const seen = new Set<string>();
	for (const name of names) {
		if (seen.has(name)) {
			problem(what + ' ' + name, 'is defined twice');
		}
		seen.add(name);
	}
}
