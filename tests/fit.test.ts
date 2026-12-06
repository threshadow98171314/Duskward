import { describe, expect, it } from 'vitest';
import { fitGame, fitPortrait, fitScreen } from '../src/ui/fit.ts';

// How the game fits the window
describe('fitting the window', () => {
	it('keeps the title at its size until the window is too small', () => {
		expect(fitScreen(1280, 800)).toBe(1);
		expect(fitScreen(480, 800)).toBe(0.8);
		expect(fitScreen(1280, 520)).toBe(0.8);
	});

	it('keeps the game on a computer at its size until the window is too small, above the menu bar', () => {
		expect(fitGame(1920, 1080)).toBe(1);
		expect(fitGame(1280, 800)).toBeCloseTo(750 / 820);
		expect(fitGame(480, 1080)).toBe(0.8);
	});

	it('fills the width of a tall enough phone held upright, and sits in the middle of the screen above the menu bar', () => {
		const tall = fitPortrait(360, 900);
		expect(tall.scale).toBeCloseTo(360 / 510);
		expect(tall.top).toBe(29);
	});

	it('fits the height of a shorter phone instead, from the top of the screen', () => {
		expect(fitPortrait(375, 812)).toEqual({ scale: 762 / 1120, top: 0 });
		expect(fitPortrait(360, 640)).toEqual({ scale: 590 / 1120, top: 0 });
	});
});
