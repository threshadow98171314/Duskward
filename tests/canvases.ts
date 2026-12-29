// Canvases for the tests, which have none that can be drawn on: these only keep a
// list of what is done on them

import { vi } from 'vitest';

// Something done on a canvas: the name of the method or the setting, and what it was given
export type Done = [string, ...unknown[]];

const SETTINGS = ['globalAlpha', 'globalCompositeOperation', 'imageSmoothingEnabled', 'fillStyle', 'strokeStyle', 'lineWidth',
	'shadowColor', 'shadowBlur', 'font', 'textAlign', 'textBaseline'];

export function fakeContext(): { ctx: CanvasRenderingContext2D; done: Done[] } {
	const done: Done[] = [];
	const ctx = new Proxy({}, {
		get: (_, name: string) => SETTINGS.includes(name) ? undefined : (...given: unknown[]) => {
			done.push([name, ...given]);
			// A gradient keeps its colours
			const stops: unknown[][] = [];
			return name.startsWith('create') ? { stops, addColorStop: (...stop: unknown[]) => stops.push(stop) } : undefined;
		},
		set: (_, name: string, value: unknown) => {
			done.push([name, value]);
			return true;
		},
	});
	return { ctx: ctx as CanvasRenderingContext2D, done };
}

// From here on every canvas is one of these, and every picture has loaded. Returns
// what is done on each canvas, in the order they were first drawn on.
export function fakeCanvases(): Done[][] {
	const canvases: Done[][] = [];
	const contexts = new WeakMap<object, CanvasRenderingContext2D>();
	vi.stubGlobal('Image', class {
		src = '';
		complete = true;
		naturalWidth = 1;
	});
	vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function(this: HTMLCanvasElement) {
		if (!contexts.has(this)) {
			const { ctx, done } = fakeContext();
			contexts.set(this, ctx);
			canvases.push(done);
		}
		return contexts.get(this);
	} as never);
	return canvases;
}
