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
	});

	const layOut = (width: number, height: number) => {
		Object.assign(page, { width, height });
		Graphics.layOut();
	};
	const marks = () => ['wide', 'tall', 'beside', 'roomy', 'short'].filter((mark) => document.body.classList.contains(mark)).join(' ');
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
		expect(marks()).toBe('tall beside');
		expect(written('zoom')).toBeGreaterThan(1.1);
		expect(written('column')).toBeLessThan(written('board-left'));
		layOut(1024, 500);
		expect(marks()).toBe('wide roomy short');
	});

	it('has the land reach every edge of the window, in a game and behind the title', () => {
		for (const title of [false, true]) {
			document.body.classList.toggle('titleScreen', title);
			for (const [width, height] of WINDOWS) {
				layOut(width, height);
				const scale = written('scale') * written('zoom'), left = written('world-left');
				const horizon = title ? written('horizon') : written('ground');
				const sky = canvas('.skyCanvas').style, earth = canvas('.dayGround');
				// From the top left of the world, and from the middle of the ground
				const edges = {
					skyLeft: left + parseFloat(sky.marginLeft) * scale,
					skyRight: left + (parseFloat(sky.marginLeft) + parseFloat(sky.width)) * scale - width,
					skyTop: horizon + (parseFloat(sky.marginTop) - 160) * scale,
					earthLeft: left + (242 + parseFloat(earth.style.marginLeft)) * scale,
					earthRight: left + (242 + parseFloat(earth.style.marginLeft) + earth.width) * scale - width,
					earthFoot: written('ground') + earth.height * scale - height,
				};
				const at = width + 'x' + height + (title ? ' on the title ' : ' in a game ') + JSON.stringify(edges);
				expect(Math.max(edges.skyLeft, edges.skyTop, edges.earthLeft), at).toBeLessThanOrEqual(0);
				expect(Math.min(edges.skyRight, edges.earthRight, edges.earthFoot), at).toBeGreaterThanOrEqual(0);
			}
		}
		document.body.classList.remove('titleScreen');
	});

	it('has the night and what goes on in the world end right at a board beside it', () => {
		for (const [width, height] of [[932, 430], [812, 375], [740, 304], [568, 320]]) {
			layOut(width, height);
			const scale = written('scale') * written('zoom');
			for (const name of ['.darkCanvas', '.actorsCanvas', '.world > .effectsCanvas']) {
				const { marginLeft, width: across } = canvas(name).style;
				expect(written('world-left') + (parseFloat(marginLeft) + parseFloat(across)) * scale, name + ' at ' + width + 'x' + height)
					.toBeCloseTo(written('board-left'));
			}
		}
	});
});
