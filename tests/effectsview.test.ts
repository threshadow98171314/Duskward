import { afterEach, describe, expect, it, vi } from 'vitest';
import { SPRITES } from '../src/content/sprites.ts';
import { DarknessView, NIGHT_SHADE } from '../src/render/darkness.ts';
import { EffectsView } from '../src/render/effects.ts';
import { fakeCanvases } from './canvases.ts';

const LAYOUT = { world: { width: 484, height: 110 }, board: { rows: 8, columns: 8, cell: 60, pad: 2 } };

// The effects, without canvases to draw on (as in these tests), on a clock the test moves
function effectsView() {
	const clock = { now: 0 };
	const canvas = { getContext: () => null } as unknown as HTMLCanvasElement;
	const view = new EffectsView({ world: canvas, board: canvas }, LAYOUT, () => clock.now, () => 1);
	return { view, clock };
}

describe('the effects', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
	});

	it('play out over their own time, then are forgotten', () => {
		const { view, clock } = effectsView();
		view.lanternBurst(3, 5);
		view.loot('dawnHeart', 200);
		expect(view.effects.map((effect) => effect.kind)).toEqual(['row', 'column', 'loot']);
		clock.now = 350;
		expect(view.progress(view.effects[0], clock.now)).toBeCloseTo(0.5);
		clock.now = 700;
		view.draw();
		expect(view.effects.map((effect) => effect.kind)).toEqual(['loot']);
		clock.now = 1500;
		view.draw();
		expect(view.effects).toEqual([]);
	});

	it('send rays for as long as each is told, and drops of shadow for their own time', () => {
		const { view, clock } = effectsView();
		view.ray('black', { x: 242, y: 38 }, { x: 100, y: 96 }, 300);
		view.ray('lantern', { x: 242, y: 38 }, { x: 250, y: 110 }, 400);
		view.shadowRain([228, 242, 256], 66);
		clock.now = 300;
		view.draw();
		expect(view.effects).toMatchObject([{ kind: 'ray', look: 'lantern' }, { kind: 'drops' }]);
		expect(view.progress(view.effects[0], clock.now)).toBeCloseTo(0.75);
		clock.now = 400;
		view.draw();
		expect(view.effects.map((effect) => effect.kind)).toEqual(['drops']);
		clock.now = 700;
		view.draw();
		expect(view.effects).toEqual([]);
	});

	it('flash and send things flying for as long as each is told', () => {
		const { view, clock } = effectsView();
		view.flash(100, 85, 5, 30, 400);
		view.bolt('fireball', { x: 400, y: 50 }, { x: 100, y: 85 }, 300);
		clock.now = 300;
		view.draw();
		expect(view.effects.map((effect) => effect.kind)).toEqual(['flash']);
		expect(view.progress(view.effects[0], clock.now)).toBeCloseTo(0.75);
		clock.now = 400;
		view.draw();
		expect(view.effects).toEqual([]);
	});

	it('shake the board hardest at first, and leave it still once it is over', () => {
		const { view, clock } = effectsView();
		const moves: [number, number][] = [];
		view.onShake = (dx, dy) => moves.push([dx, dy]);
		view.shake(4, 400);
		view.draw();
		clock.now = 200;
		view.draw();
		clock.now = 400;
		view.draw();
		view.draw();
		expect(moves).toEqual([[4, 4], [1, 1], [0, 0]]);
	});

	it('let a stronger shake take over a weaker one, but not the other way round', () => {
		const { view, clock } = effectsView();
		view.shake(2, 400);
		view.shake(5, 400);
		expect(view.strengthAt(0)).toBe(5);
		clock.now = 100;
		view.shake(1, 400);
		expect(view.strengthAt(100)).toBeCloseTo(5 * 0.75 * 0.75);
	});

	it('throw particles that fly, fall and fade, and keep only so many', () => {
		const { view, clock } = effectsView();
		// With the test's random numbers, a spray leaning all up flies straight sideways at full speed
		view.spray('world', 100, 50, 'red', { count: 1, speed: 100, life: 1000, gravity: 200, size: 2, upward: 1 });
		const [bit] = view.particles;
		clock.now = 500;
		expect(view.particleAt(bit, clock.now)).toEqual({ x: 150, y: 75, left: 0.5 });
		clock.now = 1000;
		view.draw();
		expect(view.particles).toEqual([]);
		view.spray('world', 0, 0, 'red', { count: 450, speed: 10, life: 1000, gravity: 0, size: 2, upward: 0 });
		expect(view.particles).toHaveLength(400);
	});

	it('send the bits of a cleared tile off from the middle of its cell', () => {
		const { view } = effectsView();
		view.tileBits(3, 5, 'wood', 4);
		expect(view.particles).toHaveLength(4);
		expect(view.particles[0]).toMatchObject({ over: 'board', x: 332, y: 212, colour: '#7c5840' });
	});

	it('go on over the world and over the board, each with a canvas that is left alone while nothing does', () => {
		const drawn = fakeCanvases();
		const clock = { now: 0 };
		const canvases = { world: document.createElement('canvas'), board: document.createElement('canvas') };
		const view = new EffectsView(canvases, LAYOUT, () => clock.now, () => 0.5);
		// Which of them the next frame touches, and which can be seen after it
		const frame = () => {
			drawn.forEach((done) => done.length = 0);
			view.draw();
			return { touched: drawn.map((done) => done.length > 0), seen: [canvases.world, canvases.board].map((canvas) => canvas.style.visibility === '') };
		};
		expect(frame()).toEqual({ touched: [true, true], seen: [false, false] });
		expect(frame()).toEqual({ touched: [false, false], seen: [false, false] });
		view.lanternBurst(1, 1);
		expect(frame()).toEqual({ touched: [false, true], seen: [false, true] });
		view.sparks(100);
		expect(frame()).toEqual({ touched: [true, true], seen: [true, true] });
		// Wiped clean once more after the last of it
		clock.now = 5000;
		expect(frame()).toEqual({ touched: [true, true], seen: [false, false] });
		expect(frame()).toEqual({ touched: [false, false], seen: [false, false] });
		// A canvas made larger or smaller has to be drawn again
		view.fit('board', 2, { left: 45, right: 45, top: 0 });
		expect(frame().touched).toEqual([false, true]);
	});

	it('find the icon of each item by its name', () => {
		expect(SPRITES.items.names?.indexOf('healthPotion')).toBe(0);
		expect(SPRITES.items.names?.indexOf('dawnHeart')).toBe(6);
	});
});

describe('the dark of night', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
	});

	function darkness() {
		const clock = { now: 0 };
		const canvas = { getContext: () => null };
		return { clock, view: new DarknessView(canvas as unknown as HTMLCanvasElement, { width: 484, height: 110 }, () => clock.now) };
	}

	it('falls over the ground, lit by the keeper’s lantern and the village’s windows', () => {
		const { view, clock } = darkness();
		view.setNight(true);
		clock.now = 700;
		expect(view.nightness()).toBeCloseTo(0.5);
		view.windows = [30, 150];
		expect(view.lights(clock.now)).toEqual([{ x: 30, y: 96, reach: 26 }, { x: 150, y: 96, reach: 26 }]);
		view.keeper = 240;
		const lantern = view.lights(clock.now)[2];
		expect(lantern).toMatchObject({ x: 240, y: 90 });
		// The lantern flickers, but only a little
		expect(lantern.reach).toBeGreaterThan(72 * 0.9);
		expect(lantern.reach).toBeLessThan(72 * 1.1);
	});

	it('goes on past the village to each side, in whole pixels of its canvas', () => {
		fakeCanvases();
		const canvas = document.createElement('canvas');
		const view = new DarknessView(canvas, { width: 484, height: 110 }, () => 0);
		// Half as sharp as the game: a pixel for every two
		view.fit(1, 7);
		expect([canvas.width, canvas.style.marginLeft, canvas.style.width]).toEqual([246, '-2px', '492px']);
	});

	it('is as dark on the page, where the canvas does not go', () => {
		const canvases = fakeCanvases();
		const view = new DarknessView(document.createElement('canvas'), { width: 484, height: 110 }, () => 0);
		view.setNight(true, false);
		view.draw();
		const shade = canvases[0].map(([, value]) => value as { stops?: [number, string][] }).find((value) => value?.stops)?.stops;
		expect(shade).toHaveLength(2);
		const [[from, clear], [to, dark]] = shade ?? [];
		expect(NIGHT_SHADE).toBe(`linear-gradient(${clear} ${from * 100}%, ${dark})`);
		expect(to).toBe(1);
	});

	it('is there at once in a game loaded at night, and catches up with the page before each frame', () => {
		const { view } = darkness();
		view.setNight(true, false);
		expect(view.nightness()).toBe(1);
		view.beforeDraw = () => view.setNight(false, false);
		view.draw();
		expect(view.nightness()).toBe(0);
	});

	it('is drawn as its lights flicker, thirty times a second, and not at all by day', () => {
		const canvases = fakeCanvases();
		const clock = { now: 5000 };
		const view = new DarknessView(document.createElement('canvas'), { width: 484, height: 110 }, () => clock.now);
		view.keeper = 240;
		// How many frames of a second touch the canvas, on a fast screen
		const second = () => Array.from({ length: 165 }).filter(() => {
			clock.now += 1000 / 165;
			canvases[0].length = 0;
			view.draw();
			return canvases[0].some(([name]) => name === 'fillRect');
		}).length;
		expect(second()).toBe(0);
		view.setNight(true, false);
		const frames = second();
		expect(frames).toBeGreaterThan(20);
		expect(frames).toBeLessThanOrEqual(31);
	});
});
