import { afterEach, describe, expect, it, vi } from 'vitest';
import { inSteps, Sketch, type Pen } from '../src/render/sketch.ts';
import { Surface } from '../src/render/surface.ts';
import { fakeCanvases, fakeContext } from './canvases.ts';

const image = {} as HTMLImageElement;

function sketchOf(draw: (pen: Pen) => void): Sketch {
	const sketch = new Sketch();
	draw(sketch.pen);
	return sketch;
}

// Light around a point, in a colour
const glow = (x: number, colour: string) => (pen: Pen) => {
	const light = pen.createRadialGradient(x, 0, 0, x, 0, 9);
	light.addColorStop(0, colour);
	light.addColorStop(1, 'black');
	pen.fillStyle = light;
	pen.fillRect(0, 0, 9, 9);
};

describe('a sketch', () => {
	it('does on a canvas all that was done on it, in the same order', () => {
		const { ctx, done } = fakeContext();
		const sketch = sketchOf((pen) => {
			pen.save();
			pen.globalAlpha = 0.5;
			pen.drawImage(image, 1, 2);
			pen.fillStyle = 'red';
			pen.fillRect(1, 2, 3, 4);
			pen.restore();
		});
		expect(done).toEqual([]);
		sketch.drawOn(ctx);
		expect(done).toEqual([['save'], ['globalAlpha', 0.5], ['drawImage', image, 1, 2], ['fillStyle', 'red'], ['fillRect', 1, 2, 3, 4], ['restore']]);
	});

	it('makes its gradients on the canvas, with their colours', () => {
		const { ctx, done } = fakeContext();
		sketchOf(glow(5, 'gold')).drawOn(ctx);
		expect(done[0]).toEqual(['createRadialGradient', 5, 0, 0, 5, 0, 9]);
		expect(done[1]).toEqual(['fillStyle', expect.objectContaining({ stops: [[0, 'gold'], [1, 'black']] })]);
	});

	it('is the same as another once the same is drawn on it', () => {
		const line = (to: number, by: (pen: Pen) => void = () => {}) => sketchOf((pen) => {
			pen.lineTo(to, 0);
			by(pen);
		});
		expect(line(5).sameAs(line(5))).toBe(true);
		expect(line(5).sameAs(line(6))).toBe(false);
		expect(line(5).sameAs(line(5, (pen) => pen.stroke()))).toBe(false);
		// Another picture of the same size
		const picture = (which: HTMLImageElement) => sketchOf((pen) => pen.drawImage(which, 0, 0));
		expect(picture(image).sameAs(picture(image))).toBe(true);
		expect(picture(image).sameAs(picture({} as HTMLImageElement))).toBe(false);
		// Gradients by where they are and by their colours, as each frame makes its own
		expect(sketchOf(glow(5, 'gold')).sameAs(sketchOf(glow(5, 'gold')))).toBe(true);
		expect(sketchOf(glow(5, 'gold')).sameAs(sketchOf(glow(6, 'gold')))).toBe(false);
		expect(sketchOf(glow(5, 'gold')).sameAs(sketchOf(glow(5, 'red')))).toBe(false);
		const sketch = line(6);
		sketch.clear();
		sketch.pen.lineTo(5, 0);
		expect(sketch.sameAs(line(5))).toBe(true);
	});

	it('goes by the time in steps for lights that flicker, thirty a second', () => {
		const times = Array.from({ length: 1000 }, (_, ms) => inSteps(ms));
		expect(new Set(times).size).toBe(30);
		times.forEach((time, ms) => {
			expect(time).toBeLessThanOrEqual(ms);
			expect(ms - time).toBeLessThan(34);
		});
	});
});

describe('a surface', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
	});

	function madeSurface() {
		const canvases = fakeCanvases();
		const made = new Surface(document.createElement('canvas'), 100, 50);
		// Whether showing this frame touches the canvas
		const touches = (now: number, x: number) => {
			canvases[0].length = 0;
			made.show(now, (pen) => pen.fillRect(x, 0, 1, 1));
			return canvases[0].length > 0;
		};
		return { surface: made, canvases, touches };
	}

	it('leaves the canvas alone while a frame looks like the one before', () => {
		const { touches, canvases } = madeSurface();
		expect(touches(0, 1)).toBe(true);
		expect(canvases[0].at(-1)).toEqual(['fillRect', 1, 0, 1, 1]);
		expect(touches(16, 1)).toBe(false);
		expect(touches(32, 2)).toBe(true);
		// It is wiped clean for each frame it does show
		expect(canvases[0].some(([name]) => name === 'clearRect')).toBe(true);
		expect(touches(48, 2)).toBe(false);
		// Back to a frame it showed before the last one
		expect(touches(64, 1)).toBe(true);
	});

	it('draws it anew once a second, and once the canvas has changed its size', () => {
		const { surface, touches } = madeSurface();
		expect(touches(0, 1)).toBe(true);
		expect(touches(999, 1)).toBe(false);
		expect(touches(1000, 1)).toBe(true);
		expect(touches(1016, 1)).toBe(false);
		surface.fit(3);
		expect(touches(1032, 1)).toBe(true);
		surface.fit(3);
		expect(touches(1048, 1)).toBe(false);
		surface.fit(3, { left: 0, right: 10, top: 0 });
		expect(touches(1064, 1)).toBe(true);
	});

	it('draws a picture for many places once, as sharply as it is itself', () => {
		const { surface, canvases } = madeSurface();
		let drawn = 0;
		const stamp = () => surface.stamp('tile', 10.3, 20, () => drawn++);
		surface.fit(3);
		const first = stamp();
		// Whole pixels, with the middle between two of them
		expect([first.image.width, first.image.height]).toEqual([32, 60]);
		expect(first.width).toBeCloseTo(32 / 3);
		expect(canvases[1][0]).toEqual(['setTransform', 3, 0, 0, 3, 16, 30]);
		expect(stamp()).toBe(first);
		expect(drawn).toBe(1);
		surface.fit(1);
		expect(stamp().image.width).toBe(12);
		expect(drawn).toBe(2);
	});

	it('draws nothing where there is no canvas to draw on', () => {
		const made = new Surface({ getContext: () => null } as unknown as HTMLCanvasElement, 100, 50);
		const draw = vi.fn();
		made.show(0, draw);
		expect(draw).not.toHaveBeenCalled();
	});
});
