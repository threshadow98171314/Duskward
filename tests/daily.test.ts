import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import en from '../src/app/locale/en.js';
import zhTW from '../src/app/locale/zh-TW.js';
import TextStore from '../src/app/textStore.js';
import EventManager from '../src/app/eventmanager.js';
import GameState from '../src/app/gamestate.js';
import Graphics from '../src/app/graphics/graphics.js';
import Daily from '../src/app/daily.js';
import DailyGraphics from '../src/app/graphics/daily.js';
import { ACHIEVEMENTS, DAILY_HIGH } from '../src/content/achievements.ts';
import { DAILY } from '../src/content/daily.ts';
import { CONTENT } from '../src/content/index.ts';
import { validateContent } from '../src/content/validate.ts';
import { VOWS } from '../src/content/vows.ts';
import { type AchievementState, earnedNow } from '../src/core/achievements.ts';
import {
	challengeDay, challengeOver, dailyScore, type DailyDef, dayKey, daySeed, dayVow, isDayKey, nightsLasted, standingVillage,
} from '../src/core/daily.ts';
import { type DailyResult, type DailyStorage, keepResult, readBests } from '../src/platform/daily.ts';
import { copyText, type DailyResultView, showDailyResult } from '../src/ui/daily.ts';
import { TitleScreen } from '../src/ui/title.ts';

const DAY = '2026-12-09';
const ALL = Object.keys(VOWS);

// What the game state holds once a game is under way
const held = GameState as unknown as {
	daily: { day: string; startDay: number } | null;
	dayNumber: number;
	level: number;
	health: number;
	seed: number;
	vows: string[];
	counts: Record<string, number>;
	buildings: { built: boolean; obsolete?: boolean; requiredResources: Record<string, number>;
		options: { type: { className: string } } }[];
	maxHealth(): number;
	save(): void;
	savePersistents(): void;
};

const result = (total: number, lasted = true): DailyResult => ({ felled: 0, gathered: total, health: 0, total, lasted });

describe("today's challenge", () => {
	it('is the same everywhere on the same day, and another the next', () => {
		expect(daySeed(DAY, 'board')).toBe(daySeed(DAY, 'board'));
		expect(daySeed(DAY, 'board')).not.toBe(daySeed(DAY, 'nights'));
		expect(daySeed(DAY, 'board')).not.toBe(daySeed('2026-12-10', 'board'));
		expect(Number.isInteger(daySeed(DAY, 'board')) && daySeed(DAY, 'board') >= 0 && daySeed(DAY, 'board') < 2 ** 32).toBe(true);
	});

	it('goes by the day on the player\'s own calendar', () => {
		expect(dayKey(new Date(2026, 11, 9, 23, 59))).toBe(DAY);
		expect(dayKey(new Date(2027, 0, 1, 0, 0))).toBe('2027-01-01');
		expect(isDayKey(DAY)).toBe(true);
		for (const key of ['2026-12-9', '__proto__', '', '2026-12-09x']) {
			expect(isDayKey(key), key).toBe(false);
		}
	});

	it('is played under one vow a day, each of them in turn as the days go by', () => {
		expect(ALL).toContain(dayVow(ALL, DAY));
		expect(dayVow(ALL, DAY)).toBe(dayVow(ALL, DAY));
		const days = (from: Date, count: number) => Array.from({ length: count }, (_, i) =>
			dayVow(ALL, dayKey(new Date(from.getFullYear(), from.getMonth(), from.getDate() + i))));
		// Every vow once in each run of days, as many days as there are vows, though not in the same order
		const runStart = new Date(Math.floor(Date.UTC(2026, 11, 9) / 86400000 / ALL.length) * ALL.length * 86400000);
		const start = new Date(runStart.getUTCFullYear(), runStart.getUTCMonth(), runStart.getUTCDate());
		const runs = [0, 1, 2].map((run) => days(new Date(start.getFullYear(), start.getMonth(), start.getDate() + run * ALL.length),
			ALL.length));
		for (const run of runs) {
			expect([...run].sort()).toEqual([...ALL].sort());
		}
		expect(new Set(runs.map((run) => run.join()))).toHaveProperty('size', 3);
		// Even across the end of a year
		expect(new Set(days(new Date(2026, 11, 20), 31))).toEqual(new Set(ALL));
		expect(dayVow(ALL, 'not a day')).toBe(ALL[0]);
	});

	it('counts its days, and is over at the dawn after its last night', () => {
		expect(challengeDay(6, 6)).toBe(1);
		expect(challengeDay(6, 8)).toBe(3);
		expect(nightsLasted(6, 6)).toBe(0);
		expect(nightsLasted(6, 8)).toBe(2);
		expect(nightsLasted(6, 5)).toBe(0);
		expect(challengeOver(DAILY, 6, 8)).toBe(false);
		expect(challengeOver(DAILY, 6, 9)).toBe(true);
	});

	it('scores the monsters felled, the resources gathered and the health left', () => {
		expect(dailyScore(DAILY, { felled: 27, gathered: 150, health: 70 }))
			.toEqual({ felled: 27, gathered: 150, health: 70, total: 27 * 10 + 150 + 70 * 5 });
		// Nothing odd counts for anything
		expect(dailyScore(DAILY, { felled: 2.7, gathered: -3, health: NaN })).toEqual({ felled: 2, gathered: 0, health: 0, total: 20 });
	});

	it('starts in a village with each upgrade standing in place of what it replaced', () => {
		const replaces: Record<string, string> = { house: 'shack', sawmill2: 'sawmill' };
		expect(standingVillage(['shack', 'house', 'sawmill'], (className) => replaces[className])).toEqual([
			{ className: 'shack', obsolete: true },
			{ className: 'house', obsolete: false },
			{ className: 'sawmill', obsolete: false },
		]);
	});
});

describe("today's challenge as written", () => {
	const broken = (daily: Partial<DailyDef>) => validateContent({ ...CONTENT, daily: { ...DAILY, ...daily } });

	it('fits the rest of the content', () => {
		expect(validateContent(CONTENT)).toEqual([]);
	});

	it('is checked as the content loads', () => {
		expect(broken({ nights: 0 })).toEqual(['daily: should last at least a night']);
		expect(validateContent({ ...CONTENT, vows: {}, achievements: {} })).toEqual(['daily: needs vows to be played under']);
		expect(broken({ day: 0 })).toEqual(['daily: should start on a whole day and level, from 1']);
		expect(broken({ points: { ...DAILY.points, felled: -1 } })).toEqual(['daily: felled cannot be worth less than nothing']);
		expect(broken({ village: ['shack', 'palace'] })).toEqual(['daily: unknown building palace']);
		expect(broken({ level: 3 })).toEqual(['daily: house needs a keeper of level 4']);
		expect(broken({ village: ['shack', 'altar'] })).toEqual(['daily: altar stands without lighthouse']);
		expect(broken({ village: ['house'] })).toEqual(['daily: house stands without shack']);
		expect(broken({ village: ['sawmill'] })).toEqual(['daily: needs one home for the stockpile, not 0']);
	});

	it('has its achievements, which ask for what they say', () => {
		const state = (daily: boolean): AchievementState =>
			({ day: 9, level: 5, counts: { NIGHTS: 3 }, flags: {}, told: {}, built: [], vows: 1, daily });
		expect(earnedNow(ACHIEVEMENTS, {}, state(true), 'dailyDone', DAILY_HIGH - 1)).toEqual(['dailyDone']);
		expect(earnedNow(ACHIEVEMENTS, {}, state(true), 'dailyDone', DAILY_HIGH)).toEqual(['dailyDone', 'dailyHigh']);
		// Not those of a game raised from the start, with a village and a keeper given
		expect(earnedNow(ACHIEVEMENTS, {}, state(true), 'dayBreak', 9)).toEqual([]);
		expect(earnedNow(ACHIEVEMENTS, {}, state(false), 'dayBreak', 9)).toEqual(['firstNight', 'firstVow']);
		expect(earnedNow(ACHIEVEMENTS, {}, state(false), 'dailyDone', DAILY_HIGH)).toEqual(['firstNight', 'firstVow']);
		for (const text of [zhTW, en]) {
			expect(text.ACHIEVEMENTS.dailyHigh.text).toContain(String(DAILY_HIGH));
			expect(text.ACHIEVEMENTS.dailyDone.text).toMatch(new RegExp(String(DAILY.nights) + '|three|三'));
		}
	});
});

describe('the best of each day kept on the device', () => {
	const memory = (): DailyStorage & { items: Record<string, string> } => {
		const items: Record<string, string> = {};
		return {
			items,
			getItem: (key) => items[key] ?? null,
			setItem: (key, value) => {
				items[key] = value;
			},
		};
	};

	it('starts out empty, and survives damage as nothing', () => {
		const storage = memory();
		expect(readBests(storage)).toEqual({});
		expect(readBests(null)).toEqual({});
		for (const damaged of ['{', '[]', '7', '{"bests":[1]}', '{"bests":null}']) {
			storage.items.daily = damaged;
			expect(readBests(storage), damaged).toEqual({});
		}
		// Only whole days with whole results are read
		storage.items.daily = JSON.stringify({ version: 1, bests: {
			[DAY]: result(5), '2026-12-10': { total: 9 }, __proto__x: result(3), '2026-12-11': { ...result(4), total: 'many' },
		} });
		expect(readBests(storage)).toEqual({ [DAY]: result(5) });
	});

	it('keeps the best of each day, and what another tab kept', () => {
		const storage = memory();
		expect(keepResult(storage, DAY, result(50))).toEqual({ best: result(50), isBest: true });
		expect(keepResult(storage, DAY, result(40, false))).toEqual({ best: result(50), isBest: false });
		expect(keepResult(storage, DAY, result(50))).toEqual({ best: result(50), isBest: false });
		expect(keepResult(storage, DAY, result(60))).toEqual({ best: result(60), isBest: true });
		expect(readBests(storage)).toEqual({ [DAY]: result(60) });
		// Another tab did better meanwhile
		storage.items.daily = JSON.stringify({ version: 1, bests: { [DAY]: result(90) } });
		expect(keepResult(storage, DAY, result(70))).toEqual({ best: result(90), isBest: false });
	});

	it('forgets all but the last month of days', () => {
		const storage = memory();
		for (let day = 1; day <= 35; day++) {
			keepResult(storage, dayKey(new Date(2027, 0, day)), result(day));
		}
		const days = Object.keys(readBests(storage));
		expect(days).toHaveLength(30);
		expect(days[0]).toBe('2027-01-06');
		expect(days.at(-1)).toBe('2027-02-04');
	});

	it('says a result is the best even when it cannot be kept', () => {
		const full: DailyStorage = {
			getItem: () => null,
			setItem: () => {
				throw new Error('QuotaExceededError');
			},
		};
		expect(keepResult(full, DAY, result(10))).toEqual({ best: result(10), isBest: true });
		expect(keepResult(null, DAY, result(10))).toEqual({ best: result(10), isBest: true });
	});
});

describe('a challenge in the game', () => {
	beforeEach(() => {
		localStorage.clear();
		EventManager.init();
	});

	afterEach(() => {
		vi.restoreAllMocks();
		GameState.create();
	});

	it('starts in the village of the day, with the keeper grown and the vow of the day', () => {
		GameState.createDaily(DAY);
		expect(held.daily).toEqual({ day: DAY, startDay: DAILY.day });
		expect(held.dayNumber).toBe(DAILY.day);
		expect(held.level).toBe(DAILY.level);
		expect(held.health).toBe(held.maxHealth());
		expect(held.vows).toEqual([dayVow(ALL, DAY)]);
		expect(held.seed).toBe(daySeed(DAY, 'nights'));
		expect(held.counts).toEqual({});
		expect(held.buildings.map((building) => building.options.type.className)).toEqual(DAILY.village);
		expect(held.buildings.every((building) => building.built &&
			Object.values(building.requiredResources).every((needed) => needed === 0))).toBe(true);
		// The house stands in the shack's place
		expect(held.buildings.filter((building) => building.obsolete).map((building) => building.options.type.className))
			.toEqual(['shack']);
		// A game started after it is a game of its own again
		GameState.create();
		expect(held.daily).toBeNull();
		expect(held.dayNumber).toBe(1);
	});

	it('is never saved, and leaves the saved games as they were', () => {
		GameState.create();
		GameState.save();
		const saved = localStorage.getItem('slot0');
		GameState.createDaily(DAY);
		held.counts.KILLED = 30;
		GameState.save();
		GameState.savePersistents();
		expect(localStorage.getItem('slot0')).toBe(saved);
		expect(Object.keys(localStorage).sort()).toEqual(['slot0']);
	});

	describe('as it ends', () => {
		let shown: { result: DailyResult; nights: number; best: DailyResult; isBest: boolean; day: string; vow: string }[];
		let done: number[];
		let holds: number;

		beforeEach(() => {
			shown = [];
			done = [];
			holds = 0;
			vi.spyOn(DailyGraphics, 'showResult').mockImplementation((over: (typeof shown)[number]) => {
				shown.push(over);
			});
			GameState.createDaily(DAY);
			Daily.init();
			EventManager.bind('dailyDone', (total: number) => done.push(total));
			EventManager.bind('hold', () => holds++);
			Object.assign(held.counts, { KILLED: 20, GATHERED: 130 });
		});

		const dawn = (day: number) => {
			held.dayNumber = day;
			EventManager.trigger('dayBreak', [day]);
		};

		it('holds the game at the dawn after the last night, and keeps the best score of the day', () => {
			dawn(7);
			dawn(8);
			expect(shown).toEqual([]);
			expect(Daily.over()).toBe(false);
			held.health = 40;
			dawn(9);
			const score = { felled: 20, gathered: 130, health: 40, total: 20 * 10 + 130 + 40 * 5, lasted: true };
			expect(shown).toEqual([{ day: DAY, vow: dayVow(ALL, DAY), result: score, nights: 3, best: score, isBest: true }]);
			expect(holds).toBe(1);
			expect(done).toEqual([score.total]);
			expect(Daily.over()).toBe(true);
			expect(readBests(localStorage)).toEqual({ [DAY]: score });
			// Once over, it is over
			dawn(10);
			EventManager.trigger('dailyFell');
			expect(shown).toHaveLength(1);
		});

		it('ends where the keeper falls, with no health left to count', () => {
			keepResult(localStorage, DAY, result(1000));
			dawn(7);
			held.health = 0;
			EventManager.trigger('dailyFell');
			const score = { felled: 20, gathered: 130, health: 0, total: 330, lasted: false };
			expect(shown).toEqual([{ day: DAY, vow: dayVow(ALL, DAY), result: score, nights: 1, best: result(1000), isBest: false }]);
			expect(done).toEqual([]);
			expect(holds).toBe(1);
		});

		it('is no part of a saved game', () => {
			GameState.create();
			dawn(30);
			EventManager.trigger('dailyFell');
			expect(shown).toEqual([]);
			expect(holds).toBe(0);
		});
	});
});

describe('the result of the challenge', () => {
	const view: DailyResultView = {
		heading: 'Daily · 2026/12/9',
		outcome: 'Lasted!',
		vow: 'Vow: Long Nights',
		rows: [{ label: 'Felled', count: 3, points: 30 }, { label: 'Health', count: 7, points: 35 }],
		total: 'Score 65',
		best: 'Best!',
		share: 'Duskward\nScore 65',
		copy: 'Copy',
		copied: 'Copied',
		copyFailed: 'Select it',
		again: 'Again',
		toTitle: 'Title',
	};
	const press = (panel: HTMLElement, selector: string) =>
		panel.querySelector<HTMLElement>(selector)?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
	const actions = (copied: boolean) => ({ copy: vi.fn(async () => copied), again: vi.fn(), toTitle: vi.fn() });

	beforeEach(() => {
		vi.useFakeTimers();
		Object.defineProperty(document, 'execCommand', { value: vi.fn(() => false), configurable: true });
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
		Reflect.deleteProperty(document, 'execCommand');
		document.body.innerHTML = '';
	});

	it('shows each part of the score, the total, the best and the text to share', () => {
		const panel = showDailyResult(document.body, view, actions(true));
		expect(panel.classList).not.toContain('hidden');
		expect([...panel.querySelectorAll('.dailyRow')].map((row) => row.textContent)).toEqual(['Felled3+30', 'Health7+35']);
		expect(panel.querySelector('.dailyTotal')?.textContent).toBe('Score 65');
		expect(panel.querySelector('.dailyBest')?.textContent).toBe('Best!');
		const share = panel.querySelector('textarea');
		expect(share?.value).toBe('Duskward\nScore 65');
		expect(share?.readOnly).toBe(true);
	});

	it('keeps how it went apart from what to do next, for a low window to have them side by side', () => {
		const panel = showDailyResult(document.body, view, actions(true));
		expect([...panel.children].map((part) => part.className)).toEqual(['dailyHow', 'dailyNext']);
		expect(panel.querySelector('.dailyHow')?.textContent).toMatch(/^Daily .*Best!$/);
		expect(panel.querySelectorAll('.dailyNext > .dailyCopy, .dailyNext > .dailyAgain, .dailyNext > .dailyToTitle')).toHaveLength(3);
	});

	it('copies the text, the way the page can', async () => {
		vi.mocked(document.execCommand).mockReturnValue(true);
		const ways = actions(false);
		const panel = showDailyResult(document.body, view, ways);
		press(panel, '.dailyCopy');
		expect(document.execCommand).toHaveBeenCalledWith('copy');
		expect(ways.copy).not.toHaveBeenCalled();
		expect(panel.querySelector('.dailyCopy')?.textContent).toBe('Copied');
		// Through the clipboard, where the older way does not work
		vi.mocked(document.execCommand).mockReturnValue(false);
		const clipboard = actions(true);
		const second = showDailyResult(document.body, view, clipboard);
		press(second, '.dailyCopy');
		await vi.waitFor(() => expect(second.querySelector('.dailyCopy')?.textContent).toBe('Copied'));
		expect(clipboard.copy).toHaveBeenCalledWith('Duskward\nScore 65');
	});

	it('leaves the text selected to copy by hand when it cannot be copied', async () => {
		const panel = showDailyResult(document.body, view, actions(false));
		press(panel, '.dailyCopy');
		await vi.waitFor(() => expect(panel.querySelector('.dailyCopy')?.textContent).toBe('Select it'));
		const share = panel.querySelector('textarea');
		expect(document.activeElement).toBe(share);
		expect([share?.selectionStart, share?.selectionEnd]).toEqual([0, view.share.length]);
	});

	it('tries the day again, or goes back to the title, and fades away', () => {
		const again = actions(true);
		const panel = showDailyResult(document.body, view, again);
		press(panel, '.dailyAgain');
		expect(again.again).toHaveBeenCalledTimes(1);
		expect(panel.classList).toContain('hidden');
		vi.advanceTimersByTime(500);
		expect(panel.isConnected).toBe(false);
		const title = actions(true);
		press(showDailyResult(document.body, view, title), '.dailyToTitle');
		expect(title.toTitle).toHaveBeenCalledTimes(1);
		expect(title.again).not.toHaveBeenCalled();
	});

	it('keeps its presses from the game behind it', () => {
		const panel = showDailyResult(document.body, view, actions(true));
		const behind = vi.fn();
		document.body.addEventListener('click', behind);
		press(panel, '.dailyTotal');
		document.body.removeEventListener('click', behind);
		expect(behind).not.toHaveBeenCalled();
	});
});

describe('copying through the clipboard', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('says whether the text could be copied', async () => {
		const writeText = vi.fn(async () => {});
		vi.stubGlobal('navigator', { clipboard: { writeText } });
		expect(await copyText('hi')).toBe(true);
		expect(writeText).toHaveBeenCalledWith('hi');
		vi.stubGlobal('navigator', { clipboard: { writeText: async () => Promise.reject(new Error('NotAllowedError')) } });
		expect(await copyText('hi')).toBe(false);
		vi.stubGlobal('navigator', {});
		expect(await copyText('hi')).toBe(false);
	});
});

describe('the challenge on screen', () => {
	const texts = new TextStore('zh-TW');

	beforeEach(() => {
		vi.useFakeTimers();
		localStorage.clear();
		vi.spyOn(Graphics, 'getText').mockImplementation((...args: unknown[]) => texts.get(...args));
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
		document.body.innerHTML = '';
	});

	it('is under the slots of the title, with its day, its vow and the best of the day', () => {
		const vow = (zhTW.VOW_NAMES as Record<string, string>)[dayVow(ALL, DAY)];
		expect(DailyGraphics.entry(DAY)).toEqual({ name: '今日挑戰', lines: ['2026/12/9・今日誓約：' + vow, '撐過 3 夜，看能拿幾分'] });
		keepResult(localStorage, DAY, result(770));
		expect(DailyGraphics.entry(DAY).lines[1]).toBe('今天的最佳：770 分');
	});

	it('starts from the title once, as a slot does', () => {
		document.body.innerHTML = '<div id="loadingScreen"><div class="saveSpinner"></div></div>';
		const screen = document.getElementById('loadingScreen') as HTMLElement;
		const chosen: string[] = [];
		const title = new TitleScreen(screen, {
			newGame: 'New game', import: 'Import', export: 'Export', delete: 'Delete', confirm: 'OK', cancel: 'Cancel',
			importCode: 'Paste', exportCode: 'Copy', areYouSure: 'Sure?', importInvalid: 'Not a save', day: (day) => 'Day ' + day,
		}, {
			choose: (slot) => chosen.push('slot ' + slot),
			exportCode: () => '',
			importCode: () => {},
			remove: () => {},
		});
		title.show('The last lamp', [null, null, null]);
		title.daily({ name: 'Daily', lines: ['Today', 'Best: 5'] }, () => chosen.push('daily'));
		const entry = screen.querySelector<HTMLElement>('.saveSlots > .dailySlot');
		expect(entry?.textContent).toBe('DailyTodayBest: 5');
		expect([...screen.querySelectorAll('.saveSlots > .saveSlot')].indexOf(entry as HTMLElement)).toBe(3);
		entry?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
		entry?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
		screen.querySelector('.saveSlot')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
		expect(chosen).toEqual(['daily']);
		expect(screen.classList).toContain('hidden');
	});

	it('comes up as the result, in words, with the text to share', () => {
		const score = { felled: 27, gathered: 150, health: 70, total: 770, lasted: true };
		DailyGraphics.showResult({ day: DAY, vow: 'longNights', result: score, nights: 3, best: score, isBest: true });
		const panel = document.querySelector<HTMLElement>('.dailyResult');
		expect(panel?.querySelector('.choiceSpeaker')?.textContent).toBe('今日挑戰・2026/12/9');
		expect(panel?.querySelector('.dailyOutcome')?.textContent).toBe('撐過了全部 3 夜！');
		expect([...(panel?.querySelectorAll('.dailyRow') ?? [])].map((row) => row.textContent))
			.toEqual(['擊倒的怪物27+270', '收集的資源150+150', '剩下的生命70+350']);
		expect(panel?.querySelector('.dailyBest')?.textContent).toBe('今天的最佳成績！');
		expect(panel?.querySelector('textarea')?.value).toBe([
			'暮守・今日挑戰 2026/12/9', '今日誓約：漫漫長夜', '撐過了全部 3 夜！', '擊倒 27・收集 150・生命剩 70', '總分 770',
			location.origin + location.pathname,
		].join('\n'));
	});

	it('says how far the keeper got, when they fell', () => {
		const score = { felled: 4, gathered: 0, health: 0, total: 40, lasted: false };
		DailyGraphics.showResult({ day: DAY, vow: 'famine', result: score, nights: 1, best: result(770), isBest: false });
		const panel = document.querySelector<HTMLElement>('.dailyResult');
		expect(panel?.querySelector('.dailyOutcome')?.textContent).toBe('倒下了，撐過 1／3 夜。');
		expect(panel?.querySelector('.dailyBest')?.textContent).toBe('今天的最佳：770 分');
	});
});
