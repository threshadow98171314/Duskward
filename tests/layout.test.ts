import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import EventManager from '../src/app/eventmanager.js';
import BoardGraphics from '../src/app/graphics/gameboard.js';
import Graphics from '../src/app/graphics/graphics.js';
import { fakeCanvases } from './canvases.ts';

// The layout pass, in windows as large as each test says. Nothing is laid out here: what
// is checked is what the pass writes on the page, and the sizes it gives the canvases.
describe('laying out the window', () => {
	const page = { width: 0, height: 0 };
	const WINDOWS = [[1366, 641], [1920, 1080], [1024, 500], [375, 812], [768, 1024], [932, 430], [812, 375], [740, 304], [568, 320], [480, 320]];
	// Phones and tablets with a notch, round corners and a bar at the foot: the size of the
	// window, and what those take up at its left, right, top and bottom. The first six are
	// phones held sideways, with the board as close to the world as it gets.
	const NOTCHED = [
		[812, 375, 44, 44, 0, 21], [844, 390, 47, 47, 0, 21], [852, 393, 59, 59, 0, 21], [956, 440, 62, 62, 20, 20], [915, 412, 38, 0, 0, 0],
		[915, 412, 0, 38, 0, 0], [800, 300, 34, 0, 0, 24], [390, 797, 0, 0, 0, 34], [390, 844, 0, 0, 47, 34], [1180, 820, 0, 0, 24, 20],
	];

	beforeAll(() => {
		fakeCanvases();
		document.head.innerHTML = '<style>.world { width: 484px; height: 160px; }</style>';
		document.body.innerHTML = '<div id="gameContainer"></div><div id="hud"></div>';
		vi.spyOn(document.documentElement, 'clientWidth', 'get').mockImplementation(() => page.width);
		vi.spyOn(document.documentElement, 'clientHeight', 'get').mockImplementation(() => page.height);
		EventManager.init();
		BoardGraphics.init();
	});

	afterAll(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
		document.head.innerHTML = '';
		document.body.className = '';
		document.documentElement.removeAttribute('style');
	});

	const resize = (width: number, height: number, ...taken: number[]) => {
		Object.assign(page, { width, height });
		['left', 'right', 'top', 'bottom'].forEach((side, i) => document.documentElement.style.setProperty('--safe-' + side, (taken[i] ?? 0) + 'px'));
	};
	const layOut = (width: number, height: number, ...taken: number[]) => {
		resize(width, height, ...taken);
		Graphics.layOut();
	};
	const marks = () => ['wide', 'tall', 'beside', 'broad', 'roomy', 'short'].filter((mark) => document.body.classList.contains(mark)).join(' ');
	const written = (name: string) => parseFloat(document.documentElement.style.getPropertyValue('--' + name));
	const canvas = (name: string) => document.querySelector(name) as HTMLCanvasElement;

	it('says where everything goes, and changes its mind as the window turns', () => {
		layOut(1366, 641);
		expect(marks()).toBe('wide roomy');
		layOut(375, 812);
		expect(marks()).toBe('tall');
		expect([written('zoom'), written('column')]).toEqual([1, 375]);
		expect(written('ground')).toBe(written('board-top'));
		layOut(812, 375);
		expect(marks()).toBe('tall beside broad');
		expect(written('zoom')).toBeGreaterThan(1.1);
		expect(written('column')).toBeLessThan(written('board-left'));
		layOut(1024, 500);
		expect(marks()).toBe('wide roomy short');
	});

	it('has the land reach every edge of the window, in a game and behind the title', () => {
		for (const title of [false, true]) {
			document.body.classList.toggle('titleScreen', title);
			for (const [width, height, atLeft = 0, atRight = 0, atTop = 0, atFoot = 0] of [...WINDOWS, ...NOTCHED]) {
				layOut(width, height, atLeft, atRight, atTop, atFoot);
				// Everything is placed in what is free of the window
				const scale = written('scale') * written('zoom'), left = atLeft + written('world-left');
				const horizon = atTop + (title ? written('horizon') : written('ground'));
				const sky = canvas('.skyCanvas').style, earth = canvas('.dayGround');
				// From the top left of the world, and from the middle of the ground
				const edges = {
					skyLeft: left + parseFloat(sky.marginLeft) * scale,
					skyRight: left + (parseFloat(sky.marginLeft) + parseFloat(sky.width)) * scale - width,
					skyTop: horizon + (parseFloat(sky.marginTop) - 160) * scale,
					earthLeft: left + (242 + parseFloat(earth.style.marginLeft)) * scale,
					earthRight: left + (242 + parseFloat(earth.style.marginLeft) + earth.width) * scale - width,
					earthFoot: atTop + written('ground') + earth.height * scale - height,
				};
				const at = [width, height, atLeft, atRight, atTop, atFoot] + (title ? ' on the title ' : ' in a game ') + JSON.stringify(edges);
				expect(Math.max(edges.skyLeft, edges.skyTop, edges.earthLeft), at).toBeLessThanOrEqual(0);
				expect(Math.min(edges.skyRight, edges.earthRight, edges.earthFoot), at).toBeGreaterThanOrEqual(0);
			}
		}
		document.body.classList.remove('titleScreen');
	});

	it('keeps all but the land clear of a phone’s notch, as in a window that ends where it begins', () => {
		// All that the pass says of a window, but for what its edges take up
		const said = () => {
			const root = document.documentElement.style;
			return [marks(), ...[...root].filter((name) => !name.startsWith('--safe-')).sort().map((name) => name + ' ' + root.getPropertyValue(name))];
		};
		for (const [width, height, left, right, top, bottom] of NOTCHED) {
			layOut(width, height, left, right, top, bottom);
			const behind = said();
			layOut(width - left - right, height - top - bottom);
			expect(behind, width + 'x' + height).toEqual(said());
		}
	});

	it('has the night and what goes on in the world end right at a board beside it', () => {
		for (const [width, height, atLeft = 0, ...others] of [[932, 430], [812, 375], [740, 304], [568, 320], ...NOTCHED.slice(0, 6)]) {
			layOut(width, height, atLeft, ...others);
			const scale = written('scale') * written('zoom'), at = [width, height, atLeft, ...others].join();
			for (const name of ['.darkCanvas', '.actorsCanvas', '.world > .effectsCanvas']) {
				const { marginLeft, width: across } = canvas(name).style;
				expect(written('world-left') + (parseFloat(marginLeft) + parseFloat(across)) * scale, name + ' at ' + at)
					.toBeCloseTo(written('board-left'));
			}
			// It goes on behind the board, to the land on the far side of it
			const far = canvas('.farNight').style;
			expect(written('world-left') + parseFloat(far.left) * scale, at).toBeCloseTo(written('board-left'));
			expect(atLeft + written('world-left') + (parseFloat(far.left) + parseFloat(far.width)) * scale, at).toBeGreaterThanOrEqual(width);
		}
		// With the world on top of the board, there is no far side
		for (const [width, height, ...taken] of [[1366, 641], [375, 812], [390, 797, 0, 0, 0, 34], [1180, 820, 0, 0, 24, 20]]) {
			layOut(width, height, ...taken);
			expect(canvas('.farNight').style.width, width + 'x' + height).toBe('0px');
		}
	});

	it('follows the window as it changes size, and a phone’s notch as it changes sides', () => {
		const told: (() => void)[] = [];
		vi.stubGlobal('ResizeObserver', class {
			constructor(private readonly tell: () => void) {}
			observe(box: Element) {
				if (box.classList.contains('windowEdge')) {
					told.push(this.tell);
				}
			}
			disconnect() {}
		});
		resize(1366, 641);
		Graphics.init({ silent: true });
		expect(marks()).toBe('wide roomy');
		resize(915, 412, 38);
		window.dispatchEvent(new Event('resize'));
		expect(marks()).toBe('tall beside broad');
		// How far the land goes on past the world, at its left and in all
		const land = () => [canvas('.skyCanvas').style.marginLeft, canvas('.skyCanvas').style.width].map(parseFloat);
		const [left, across] = land();
		resize(915, 412, 0, 38);
		expect(told).not.toHaveLength(0);
		told.forEach((tell) => tell());
		expect(land()[0]).toBeGreaterThan(left + 20);
		expect(Math.abs(land()[1] - across)).toBeLessThan(2);
	});
});
