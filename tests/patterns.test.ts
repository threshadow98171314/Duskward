import { describe, expect, it } from 'vitest';
import { DARK_INK, inkFor, LIGHT_INK, PATTERNS } from '../src/render/patterns.ts';
import { materialColour } from '../src/render/village.ts';

describe('the colourblind patterns', () => {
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
});
