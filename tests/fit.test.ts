import { describe, expect, it } from 'vitest';
import { sharpness, Surface } from '../src/render/surface.ts';
import { DOCK_HEIGHT, fitTitle, fitWindow, WORLD_HEIGHT } from '../src/ui/fit.ts';

// The board with its frame: eight by eight on a computer; on a phone held upright,
// seven by eight larger tiles
const DESK = { width: 488, height: 488 };
const PHONE = { width: 498, height: 568 };
const fit = (width: number, height: number, board = DESK, dock?: number, density?: number) =>
	fitWindow({ width, height }, board, dock, density);

describe('fitting the window', () => {
	it('uses all the height of a wide window, however large, with the board in the middle', () => {
		for (const [width, height] of [[1280, 593], [1366, 641], [1536, 730], [1920, 1080], [2560, 1300]]) {
			const { wide, scale, board } = fit(width, height);
			expect(wide).toBe(true);
			// From the story's boxes at the top to a little below the board
			expect(scale).toBeCloseTo(height / (84 + 160 + 488 + 8));
			expect(board.left).toBeCloseTo((width - board.width) / 2, 0);
			expect(board.top + board.height).toBeLessThanOrEqual(height);
			expect(height - board.top - board.height).toBeLessThan(10 * scale);
			// The world and the story's boxes above it stay in the window
			expect(board.top - WORLD_HEIGHT * scale).toBeGreaterThan(80 * scale);
		}
	});

	it('leaves room for the panels at the sides, and for a record beside the board where the window is wide', () => {
		expect(fit(1536, 730)).toMatchObject({ panel: 264, roomy: true });
		expect(fit(1920, 1080)).toMatchObject({ panel: 264, roomy: true });
		const narrow = fit(1024, 768);
		expect(narrow.wide).toBe(true);
		expect(narrow.roomy).toBe(false);
		expect(narrow.panel).toBeGreaterThan(200);
	});

	it('puts the dock below the board in a tall window, which the board fills from side to side', () => {
		const phone = fit(375, 812, PHONE);
		expect(phone).toMatchObject({ wide: false, hud: 1, roomy: false });
		expect(phone.board.width).toBeGreaterThan(0.95 * 375);
		expect(phone.board.top + phone.board.height + DOCK_HEIGHT).toBeLessThanOrEqual(812);
		const tablet = fit(768, 1024);
		expect(tablet.wide).toBe(false);
		expect(tablet.board.width).toBeGreaterThan(0.7 * 768);
	});

	it('moves the board up into the sky for a dock grown past its rows, but keeps the world in the window', () => {
		const usual = fit(375, 812, PHONE), grown = fit(375, 812, PHONE, DOCK_HEIGHT + 40);
		expect(usual.board.top - grown.board.top).toBe(40);
		const huge = fit(375, 812, PHONE, 600);
		expect(Math.abs(huge.board.top - WORLD_HEIGHT * huge.scale)).toBeLessThan(1);
	});

	it('keeps the interface large enough to read around a small game, and lets it grow with a large one', () => {
		expect(fit(1536, 730).hud).toBe(1);
		expect(fit(1366, 641).hud).toBeCloseTo(641 / 740);
		expect(fit(812, 375).hud).toBe(0.85);
		expect(fit(1920, 1080).hud).toBeCloseTo(1080 / 740);
		expect(fit(7680, 4320).hud).toBe(2.5);
		// A narrow phone shrinks it to fit
		expect(fit(320, 568, PHONE).hud).toBeCloseTo(320 / 360);
	});

	it('starts the board on a whole pixel of the screen', () => {
		const { board } = fit(1537, 731, DESK, undefined, 1.25);
		for (const at of [board.left, board.top]) {
			expect(Math.abs(at * 1.25 - Math.round(at * 1.25))).toBeLessThan(1e-6);
		}
	});

	it('shows the title’s saves side by side, or one under another in a tall window, as large as they fit', () => {
		expect(fitTitle({ width: 1536, height: 730 })).toEqual({ wide: true, scale: 1.46 });
		expect(fitTitle({ width: 375, height: 812 })).toEqual({ wide: false, scale: 375 / 344 });
		expect(fitTitle({ width: 3840, height: 2160 }).scale).toBe(2.5);
	});
});

describe('a canvas the game draws on', () => {
	it('is as sharp as the screen, in whole pixels, up to a point', () => {
		expect(sharpness(0.986, 1)).toBe(1);
		// Hardly larger than its pixels
		expect(sharpness(1.04, 1)).toBe(1);
		expect(sharpness(0.986, 1.25)).toBe(2);
		expect(sharpness(0.3, 1)).toBe(1);
		expect(sharpness(3, 2)).toBe(3);
	});

	it('shows some of what lies around its part of the game, where the game measures from', () => {
		const drawn: number[][] = [];
		const ctx = { setTransform: (...to: number[]) => drawn.push(to), clearRect: (...area: number[]) => drawn.push(area) };
		const canvas = Object.assign(document.createElement('canvas'), { getContext: () => ctx });
		const surface = new Surface(canvas as unknown as HTMLCanvasElement, 400, 100);
		surface.fit(2, { side: 50, top: 30 });
		expect([canvas.width, canvas.height]).toEqual([1000, 260]);
		expect([canvas.style.width, canvas.style.height, canvas.style.marginLeft, canvas.style.marginTop])
			.toEqual(['500px', '130px', '-50px', '-30px']);
		expect(surface.shown()).toEqual({ left: -50, top: -30, width: 500, height: 130 });
		surface.next();
		expect(drawn).toEqual([[2, 0, 0, 2, 100, 60], [-50, -30, 500, 130]]);
	});
});
