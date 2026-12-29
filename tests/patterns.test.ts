import { afterEach, describe, expect, it, vi } from 'vitest';
import { DARK_INK, drawPattern, inkFor, LIGHT_INK, PATTERNS } from '../src/render/patterns.ts';
import { materialColour } from '../src/render/village.ts';
import { fakeCanvases, fakeContext } from './canvases.ts';

describe('the colourblind patterns', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
	});

	it('give every material a pattern of its own', () => {
		const kinds = ['grain', 'wood', 'stone', 'clay', 'cloth', 'lantern'];
		expect(Object.keys(PATTERNS).sort()).toEqual([...kinds].sort());
		const drawn = kinds.map((kind) => PATTERNS[kind].join('/'));
		expect(new Set(drawn).size).toBe(kinds.length);
		for (const kind of kinds) {
			const rows = PATTERNS[kind];
			expect(rows.every((row) => row.length === rows[0].length && /^[#.]+$/.test(row)), kind).toBe(true);
			expect(rows.join('').includes('#'), kind).toBe(true);
		}
	});

	it('mark a light colour dark and a dark one light, at every level a material reaches', () => {
		expect(inkFor('#ffe97f')).toBe(DARK_INK);
		expect(inkFor('#7c5840')).toBe(LIGHT_INK);
		expect(inkFor(materialColour('stone', 1))).toBe(DARK_INK);
		expect(inkFor(materialColour('stone', 7))).toBe(LIGHT_INK);
		expect(inkFor(materialColour('wood', 7))).toBe(DARK_INK);
		expect(inkFor('not a colour')).toBe(DARK_INK);
	});

	it('cover a box whole, and stay where they are while it grows', () => {
		fakeCanvases();
		// The pieces a box is covered with: how much of each, and where its patch would begin
		const pieces = (left: number, top: number, width: number, height: number) => {
			const { ctx, done } = fakeContext();
			drawPattern(ctx, 'stone', DARK_INK, left, top, width, height);
			// Never as a pattern of the canvas's own (see the stars in src/render/sky.ts)
			expect(done.every(([name]) => name === 'drawImage')).toBe(true);
			return done.map(([, , ...at]) => at as number[]).map(([sx, sy, sw, sh, x, y, w, h]) => {
				expect([sw, sh]).toEqual([w, h]);
				expect(Math.min(sx, sy)).toBeGreaterThanOrEqual(0);
				return { area: w * h, from: [x - sx, y - sy] };
			});
		};
		expect(pieces(15, 76, 10, 10)).toEqual([{ area: 100, from: [0, 60] }]);
		expect(pieces(15, 76, 4.5, 10)).toEqual([{ area: 45, from: [0, 60] }]);
		// Over the edges between patches
		const wide = pieces(50, 55, 80, 10);
		expect(wide.map(({ from }) => from)).toEqual([[0, 0], [60, 0], [120, 0], [0, 60], [60, 60], [120, 60]]);
		expect(wide.reduce((sum, { area }) => sum + area, 0)).toBe(800);
		expect(pieces(15, 76, 0, 10)).toEqual([]);
	});

	it('come out even at the edge of a patch', () => {
		// Patches are 60 by 60, and lie side by side
		for (const rows of Object.values(PATTERNS)) {
			expect([60 % rows.length, 60 % rows[0].length]).toEqual([0, 0]);
		}
	});
});
