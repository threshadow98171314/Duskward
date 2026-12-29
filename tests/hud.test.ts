import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EventManager from '../src/app/eventmanager.js';
import Content from '../src/app/gamecontent.js';
import GameState from '../src/app/gamestate.js';
import BoardGraphics from '../src/app/graphics/gameboard.js';
import Graphics from '../src/app/graphics/graphics.js';
import Hud from '../src/app/graphics/hud.js';
import MagicGraphics from '../src/app/graphics/magic.js';
import System from '../src/app/graphics/system.js';
import Plan from '../src/app/plan.js';
import Settings from '../src/app/settings.js';
import TextStore from '../src/app/textStore.js';
import { ClockCard, type ClockView } from '../src/ui/clock.ts';
import { NextCard, type NextView } from '../src/ui/next.ts';

// Presses an element; whether the press went on to the page
function press(target: Element, type = 'click'): boolean {
	let reachedPage = false;
	const onPage = () => {
		reachedPage = true;
	};
	document.body.addEventListener(type, onPage);
	target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
	document.body.removeEventListener(type, onPage);
	return reachedPage;
}

const textOf = (selector: string) => document.querySelector(selector)?.textContent ?? null;

describe('the time of day', () => {
	const view: ClockView = { time: 'day', day: 'Day 3', name: 'Day', left: 12, total: 20, moves: 'moves', dusk: 5 };
	const marks = (kind: string) => document.querySelectorAll('.clockBar > .' + kind).length;

	beforeEach(() => {
		document.body.innerHTML = '';
	});

	it('is told in words, as a number, and as a mark for each move, the dusk’s last', () => {
		const clock = new ClockCard(document.body);
		clock.show(view);
		expect(document.querySelector('.clockCard')?.className).toBe('clockCard day');
		expect([textOf('.clockDay'), textOf('.clockName'), textOf('.clockLeft')]).toEqual(['Day 3', 'Day', '12moves']);
		expect(document.querySelectorAll('.clockBar > i')).toHaveLength(20);
		expect([marks('spent'), marks('duskMark')]).toEqual([8, 5]);
		clock.show({ ...view, time: 'night', name: 'Night', left: 15, total: 15, dusk: 0 });
		expect(document.querySelector('.clockCard')?.className).toBe('clockCard night');
		expect(document.querySelectorAll('.clockBar > i')).toHaveLength(15);
		expect([marks('spent'), marks('duskMark')]).toEqual([0, 0]);
	});

	it('gives no number while a boss holds back the dawn', () => {
		new ClockCard(document.body).show({ ...view, time: 'held', name: 'No dawn', left: 0 });
		expect(textOf('.clockLeft')).toBe('');
	});
});

describe('the building raised next', () => {
	const view: NextView = {
		heading: 'Next', name: 'Smithy', asked: false, action: 'Change',
		bars: [{ kind: 'wood', label: 'wood', blocks: 4, share: 0.5, waiting: 0.75 }],
	};

	beforeEach(() => {
		document.body.innerHTML = '';
	});

	it('shows how much of each material is there and on its way, and goes once there is nothing to build', () => {
		const next = new NextCard(document.body, () => {});
		const card = document.querySelector('.nextCard') as HTMLElement;
		expect(card.className).toBe('nextCard hidden');
		next.show(view);
		expect(card.className).toBe('nextCard choosable');
		expect(textOf('.nextName')).toBe('Smithy');
		expect(textOf('.nextBar.wood > .nextCount')).toBe('2/4');
		expect((card.querySelector('.has') as HTMLElement).style.width).toBe('50%');
		// No more on its way than there is room for
		expect((card.querySelector('.waits') as HTMLElement).style.width).toBe('50%');
		expect(card.querySelector('.star')).toBeNull();
		next.show({ ...view, asked: true });
		expect(card.querySelector('.nextName > .star')).not.toBeNull();
		next.show(null);
		expect(card.classList.contains('hidden')).toBe(true);
	});

	it('asks which comes first when pressed, while there is a choice', () => {
		let asked = 0;
		const next = new NextCard(document.body, () => asked++);
		const card = document.querySelector('.nextCard') as HTMLElement;
		next.show(view);
		expect(press(card.querySelector('.nextAction') as Element)).toBe(false);
		next.show({ ...view, action: null });
		expect(card.querySelector('.nextAction')).toBeNull();
		press(card);
		expect(asked).toBe(1);
	});
});

describe('the interface around the board', () => {
	const texts = new TextStore('zh-TW');
	const bricklayer = { options: { type: Content.getBuildingType('bricklayer') }, requiredResources: {} };
	let clock: { night: boolean; dusk: boolean; left: number; total: number; held: boolean };
	let told: string[];

	beforeEach(() => {
		vi.useFakeTimers();
		document.body.className = '';
		document.body.innerHTML = '<div id="gameContainer"></div><div id="hud"></div>';
		vi.spyOn(Graphics, 'getText').mockImplementation((...args: unknown[]) => texts.get(...(args as [string])));
		vi.spyOn(Graphics, 'layOut').mockImplementation(() => {});
		vi.spyOn(Settings, 'get').mockReturnValue(true);
		vi.spyOn(Plan, 'canChoose').mockReturnValue(true);
		clock = { night: false, dusk: false, left: 7, total: 20, held: false };
		Object.assign(GameState, { daily: null, dayNumber: 4, prioritizedBuilding: null });
		EventManager.init();
		told = [];
		for (const event of ['hold', 'letGo', 'pause', 'unpause', 'toggleMenu']) {
			EventManager.bind(event, () => told.push(event));
		}
		// The page says when the game is paused, as src/app/graphics/graphics.js has it
		EventManager.bind('pause', () => document.body.classList.add('paused'));
		EventManager.bind('unpause', () => document.body.classList.remove('paused'));
		BoardGraphics.init();
		Hud.init({ clock: () => clock, plan: () => ({ next: bricklayer, bars: [{ kind: 'wood', blocks: 5, share: 0.2, waiting: 0 }] }) });
	});

	afterEach(() => {
		vi.clearAllTimers();
		vi.restoreAllMocks();
		vi.useRealTimers();
	});

	it('is made anew with each game, and wears the board’s levels, which its shield and sword follow', async () => {
		const first = document.querySelector('.dock') as HTMLElement;
		expect([...first.children].map((panel) => panel.className)).toEqual(['keeperPanel', 'actionPanel']);
		BoardGraphics.el().classList.add('stone4', 'litBorder');
		await vi.advanceTimersByTimeAsync(0);
		expect(first.classList.contains('stone4')).toBe(true);
		expect(first.classList.contains('litBorder')).toBe(false);
		expect(document.querySelector('.flights')?.classList.contains('stone4')).toBe(true);
		Hud.init({});
		expect(first.isConnected).toBe(false);
		expect(document.querySelectorAll('.dock')).toHaveLength(1);
		expect(document.querySelectorAll('.flights')).toHaveLength(1);
	});

	it('shows the time of day and the next building, and keeps up with the game', () => {
		EventManager.trigger('gameLoaded');
		expect([textOf('.clockDay'), textOf('.clockName'), textOf('.clockLeft')]).toEqual(['第 4 天', '白天', '7步']);
		expect(textOf('.nextName')).toBe('製磚坊');
		expect(textOf('.nextCount')).toBe('1/5');
		expect(textOf('.nextAction')).toBe('換一棟先蓋');
		clock.left = 3;
		clock.dusk = true;
		vi.advanceTimersByTime(250);
		expect([textOf('.clockName'), textOf('.clockLeft')]).toEqual(['黃昏', '3步']);
		// By night no one builds
		document.body.classList.add('night');
		clock.night = true;
		EventManager.trigger('phaseChange', [true]);
		expect(textOf('.clockName')).toBe('夜晚');
		expect(document.querySelector('.nextCard')?.classList.contains('hidden')).toBe(true);
	});

	it('keeps presses to itself, but not from what follows a finger everywhere', () => {
		const clockCard = document.querySelector('.clockCard') as Element;
		expect(press(clockCard, 'mousedown')).toBe(false);
		expect(press(clockCard, 'touchstart')).toBe(false);
		expect(told).toEqual(['toggleMenu', 'toggleMenu']);
		expect(press(clockCard, 'pointerdown')).toBe(true);
	});

	describe('with its buttons and keys', () => {
		const key = (name: string, target: Element = document.body, more: KeyboardEventInit = {}) =>
			target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...more }));
		const isOpen = () => document.querySelector('.menuPanel')?.classList.contains('open');
		// The buttons and the menu are made once, and stay on the page through every game
		let parts: Element[] = [];

		beforeEach(() => {
			vi.spyOn(MagicGraphics, 'close').mockReturnValue(false);
			document.getElementById('hud')?.append(...parts);
			System.init();
			parts = [...document.querySelectorAll('.menuShade, .menuPanel, .systemButtons, .pauseScreen')];
			told.length = 0;
		});

		it('holds the game while the menu is open', () => {
			press(document.querySelector('.menuButton') as Element);
			expect(isOpen()).toBe(true);
			press(document.querySelector('.menuClose') as Element);
			key('m');
			expect(isOpen()).toBe(true);
			key('Escape');
			expect(isOpen()).toBe(false);
			expect(told).toEqual(['hold', 'letGo', 'hold', 'letGo']);
			// Another game, and the menu is away
			key('m');
			System.init();
			expect(isOpen()).toBe(false);
		});

		it('pauses the game and carries on with it, by button, by key, or by a press anywhere', () => {
			press(document.querySelector('.pauseButton') as Element);
			press(document.querySelector('.pauseScreen') as Element);
			key('p');
			key(' ');
			key('Escape');
			// Paused, there is no menu
			key('m');
			expect(isOpen()).toBe(false);
			key('Escape');
			expect(told).toEqual(['pause', 'unpause', 'pause', 'unpause', 'pause', 'unpause']);
		});

		it('leaves other keys alone: typed letters, held keys, the browser’s own, and all of them on the title', () => {
			const box = document.body.appendChild(document.createElement('textarea'));
			key('p', box);
			key('p', document.body, { ctrlKey: true });
			key('p', document.body, { repeat: true });
			// The space bar presses a button it is on
			key(' ', document.querySelector('.menuButton') as Element);
			document.body.classList.add('titleScreen');
			key('p');
			key('Escape');
			key('m');
			expect(told).toEqual([]);
			document.body.classList.remove('titleScreen');
			// A volume slider takes only the arrows
			const slider = document.body.appendChild(Object.assign(document.createElement('input'), { type: 'range' }));
			key('p', slider);
			expect(told).toEqual(['pause']);
		});

		it('closes a record with Esc, and the spells before anything else', () => {
			const closed: string[] = [];
			const record = document.createElement('div');
			record.className = 'records';
			record.innerHTML = '<div class="recordsClose"></div>';
			record.firstElementChild?.addEventListener('click', () => closed.push('record'));
			document.getElementById('hud')?.append(record);
			vi.mocked(MagicGraphics.close).mockReturnValueOnce(true);
			key('Escape');
			expect(closed).toEqual([]);
			key('Escape');
			expect(closed).toEqual(['record']);
			expect(told).toEqual([]);
		});

		it('warns before going back to the title, that a daily challenge is not kept', () => {
			const home = document.querySelector('.homeMenu') as HTMLElement;
			press(home.children[0]);
			expect(home.querySelector('.homeAsk')?.textContent).toBe(texts.get('HOME_ASK'));
			System.closeMenu();
			press(document.querySelector('.menuButton') as Element);
			// The menu put away takes the question back
			System.closeMenu();
			expect(home.querySelector('.homeAsk')).toBeNull();
			Object.assign(GameState, { daily: { day: '2026-12-29', startDay: 4 } });
			press(home.children[0]);
			expect(home.querySelector('.homeAsk')?.textContent).toBe(texts.get('HOME_ASK_DAILY'));
		});
	});
});
