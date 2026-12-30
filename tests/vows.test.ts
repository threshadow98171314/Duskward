import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import en from '../src/app/locale/en.js';
import zhTW from '../src/app/locale/zh-TW.js';
import TextStore from '../src/app/textStore.js';
import EventManager from '../src/app/eventmanager.js';
import GameState from '../src/app/gamestate.js';
import Blessings from '../src/app/blessings.js';
import Graphics from '../src/app/graphics/graphics.js';
import VowGraphics from '../src/app/graphics/vows.js';
import { ACHIEVEMENTS } from '../src/content/achievements.ts';
import { CONTENT } from '../src/content/index.ts';
import { validateContent } from '../src/content/validate.ts';
import { VOWS } from '../src/content/vows.ts';
import { type AchievementState, earnedNow } from '../src/core/achievements.ts';
import { nightModifiers } from '../src/core/blessings.ts';
import { knownVows, type VowDef, vowRules, vowXp } from '../src/core/vows.ts';
import { offerChoice } from '../src/ui/choices.ts';
import { chooseVows } from '../src/ui/vows.ts';

const ALL = Object.keys(VOWS);
// What the game state holds once a game is under way
const held = GameState as typeof GameState & { prestige: number; vows: unknown[]; counts: Record<string, number> };
const NOTHING = { night: [], dayMoves: 0, hunger: 0, offers: null, wardShare: 1 };

describe('vows', () => {
	it('add up what they ask, each vow once', () => {
		const rules = vowRules(VOWS, ['longNights', 'thickShadows', 'shortDays', 'famine', 'scantBlessings', 'thinWard',
			'longNights']);
		expect(rules).toMatchObject({ dayMoves: -5, hunger: 1, offers: 2, wardShare: 0.5 });
		// The rest hold every night, as a blessing's boons do for one
		expect(nightModifiers(null, rules.night)).toMatchObject({ nightMoves: 3, monsterHealth: 1.15 });
		expect(nightModifiers(null, rules.night).xp).toBeCloseTo(1.15 * 1.3 * 1.1 * 1.1 * 1.05 * 1.05);
		expect(nightModifiers(null, vowRules(VOWS, ['shadesAbroad', 'scarceChests']).night))
			.toMatchObject({ chainCall: 2, loot: 0.5 });
	});

	it('change nothing when none are taken, or the game does not have them', () => {
		expect(vowRules(VOWS, [])).toEqual(NOTHING);
		// From a later version of the game, or a damaged save
		expect(vowRules(VOWS, ['madeUp', 'toString', 'constructor', 7, null])).toEqual(NOTHING);
		expect(knownVows(VOWS, ['famine', 'madeUp', 'longNights', 'famine'])).toEqual(['longNights', 'famine']);
	});

	it('leave the fewest blessings any of them asks for, and thin the ward for each', () => {
		const defs: Record<string, VowDef> = {
			two: { rules: [{ type: 'offers', count: 2 }], xp: 1.1 },
			one: { rules: [{ type: 'offers', count: 1 }, { type: 'wardShare', share: 0.5 }], xp: 1.2 },
			half: { rules: [{ type: 'wardShare', share: 0.5 }], xp: 1.1 },
		};
		expect(vowRules(defs, ['two', 'one', 'half'])).toMatchObject({ offers: 1, wardShare: 0.25 });
		expect(vowRules(defs, ['two'])).toMatchObject({ offers: 2, wardShare: 1 });
	});

	it('give more experience the more of them are taken', () => {
		expect(vowXp(VOWS, [])).toBe(1);
		for (const id of ALL) {
			expect(vowXp(VOWS, [id]), id).toBeGreaterThan(1);
			expect(vowXp(VOWS, ALL), id).toBeGreaterThan(vowXp(VOWS, ALL.filter((other) => other !== id)));
		}
		expect(vowXp(VOWS, ['longNights', 'longNights'])).toBe(VOWS.longNights.xp);
	});
});

describe('the vows as written', () => {
	it('fit the rest of the content', () => {
		expect(validateContent(CONTENT)).toEqual([]);
	});

	it('are each named in both languages', () => {
		for (const text of [zhTW, en] as { VOW_NAMES: Record<string, string> }[]) {
			expect(Object.keys(text.VOW_NAMES).sort()).toEqual([...ALL].sort());
			for (const [id, name] of Object.entries(text.VOW_NAMES)) {
				expect(name, id).not.toBe('');
			}
		}
	});

	it('are checked as the content loads', () => {
		const broken = (vow: VowDef) => validateContent({ ...CONTENT, vows: { ...VOWS, broken: vow } });
		expect(broken({ rules: [], xp: 1.1 })).toEqual(['vow broken: asks nothing']);
		expect(broken({ rules: [{ type: 'hunger', add: 1 }], xp: 1 })).toEqual(['vow broken: should give more experience']);
		expect(broken({ rules: [{ type: 'dayMoves', moves: -2.5 }], xp: 1.1 }))
			.toEqual(['vow broken: changes the day by part of a move']);
		expect(broken({ rules: [{ type: 'hunger', add: 0 }], xp: 1.1 })).toEqual(['vow broken: hunger should grow by whole points']);
		expect(broken({ rules: [{ type: 'offers', count: 0 }], xp: 1.1 }))
			.toEqual(['vow broken: Sera should offer at least one blessing']);
		expect(broken({ rules: [{ type: 'wardShare', share: 1 }], xp: 1.1 }))
			.toEqual(['vow broken: the ward should keep part of its strength']);
		// The rules a night's boons share are checked as theirs are
		expect(broken({ rules: [{ type: 'arrivals', monster: 'wyvern', count: 2 }], xp: 1.1 }))
			.toEqual(['vow broken: brings unknown monster wyvern']);
	});

	it('are what the vow achievements ask for', () => {
		const state = (vows: number): AchievementState =>
			({ day: 1, level: 1, counts: {}, flags: {}, told: {}, built: [], vows });
		const earned = (vows: number, event?: string) =>
			earnedNow(ACHIEVEMENTS, {}, state(vows), event).filter((id) => id.endsWith('Vow') || id.endsWith('Vows'));
		expect(earned(0)).toEqual([]);
		expect(earned(1)).toEqual(['firstVow']);
		// Beating the Eclipse under them
		expect(earned(2, 'eclipseFalls')).toEqual(['firstVow']);
		expect(earned(3, 'eclipseFalls')).toEqual(['firstVow', 'threeVows']);
		expect(earned(ALL.length, 'eclipseFalls')).toEqual(['firstVow', 'threeVows', 'everyVow']);
		expect(validateContent({ ...CONTENT, achievements: { broken: { if: [{ vows: ALL.length + 1 }] } } }))
			.toEqual(['achievement broken: asks for ' + (ALL.length + 1) + ' vows, of ' + ALL.length]);
	});
});

describe('a game under vows', () => {
	beforeEach(() => {
		localStorage.clear();
		GameState.create();
	});

	it('takes them on as New Game+ begins, and counts the most ever taken', () => {
		GameState.doPrestige(['famine', 'madeUp', 'longNights']);
		expect(held.prestige).toBe(1);
		expect(held.vows).toEqual(['longNights', 'famine']);
		expect(held.counts.VOWS).toBe(2);
		GameState.doPrestige(['thinWard']);
		expect(held.vows).toEqual(['thinWard']);
		expect(held.counts.VOWS).toBe(2);
		// None at all, as New Game+ always was
		GameState.doPrestige();
		expect(held.vows).toEqual([]);
	});

	it('keeps them in the save', () => {
		GameState.doPrestige(['famine', 'shortDays']);
		GameState.create();
		expect(held.vows).toEqual([]);
		GameState.load(0);
		expect(held.vows).toEqual(['shortDays', 'famine']);
		// Saves from before vows have none
		const saved = JSON.parse(localStorage.getItem('slot0') ?? '{}');
		delete saved.vows;
		localStorage.setItem('slot0', JSON.stringify(saved));
		GameState.load(0);
		expect(held.vows).toEqual([]);
	});

	it('thin the ward', () => {
		const full = GameState.maxWard();
		held.vows = ['thinWard'];
		expect(GameState.maxWard()).toBe(Math.ceil(full / 2));
	});

	it('hold every night, whatever the blessing and the omen', () => {
		EventManager.init();
		expect(Blessings.modifiers()).toMatchObject({ xp: 1, monsterHealth: 1 });
		held.vows = ['thickShadows'];
		expect(Blessings.modifiers()).toMatchObject({ xp: VOWS.thickShadows.xp, monsterHealth: 1.15 });
		Blessings.addTonight([{ type: 'xp', scale: 2 }]);
		expect(Blessings.modifiers().xp).toBeCloseTo(2 * VOWS.thickShadows.xp);
		// Morning clears the night's own, not the vows
		vi.spyOn(Graphics, 'status').mockReturnValue({ clearBadge: () => {} } as ReturnType<typeof Graphics.status>);
		Blessings.init();
		EventManager.trigger('dayBreak');
		expect(Blessings.modifiers().xp).toBe(VOWS.thickShadows.xp);
		vi.restoreAllMocks();
	});
});

describe('choosing vows', () => {
	const offer = (picked: string[]) => ({
		speaker: 'Sera',
		text: 'Will you?',
		vows: ['a', 'b', 'c'].map((id) => ({ id, name: id.toUpperCase(), asks: 'asks ' + id, gives: 'gives ' + id })),
		picked,
		total: (vows: string[]) => vows.join('+') || 'none',
		begin: 'Begin',
		back: 'Back',
	});
	const press = (panel: HTMLElement, selector: string) =>
		panel.querySelector<HTMLElement>(selector)?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
	const total = (panel: HTMLElement) => panel.querySelector('.vowTotal')?.textContent;

	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('takes on and lets go of vows, adding up what they come to', () => {
		const parent = document.createElement('div');
		const done = vi.fn();
		const panel = chooseVows(parent, offer(['c', 'gone']), done);
		expect([...panel.querySelectorAll('.vowCard')].map((card) => card.textContent)).toEqual(
			['Aasks agives a', 'Basks bgives b', 'Casks cgives c']);
		// The vows of the game before are taken to begin with
		expect(panel.querySelector('.vowCard.picked')?.textContent).toContain('C');
		expect(total(panel)).toBe('c');
		press(panel, '[data-vow="a"]');
		expect(total(panel)).toBe('a+c');
		press(panel, '[data-vow="c"]');
		expect(total(panel)).toBe('a');
		expect(done).not.toHaveBeenCalled();
		press(panel, '.vowBegin');
		expect(done).toHaveBeenCalledWith(['a']);
		expect(panel.classList).toContain('hidden');
		vi.advanceTimersByTime(500);
		expect(parent.children).toHaveLength(0);
		// Gone is gone
		press(panel, '.vowBegin');
		expect(done).toHaveBeenCalledTimes(1);
	});

	it('ends with the total and both buttons, for a low window to have them in one row', () => {
		const panel = chooseVows(document.createElement('div'), offer([]), vi.fn());
		expect(panel.lastElementChild?.className).toBe('vowEnd');
		expect([...(panel.lastElementChild?.children ?? [])].map((part) => part.textContent)).toEqual(['none', 'Begin', 'Back']);
	});

	it('can be turned back from', () => {
		const done = vi.fn();
		const panel = chooseVows(document.createElement('div'), offer([]), done);
		expect(total(panel)).toBe('none');
		press(panel, '.choiceSkip');
		expect(done).toHaveBeenCalledWith(null);
	});

	it('shows the vows of the game at dusk', () => {
		const panel = offerChoice(document.createElement('div'),
			{ speaker: 'Sera', text: 'Night', note: 'Vows: A', cards: [], skip: 'No' }, vi.fn());
		expect(panel.querySelector('.choiceNote')?.textContent).toBe('Vows: A');
		expect(offerChoice(document.createElement('div'), { speaker: 'Sera', text: 'Night', cards: [], skip: 'No' }, vi.fn())
			.querySelector('.choiceNote')).toBeNull();
	});
});

describe('the vows in the game', () => {
	const texts = new TextStore('zh-TW');

	beforeEach(() => {
		vi.useFakeTimers();
		vi.spyOn(Graphics, 'getText').mockImplementation((...args: unknown[]) => texts.get(...args));
	});

	afterEach(() => {
		document.querySelectorAll('.vowChoice').forEach((panel) => panel.remove());
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	it('are offered with what each asks and gives, in words', () => {
		const done = vi.fn();
		VowGraphics.choose(['famine'], done);
		const panel = document.querySelector<HTMLElement>('.vowChoice');
		expect(panel).not.toBeNull();
		const cards = [...(panel?.querySelectorAll<HTMLElement>('.vowCard') ?? [])];
		expect(cards.map((card) => card.dataset.vow)).toEqual(ALL);
		for (const card of cards) {
			expect(card.querySelector('.cardPrice')?.textContent, card.dataset.vow).not.toBe('');
		}
		const famine = cards.find((card) => card.dataset.vow === 'famine');
		expect(famine?.classList).toContain('picked');
		expect(famine?.textContent).toBe('饑荒白天每走一步多餓掉 1 點生命經驗 ×1.1');
		expect(panel?.querySelector('.vowTotal')?.textContent).toBe('立下 1 條誓約：經驗 ×1.1');
		cards.find((card) => card.dataset.vow === 'thickShadows')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
		expect(panel?.querySelector('.vowTotal')?.textContent).toBe('立下 2 條誓約：經驗 ×1.43');
		panel?.querySelector('.vowBegin')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
		expect(done).toHaveBeenCalledWith(['thickShadows', 'famine']);
	});

	it('say plainly when none are taken', () => {
		VowGraphics.choose(undefined, vi.fn());
		expect(document.querySelector('.vowChoice .vowTotal')?.textContent).toBe('不立誓約也可以，長夜照樣會來。');
		expect(document.querySelectorAll('.vowChoice .vowCard.picked')).toHaveLength(0);
	});
});
