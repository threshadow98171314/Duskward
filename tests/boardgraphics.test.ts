import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EventManager from '../src/app/eventmanager.js';
import GameBoard from '../src/app/gameboard.js';
import BoardGraphics from '../src/app/graphics/gameboard.js';
import Graphics from '../src/app/graphics/graphics.js';
import Hud from '../src/app/graphics/hud.js';
import Settings from '../src/app/settings.js';
import { RESOURCES } from '../src/content/resources.ts';

// The board on screen, without a canvas to draw on: how long each animation makes the game
// wait, and where what is gathered flies to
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

	it('sends what is gathered to where it goes on the screen, wherever the window has put the world', () => {
		const layer = document.createElement('div');
		vi.spyOn(Hud, 'flights').mockReturnValue(layer);
		vi.spyOn(Hud, 'placeOf').mockImplementation((name: string) => name === 'hearts' ? { x: 150, y: 160 } : null);
		vi.spyOn(GameBoard, 'shouldDrawResourceEffect').mockReturnValue(true);
		vi.spyOn(Graphics, 'worldWidth').mockReturnValue(484);
		const show = (part: Element, left: number, top: number, width: number, height: number) =>
			vi.spyOn(part, 'getBoundingClientRect').mockReturnValue({ left, top, width, height, bottom: top + height } as DOMRect);
		// Where a match sends it, from the top left of the board and in the board's own pixels
		const sent = (type: object, isNight: boolean, side = 'left') => {
			draw('match', { ...match(1), removed: [{ position: { row: 0, col: 0 }, type }], isNight, side });
			return (layer.lastElementChild as HTMLElement).style.transform.replace(/ scale.*/, '');
		};
		const { Wood, Grain } = RESOURCES;
		// The world at the left of the board, both at half their size
		show(BoardGraphics.el(), 300, 10, 244, 244);
		show(Graphics.world(), 20, 40, 242, 80);
		expect(sent(Wood, false)).toBe('translate3d(-530px, 200px, 0px)');
		expect(sent(Grain, true, 'left')).toBe('translate3d(-560px, 200px, 0px)');
		expect(sent(Grain, true, 'right')).toBe('translate3d(-76px, 200px, 0px)');
		expect(sent(Grain, false)).toBe('translate3d(-300px, 300px, 0px)');
		// The world on top of the board
		show(BoardGraphics.el(), 20, 120, 244, 244);
		expect(sent(Wood, false)).toBe('translate3d(30px, -20px, 0px)');
		// The shield is not in sight yet: to the hearts
		expect(sent(Wood, true)).toBe('translate3d(260px, 80px, 0px)');
	});
});
