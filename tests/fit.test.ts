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
		expect(fit(1024, 500).hud).toBe(0.85);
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

	it('has the world on top of the board, from one side of it to the other', () => {
		for (const at of [fit(1366, 641), fit(1024, 500), fit(375, 812, PHONE), fit(480, 320)]) {
			const { board, world, scale } = at;
			expect(at.beside).toBe(false);
			expect(world).toMatchObject({ ground: board.top, scale });
			expect(world.left - board.left).toBeCloseTo(2 * scale);
			expect(board.left + board.width - world.left - world.width).toBeCloseTo(2 * scale);
		}
	});

	it('shows the title’s saves side by side, or one under another in a tall window, as large as they fit', () => {
		expect(fitTitle({ width: 1536, height: 730 })).toEqual({ wide: true, scale: 1.46 });
		expect(fitTitle({ width: 375, height: 812 })).toEqual({ wide: false, scale: 375 / 344 });
		expect(fitTitle({ width: 3840, height: 2160 }).scale).toBe(2.5);
	});
});

describe('fitting a phone held sideways', () => {
	// With and without the browser's own bars. Both boards, as the phone may have been
	// turned after the page was loaded.
	const sideways = [[932, 430], [812, 375], [812, 331], [740, 304], [667, 375], [640, 360], [568, 320]]
		.flatMap(([width, height]) => [DESK, PHONE].map((board) => ({ width, height, at: fit(width, height, board) })));

	it('has the board at the right, as tall as the window, and all the rest in a column beside it', () => {
		for (const { width, height, at } of sideways) {
			const { board, world, column, hud, scale } = at;
			expect(at).toMatchObject({ wide: false, beside: true, panel: 0, roomy: false });
			// The board, with its frame, fills the height unless the column needs the width
			expect(board.top).toBeGreaterThanOrEqual(0);
			expect(board.top + board.height).toBeLessThanOrEqual(height);
			expect(board.left + board.width).toBeLessThanOrEqual(width);
			expect(board.height + 8 * scale > height - 0.01 || column / hud < 360.01).toBe(true);
			// The dock has the width it needs, and the ground is right above it
			expect(column).toBeLessThan(board.left);
			expect(column / hud).toBeGreaterThan(359);
			expect(height - world.ground).toBeCloseTo((DOCK_HEIGHT + 8) * hud, 0);
			// The world is in the middle of its side, give or take one of its pixels, and ends
			// an even number of them from the board
			expect(world.left).toBeGreaterThan(-0.01);
			expect(Math.abs(world.left + world.width / 2 - board.left / 2)).toBeLessThan(1.01 * world.scale);
			const aside = (board.left - world.left - world.width) / world.scale / 2;
			expect(aside).toBeCloseTo(Math.round(aside));
		}
	});

	it('shows the tiles far larger than with the world on top of the board', () => {
		// From top to bottom, a tile would come out at 33 pixels
		expect(60 * fit(812, 375).scale).toBeGreaterThan(45);
		expect(70 * fit(812, 375, PHONE).scale).toBeGreaterThan(45);
	});

	it('shows the world as large as its column lets it be, clear of the card above it', () => {
		const phone = fit(812, 375);
		expect(phone.world.width).toBeCloseTo(phone.board.left);
		expect(phone.world.scale).toBeGreaterThan(phone.scale);
		const low = fit(740, 304);
		expect(low.world.width).toBeLessThan(low.column - 20);
		expect(low.world.ground - WORLD_HEIGHT * low.world.scale).toBeCloseTo(63 * low.hud);
	});

	it('moves the ground up for a dock grown past its rows, and leaves the board where it is', () => {
		const usual = fit(812, 375), grown = fit(812, 375, DESK, DOCK_HEIGHT + 17);
		expect(usual.world.ground - grown.world.ground).toBe(17);
		expect(grown.board).toEqual(usual.board);
	});

	it('has room for one more button in a column wide enough for it', () => {
		const broad = sideways.filter(({ at }) => at.broad).map(({ width, height }) => width + 'x' + height);
		expect(broad).toEqual(['932x430', '812x375', '812x331', '740x304'].flatMap((size) => [size, size]));
		// Other windows have it in their corner, or in the menu
		expect([fit(1920, 1080).broad, fit(375, 812, PHONE).broad]).toEqual([false, false]);
	});

	it('keeps the interface large enough to read', () => {
		expect(fit(812, 375).hud).toBe(1);
		expect(fit(667, 375).hud).toBeCloseTo(0.85);
		expect(fit(812, 331).hud).toBeCloseTo(331 / 360);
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
		surface.fit(2, { left: 50, right: 20, top: 30 });
		expect([canvas.width, canvas.height]).toEqual([940, 260]);
		expect([canvas.style.width, canvas.style.height, canvas.style.marginLeft, canvas.style.marginTop])
			.toEqual(['470px', '130px', '-50px', '-30px']);
		expect(surface.shown()).toEqual({ left: -50, top: -30, width: 470, height: 130 });
		surface.next();
		expect(drawn).toEqual([[2, 0, 0, 2, 100, 60], [-50, -30, 470, 130]]);
	});
});
