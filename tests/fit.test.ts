import { describe, expect, it } from 'vitest';
import { fitPortrait, fitScreen } from '../src/ui/fit.ts';

// How the game fits the window
describe('fitting the window', () => {
	it('keeps the title, and the game on a computer, at their size until the window is too small', () => {
		expect(fitScreen(1280, 800)).toBe(1);
		expect(fitScreen(480, 800)).toBe(0.8);
		expect(fitScreen(1280, 520)).toBe(0.8);
	});

	it('fills the width of a phone held upright, and sits in the middle of the screen above the menu bar', () => {
		const phone = fitPortrait(375, 812);
		expect(phone.scale).toBeCloseTo(375 / 510);
		expect(phone.top).toBe(50);
	});

	it('fits the height of a short phone instead, from the top of the screen', () => {
		const short = fitPortrait(360, 640);
		expect(short.scale).toBeCloseTo(590 / 900);
		expect(short.top).toBe(0);
	});
});
