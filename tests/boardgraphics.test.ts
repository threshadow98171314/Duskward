import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EventManager from '../src/app/eventmanager.js';
import BoardGraphics from '../src/app/graphics/gameboard.js';
import Settings from '../src/app/settings.js';

// The board on screen, without a canvas to draw on: how long each animation makes the game wait
describe('the board on screen', () => {
	let speed: number;

	beforeEach(() => {
		document.body.innerHTML = '<div id="gameContainer"></div>';
		speed = 1;
		vi.spyOn(Settings, 'get').mockImplementation((key: string) => key === 'animationSpeed' ? speed : true);
		EventManager.init();
		BoardGraphics.init();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	const draw = (request: string, options: unknown) => BoardGraphics.handleDrawRequest(request, options) as number;
	// Eight columns of grain, each ending in the separator
	const FULL = ('gggggggg' + 'X').repeat(8);
	const swap = { pos1: { row: 0, col: 0 }, pos2: { row: 0, col: 1 } };
	const match = (chain: number, hurried = false) => ({ removed: [], added: [], chain, hurried, isNight: false, side: 'left' });

	it('takes as long as it always has at the usual speed, long chains faster as they go', () => {
		expect(draw('fill', FULL)).toBe(1800);
		expect(draw('swap', swap)).toBe(200);
		expect(draw('match', match(1))).toBe(400);
		expect(draw('match', match(7))).toBe(200);
		expect(draw('match', match(2, true))).toBe(100);
		expect(draw('clear', {})).toBe(300);
	});

	it('goes by faster or slower with the speed chosen', () => {
		speed = 2;
		expect(draw('fill', FULL)).toBe(900);
		expect(draw('swap', swap)).toBe(100);
		expect(draw('match', match(1))).toBe(200);
		expect(draw('match', match(7))).toBe(100);
		speed = 0.75;
		expect(draw('swap', swap)).toBeCloseTo(266.67);
		expect(draw('clear', {})).toBe(400);
	});
});
