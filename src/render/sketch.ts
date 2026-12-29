// What the board, the village, the figures and the dark of night are drawn with: the
// part of a canvas's context that they use. They draw every frame on a sketch, which
// only writes down what is drawn, and the canvas is left alone while that is what it
// already shows (Surface.show). Nothing has to keep track of what changes the picture
// this way, and most of the time nothing has: drawing it all again whenever the
// screen refreshes kept the graphics card busy with a board that stood still.

const METHODS = [
	'save', 'restore', 'translate', 'scale', 'rotate', 'transform',
	'beginPath', 'closePath', 'moveTo', 'lineTo', 'arc', 'arcTo', 'ellipse', 'rect',
	'fill', 'stroke', 'clip', 'fillRect', 'fillText', 'drawImage',
] as const;

const SETTINGS = [
	'globalAlpha', 'globalCompositeOperation', 'imageSmoothingEnabled', 'fillStyle', 'strokeStyle', 'lineWidth',
	'shadowColor', 'shadowBlur', 'font', 'textAlign', 'textBaseline',
] as const;

const GRADIENTS = ['createLinearGradient', 'createRadialGradient'] as const;

// The settings are only ever set: a sketch cannot tell what they are
export type Pen = Pick<CanvasRenderingContext2D, typeof METHODS[number] | typeof SETTINGS[number] | typeof GRADIENTS[number]>;

// Lights that swell, fade or flicker go by the time in steps this long, too short to
// see, so as not to have a whole canvas drawn anew each time the screen refreshes
const STEP_MS = 1000 / 30;

export function inSteps(now: number): number {
	return Math.floor(now / STEP_MS) * STEP_MS;
}

// A gradient, written down: its kind, from where to where, and its colours along the way
class Gradient {
	private readonly stops: (number | string)[] = [];

	constructor(private readonly kind: typeof GRADIENTS[number], private readonly ends: number[]) {}

	addColorStop(at: number, colour: string): void {
		this.stops.push(at, colour);
	}

	sameAs(other: unknown): boolean {
		return other instanceof Gradient && this.kind === other.kind && same(this.ends, other.ends) && same(this.stops, other.stops);
	}

	on(ctx: CanvasRenderingContext2D): CanvasGradient {
		const gradient = (ctx[this.kind] as (...ends: number[]) => CanvasGradient)(...this.ends);
		for (let i = 0; i < this.stops.length; i += 2) {
			gradient.addColorStop(this.stops[i] as number, this.stops[i + 1] as string);
		}
		return gradient;
	}
}

function same(some: unknown[], others: unknown[]): boolean {
	return some.length === others.length
		&& some.every((one, i) => one === others[i] || (one instanceof Gradient && one.sameAs(others[i])));
}

export class Sketch {
	// To draw on it with
	readonly pen: Pen;
	// Each thing done with the pen: its name, how many values it was given, and those
	private readonly steps: unknown[] = [];

	constructor() {
		const pen: Record<string, unknown> = {};
		for (const kind of GRADIENTS) {
			pen[kind] = (...ends: number[]) => new Gradient(kind, ends);
		}
		for (const name of METHODS) {
			pen[name] = (...given: unknown[]) => {
				this.steps.push(name, given.length, ...given);
			};
		}
		for (const name of SETTINGS) {
			Object.defineProperty(pen, name, {
				set: (value: unknown) => {
					this.steps.push(name, 1, value);
				},
			});
		}
		this.pen = pen as unknown as Pen;
	}

	clear(): void {
		this.steps.length = 0;
	}

	sameAs(other: Sketch): boolean {
		return same(this.steps, other.steps);
	}

	// Does on a canvas all that was done on the sketch
	drawOn(ctx: CanvasRenderingContext2D): void {
		const canvas = ctx as unknown as Record<string, unknown>;
		for (let i = 0; i < this.steps.length;) {
			const name = this.steps[i] as string, count = this.steps[i + 1] as number;
			const given = this.steps.slice(i + 2, i + 2 + count);
			if (typeof canvas[name] === 'function') {
				(canvas[name] as (...given: unknown[]) => void)(...given);
			} else {
				canvas[name] = given[0] instanceof Gradient ? given[0].on(ctx) : given[0];
			}
			i += 2 + count;
		}
	}
}
