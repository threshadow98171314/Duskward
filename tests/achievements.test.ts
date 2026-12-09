import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import en from '../src/app/locale/en.js';
import zhTW from '../src/app/locale/zh-TW.js';
import TextStore from '../src/app/textStore.js';
import EventManager from '../src/app/eventmanager.js';
import GameState from '../src/app/gamestate.js';
import Graphics from '../src/app/graphics/graphics.js';
import Achievements from '../src/app/achievements.js';
import { ACHIEVEMENTS, EVERY_MONSTER } from '../src/content/achievements.ts';
import { CHAPTERS } from '../src/content/story.ts';
import { CONTENT } from '../src/content/index.ts';
import { validateContent } from '../src/content/validate.ts';
import { type AchievementDef, type AchievementState, earnedCount, earnedNow } from '../src/core/achievements.ts';
import { MAX_LEVEL } from '../src/core/progress.ts';
import { type AchievementStorage, keepEarned, readEarned } from '../src/platform/achievements.ts';
import { AchievementToasts, achievementList } from '../src/ui/achievements.ts';

const state = (extra: Partial<AchievementState> = {}): AchievementState =>
	({ day: 1, level: 1, counts: {}, flags: {}, told: {}, built: [], vows: 0, ...extra });

describe('earning achievements', () => {
	const defs: Record<string, AchievementDef> = {
		night: { if: [{ count: 'NIGHTS', atLeast: 1 }] },
		bounty: { on: 'bounty', if: [{ argAtLeast: 6 }] },
		castle: { if: [{ built: 'castle' }] },
		met: { if: [{ toldAll: ['monster_rat', 'dragon'] }] },
		calm: { on: 'nightUnscathed', if: [] },
	};

	it('finds those shown by the state after any event, or with none', () => {
		expect(earnedNow(defs, {}, state())).toEqual([]);
		expect(earnedNow(defs, {}, state({ counts: { NIGHTS: 1 } }))).toEqual(['night']);
		expect(earnedNow(defs, {}, state({ counts: { NIGHTS: 1 } }), 'dayBreak', 2)).toEqual(['night']);
		expect(earnedNow(defs, {}, state({ built: ['shack', 'castle'] }))).toEqual(['castle']);
		expect(earnedNow(defs, {}, state({ told: { monster_rat: true } }))).toEqual([]);
		expect(earnedNow(defs, {}, state({ told: { monster_rat: true, dragon: true } }))).toEqual(['met']);
	});

	it('finds those of an event only as it happens, reading its argument', () => {
		expect(earnedNow(defs, {}, state(), 'bounty', 5)).toEqual([]);
		expect(earnedNow(defs, {}, state(), 'bounty', 6)).toEqual(['bounty']);
		expect(earnedNow(defs, {}, state(), 'nightUnscathed')).toEqual(['calm']);
		expect(earnedNow(defs, {}, state())).toEqual([]);
	});

	it('earns each one once', () => {
		expect(earnedNow(defs, { night: 1 }, state({ counts: { NIGHTS: 3 } }))).toEqual([]);
	});

	it('counts only the achievements there are', () => {
		expect(earnedCount(defs, { night: 1, castle: 2, gone: 3 })).toBe(2);
	});
});

describe('the achievements as written', () => {
	it('fit the rest of the content', () => {
		expect(validateContent(CONTENT)).toEqual([]);
	});

	it('are each named, and say what they ask, in both languages', () => {
		for (const text of [zhTW, en] as { ACHIEVEMENTS: Record<string, { name: string; text: string }> }[]) {
			expect(Object.keys(text.ACHIEVEMENTS).sort()).toEqual(Object.keys(ACHIEVEMENTS).sort());
			for (const [id, { name, text: asks }] of Object.entries(text.ACHIEVEMENTS)) {
				expect(name, id).not.toBe('');
				expect(asks, id).not.toBe('');
			}
		}
		expect(zhTW.ACHIEVEMENTS.topLevel.text).toContain(String(MAX_LEVEL));
		expect(en.ACHIEVEMENTS.topLevel.text).toContain(String(MAX_LEVEL));
	});

	it('are only earned on events the game listens for', () => {
		const events = new Set(Achievements.events());
		for (const [id, achievement] of Object.entries(ACHIEVEMENTS)) {
			if (achievement.on !== undefined) {
				expect(events, id + ' is earned on ' + achievement.on).toContain(achievement.on);
			}
		}
	});

	it('can all be earned: Sera tells of every monster in the bestiary', () => {
		for (const id of EVERY_MONSTER) {
			expect(CHAPTERS[id], id).toBeDefined();
		}
	});

	it('are checked as the content loads', () => {
		const broken = (achievement: AchievementDef) => validateContent({ ...CONTENT, achievements: { broken: achievement } });
		expect(broken({ if: [{ argAtLeast: 3 }] })).toEqual(["achievement broken: reads an event's argument but names no event"]);
		expect(broken({ if: [{ built: 'palace' }] })).toEqual(['achievement broken: unknown building palace']);
		expect(broken({ if: [{ toldAll: [] }] })).toEqual(['achievement broken: asks for no chapters']);
		expect(broken({ if: [] })).toEqual(['achievement broken: needs an event or a condition, or it is earned at once']);
	});
});

describe('the achievements kept on the device', () => {
	const memory = (): AchievementStorage & { items: Record<string, string> } => {
		const items: Record<string, string> = {};
		return {
			items,
			getItem: (key) => items[key] ?? null,
			setItem: (key, value) => {
				items[key] = value;
			},
		};
	};

	it('start out empty, and survive damage as nothing', () => {
		const storage = memory();
		expect(readEarned(storage)).toEqual({});
		storage.items.achievements = '{not json';
		expect(readEarned(storage)).toEqual({});
		storage.items.achievements = JSON.stringify({ version: 1, earned: { firstNight: 5, odd: 'soon' } });
		expect(readEarned(storage)).toEqual({ firstNight: 5 });
		expect(readEarned(null)).toEqual({});
	});

	it('keep the time each was first earned, and what another tab earned', () => {
		const storage = memory();
		keepEarned(storage, ['firstNight'], 100);
		storage.items.achievements = JSON.stringify({ version: 1, earned: { firstNight: 100, castle: 150 } });
		expect(keepEarned(storage, ['firstNight', 'dragon'], 200)).toEqual({ firstNight: 100, castle: 150, dragon: 200 });
		expect(readEarned(storage)).toEqual({ firstNight: 100, castle: 150, dragon: 200 });
	});

	it('are still earned when they cannot be kept', () => {
		const full: AchievementStorage = {
			getItem: () => null,
			setItem: () => {
				throw new Error('full');
			},
		};
		expect(keepEarned(full, ['dragon'], 1)).toEqual({ dragon: 1 });
	});
});

describe('the achievements as shown', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('list every achievement with its medal, and the day it was earned', () => {
		const list = achievementList([
			{ name: '第一夜', text: '撐過第一個夜晚。', earned: '2026/12/9 達成' },
			{ name: '？？？', text: '還是個祕密。', earned: null },
		], '成就 1／2');
		expect(list.querySelector('.recordsSummary')?.textContent).toBe('成就 1／2');
		const [earned, locked] = Array.from(list.querySelectorAll('.recordsAchievement'));
		expect(earned.querySelector('.medal')?.classList.contains('locked')).toBe(false);
		expect(earned.querySelector('.recordsDay')?.textContent).toBe('2026/12/9 達成');
		expect(locked.classList.contains('unknown')).toBe(true);
		expect(locked.querySelector('.medal')?.classList.contains('locked')).toBe(true);
		expect(locked.querySelector('.recordsDay')).toBeNull();
	});

	it('come up over the world one at a time', () => {
		const world = document.createElement('div');
		const toasts = new AchievementToasts(() => world);
		toasts.show('成就達成', '第一夜');
		toasts.show('成就達成', '城堡');
		expect(world.querySelectorAll('.achievementToast')).toHaveLength(1);
		expect(world.querySelector('.achievementName')?.textContent).toBe('第一夜');
		vi.advanceTimersByTime(4000);
		expect(world.querySelector('.achievementName')?.textContent).toBe('城堡');
		vi.advanceTimersByTime(4000);
		expect(world.querySelector('.achievementToast')).toBeNull();
	});
});

describe('achievements in the game', () => {
	const texts = new TextStore('zh-TW');
	let world: HTMLElement;

	beforeEach(() => {
		vi.useFakeTimers();
		localStorage.clear();
		world = document.createElement('div');
		vi.spyOn(Graphics, 'getText').mockImplementation((...args: unknown[]) => texts.get(...args));
		vi.spyOn(Graphics, 'world').mockReturnValue(world);
		Object.assign(GameState, { dayNumber: 1, level: 1, counts: {}, storyFlags: {}, storySeen: {}, buildings: [] });
		EventManager.init();
		Achievements.init();
	});

	afterEach(() => {
		vi.runOnlyPendingTimers();
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	const earned = () => Object.keys(readEarned(localStorage));

	it('are earned once an event has played out, and kept for the device', () => {
		EventManager.trigger('dayBreak', [2]);
		GameState.count('NIGHTS', 1);
		vi.advanceTimersByTime(0);
		expect(earned()).toEqual(['firstNight']);
		expect(world.querySelector('.achievementHeading')?.textContent).toBe('成就達成');
		expect(world.querySelector('.achievementName')?.textContent).toBe('第一夜');
	});

	it('are found in an older save as it loads, and come up together', () => {
		Object.assign(GameState, {
			counts: { NIGHTS: 30, ECLIPSES: 1 },
			storyFlags: { ending: 'valley' },
			buildings: [{ built: true, options: { type: { className: 'castle' } } }],
		});
		EventManager.trigger('gameLoaded');
		vi.advanceTimersByTime(0);
		expect(earned().sort()).toEqual(['castle', 'eclipse', 'endingValley', 'firstNight']);
		expect(world.querySelector('.achievementHeading')?.textContent).toBe('達成 4 個成就');
		expect(world.querySelector('.achievementName')?.textContent).toBe('第一夜、城堡、奪回太陽…');
	});

	it('count a night unscathed once the keeper loses no health and fells a few monsters', () => {
		const night = (hurt: number, kills: number) => {
			EventManager.trigger('phaseChange', [true]);
			for (let i = 0; i < kills; i++) {
				EventManager.trigger('monsterKilled', [{}]);
			}
			if (hurt > 0) {
				EventManager.trigger('keeperHurt', [hurt]);
			}
			EventManager.trigger('dayBreak', [2]);
			vi.advanceTimersByTime(0);
			return earned().includes('unscathed');
		};
		expect(night(3, 8)).toBe(false);
		expect(night(0, 4)).toBe(false);
		expect(night(0, 5)).toBe(true);
	});
});
