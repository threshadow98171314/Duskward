import { afterEach, describe, expect, it, vi } from 'vitest';
import { BoardView } from '../src/render/board.ts';
import { fakeCanvases, type Done } from './canvases.ts';

// The view, without a canvas to draw on (as in these tests) and on a clock the test moves
function boardView() {
	const clock = { now: 0 };
	const canvas = { getContext: () => null, getBoundingClientRect: () => ({ left: 100, top: 50, width: 484, height: 484 }) };
	const view = new BoardView(canvas as unknown as HTMLCanvasElement, { rows: 8, columns: 8, cell: 60, pad: 2, scale: 1 },
		() => clock.now);
	return { view, clock };
}

describe('the board view', () => {
	it('draws a tile on its way to where it is headed', () => {
		const { view, clock } = boardView();
		const tile = view.add('grain', 3, 2, -5);
		view.slide(tile, 3, 2, 100, 200);
		expect(tile).toMatchObject({ row: 3, column: 2 });
		expect(view.positionOf(tile)).toEqual({ x: 2, y: -5 });
		clock.now = 200;
		expect(view.positionOf(tile)).toEqual({ x: 2, y: -1 });
		clock.now = 300;
		expect(view.positionOf(tile)).toEqual({ x: 2, y: 3 });
	});

	it('lets a tile fade away, then forgets it', () => {
		const { view, clock } = boardView();
		const tile = view.add('wood', 0, 0);
		view.fade(tile, 200);
		clock.now = 199;
		view.draw();
		expect(view.tiles).toContain(tile);
		clock.now = 200;
		view.draw();
		expect(view.tiles).not.toContain(tile);
	});

	it('flips the tiles over when night falls', () => {
		const { view, clock } = boardView();
		expect(view.side()).toEqual({ night: false, turn: 1 });
		view.setNight(true);
		clock.now = 125;
		expect(view.side().night).toBe(false);
		expect(view.side().turn).toBeCloseTo(Math.SQRT1_2);
		clock.now = 375;
		expect(view.side().night).toBe(true);
		clock.now = 500;
		expect(view.side()).toEqual({ night: true, turn: 1 });
		// Loading into the night needs no flip
		const { view: loaded } = boardView();
		loaded.setNight(true, false);
		expect(loaded.side()).toEqual({ night: true, turn: 1 });
	});

	it('draws each kind of tile for its side, its level and the dragon fight', () => {
		const { view } = boardView();
		expect(view.picture('stone', false)).toMatchObject({ sprite: { x: 52, y: 0 }, row: 0 });
		view.levels = { stone: 4, grain: 9 };
		expect(view.picture('stone', true)).toMatchObject({ sprite: { x: 52, y: 467 }, row: 3 });
		// No level beyond the pictures there are
		expect(view.picture('grain', false)?.row).toBe(3);
		view.dragonFight = true;
		expect(view.picture('grain', true)).toMatchObject({ sprite: { x: 0, y: 936 }, row: 0 });
		expect(view.picture('grain', false)?.sprite.y).toBe(0);
		expect(view.picture('stone', true)?.sprite.y).toBe(467);
	});

	it('nudges the two tiles of a move pointed out towards each other, twice, then rests', () => {
		const { view, clock } = boardView();
		const left = view.add('grain', 2, 3), right = view.add('wood', 2, 4), other = view.add('stone', 5, 5);
		view.hint({ row: 2, column: 3 }, { row: 2, column: 4 });
		expect(view.isHinted(left) && view.isHinted(right)).toBe(true);
		expect(view.isHinted(other)).toBe(false);
		// A quarter of the way into a nudge it is furthest out: 0.12 of a cell
		clock.now = 200;
		expect(view.nudgeOf(left).x).toBeCloseTo(0.12);
		expect(view.nudgeOf(right).x).toBeCloseTo(-0.12);
		expect(view.nudgeOf(left).y).toBe(0);
		expect(view.nudgeOf(other)).toEqual({ x: 0, y: 0 });
		clock.now = 400;
		expect(view.nudgeOf(left).x).toBeCloseTo(0);
		clock.now = 600;
		expect(view.nudgeOf(left).x).toBeCloseTo(0.12);
		// Then it rests until the next round
		clock.now = 1000;
		expect(view.nudgeOf(left).x).toBe(0);
		clock.now = 1800;
		expect(view.nudgeOf(left).x).toBeCloseTo(0.12);
		// A tile fading away is no longer part of it, and the hint can be taken away
		view.fade(right, 200);
		expect(view.isHinted(right)).toBe(false);
		view.hint(null);
		expect(view.nudgeOf(left)).toEqual({ x: 0, y: 0 });
	});

	it('says where a cell is on the screen', () => {
		const { view } = boardView();
		// The canvas is laid out at 484 pixels from (100, 50), just as large as it is drawn
		expect(view.clientRectOf({ row: 1, column: 2 })).toEqual({ left: 100 + 2 + 120, top: 50 + 2 + 60, width: 60, height: 60 });
	});

	it('finds the cell under the pointer', () => {
		const { view } = boardView();
		expect(view.cellAt(2, 2)).toEqual({ row: 0, column: 0 });
		expect(view.cellAt(61, 125)).toEqual({ row: 2, column: 0 });
		expect(view.cellAt(481, 481)).toEqual({ row: 7, column: 7 });
		expect(view.cellAt(1, 30)).toBeNull();
		expect(view.cellAt(483, 30)).toBeNull();
		expect(view.cellAtClient(100 + 62 + 30, 50 + 2 + 30)).toEqual({ row: 0, column: 1 });
	});
});

describe('the board as drawn', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
	});

	const KINDS = ['grain', 'wood', 'stone', 'clay'];

	// A full board on a canvas, at two of its pixels to each of the game's; frame()
	// draws it and says what was pasted on it, or null if it was left as it was
	function drawnBoard() {
		const canvases = fakeCanvases();
		const clock = { now: 5000 };
		const view = new BoardView(document.createElement('canvas'), { rows: 8, columns: 8, cell: 60, pad: 2, scale: 1 }, () => clock.now);
		view.fit(2);
		for (let i = 0; i < 64; i++) {
			view.add(KINDS[i % KINDS.length], Math.floor(i / 8), i % 8);
		}
		const pasted = (done: Done[]) => {
			let alpha = 1;
			return done.flatMap(([name, ...given]) => {
				if (name === 'globalAlpha') {
					alpha = given[0] as number;
				}
				return name === 'drawImage' ? [{ alpha, image: given[0], left: given[1] as number, top: given[2] as number, width: given[3] as number }] : [];
			});
		};
		const frame = () => {
			canvases[0].length = 0;
			view.draw();
			return canvases[0].length === 0 ? null : pasted(canvases[0]);
		};
		// Besides the board's own, there is a canvas for each picture it pastes
		return { view, clock, frame, pictures: () => canvases.length - 1 };
	}

	it('makes the picture of each kind and the border once, and pastes them on every tile', () => {
		const { frame, pictures } = drawnBoard();
		const first = frame();
		expect(first).toHaveLength(2 * 64);
		expect(new Set(first?.map(({ image }) => image)).size).toBe(KINDS.length + 1);
		expect(pictures()).toBe(KINDS.length + 1);
		// The first tile, and its border around it
		expect(first?.slice(0, 2)).toMatchObject([{ left: 6, top: 6, width: 52 }, { left: 4, top: 4, width: 56 }]);
	});

	it('is left alone while nothing changes, and drawn from the same pictures when something does', () => {
		const { view, clock, frame, pictures } = drawnBoard();
		frame();
		clock.now += 6;
		expect(frame()).toBeNull();
		view.slide(view.tiles[0], 3, 0, 0, 100);
		clock.now += 33;
		const moving = frame();
		expect(moving).toHaveLength(2 * 64);
		expect(moving?.[0].top).toBeGreaterThan(6);
		// On whole pixels of the canvas, to stay sharp on the way
		expect(moving?.every(({ left, top }) => Number.isInteger(2 * left) && Number.isInteger(2 * top))).toBe(true);
		clock.now += 200;
		expect(frame()?.[0].top).toBe(3 * 60 + 6);
		expect(frame()).toBeNull();
		expect(pictures()).toBe(KINDS.length + 1);
	});

	it('changes the border from the day’s to the night’s as the night falls', () => {
		const { view, clock, frame } = drawnBoard();
		const day = frame()?.[1].image;
		view.setNight(true);
		clock.now += 700;
		const falling = frame()?.slice(0, 3);
		expect(falling?.[1]).toMatchObject({ image: day, alpha: 1 });
		expect(falling?.[2].image).not.toBe(day);
		expect(falling?.[2].alpha).toBeCloseTo(0.5);
		clock.now += 700;
		const night = frame();
		expect(night).toHaveLength(2 * 64);
		expect(night?.[1]).toMatchObject({ image: falling?.[2].image, alpha: 1 });
	});

	it('is drawn thirty times a second for the light of a special tile, however often the screen refreshes', () => {
		const { view, clock, frame } = drawnBoard();
		frame();
		view.setEffect(view.tiles[20], 'lanternPower', true);
		let drawn = 0;
		for (let i = 0; i < 165; i++) {
			clock.now += 1000 / 165;
			drawn += frame() === null ? 0 : 1;
		}
		expect(drawn).toBeGreaterThan(20);
		expect(drawn).toBeLessThanOrEqual(31);
	});
});
