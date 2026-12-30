// A canvas the game draws on, laid out in the game's own pixels. How many of the
// canvas's pixels go to each of those follows how large the game is shown
// (src/ui/fit.ts), so that it stays sharp on a large screen. A canvas can also show
// some of what lies around the part of the game it stands for: the sky goes on past
// the village to the edges of the window, at both sides and above. The sprite sheets
// are kept here too, for every canvas alike: the canvases are made anew with each
// game, and their pictures should be there from the first frame.

import { SHEETS } from '../content/sprites.ts';
import { Sketch, type Pen } from './sketch.ts';

// How far past its part of the game a canvas shows, in the game's own pixels
export interface Margins {
	left: number;
	right: number;
	top: number;
}

// At most this many of a canvas's pixels go to each of the game's
const MOST = 3;
// Shown only this much larger than its pixels, a picture looks no worse for it
const NEAR = 0.05;
// A picture that stays the same is still drawn again this often, as a browser may lose
// what a canvas shows (when the graphics card is taken away from it, for one)
const ANEW_MS = 1000;

// How many of a canvas's pixels should go to each of the game's, when the game is
// shown this large on a screen with this many pixels to each of the page's. Always a
// whole number, so that every pixel of the pictures comes out the same size; the
// browser shrinks the canvas the rest of the way.
export function sharpness(scale: number, density: number): number {
	return Math.min(MOST, Math.max(1, Math.ceil(scale * density - NEAR)));
}

const sheets: Record<string, HTMLImageElement> = {};

// A sprite sheet, loaded the first time it is asked for
function loadSheet(name: string | undefined): HTMLImageElement | undefined {
	if (name === undefined || SHEETS[name] === undefined || typeof Image === 'undefined') {
		return undefined;
	}
	if (sheets[name] === undefined) {
		sheets[name] = new Image();
		sheets[name].src = SHEETS[name].file;
	}
	return sheets[name];
}

// A sprite sheet once it has loaded, or null
export function readySheet(name: string | undefined): HTMLImageElement | null {
	const sheet = loadSheet(name);
	return sheet !== undefined && sheet.complete && sheet.naturalWidth > 0 ? sheet : null;
}

// A picture made once to be drawn many times, and its size in the game's own pixels
export interface Stamp {
	image: HTMLCanvasElement;
	width: number;
	height: number;
}

export class Surface {
	readonly ctx: CanvasRenderingContext2D | null;
	ratio = 0;
	margins: Margins = { left: 0, right: 0, top: 0 };

	// What the canvas shows, since when, and the frame being drawn
	private showing = new Sketch();
	private shownAt = -Infinity;
	private coming = new Sketch();
	private readonly stamps = new Map<string, Stamp>();

	constructor(private readonly canvas: HTMLCanvasElement, readonly width: number, readonly height: number) {
		this.ctx = canvas.getContext('2d');
		this.fit(Math.max(1, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1));
	}

	// Gives each of the game's pixels this many of the canvas's, and shows this much
	// around. A canvas made larger or smaller is blank until it is next drawn.
	fit(ratio: number, margins: Margins = this.margins): void {
		const { left: atLeft, right: atRight, top: above } = this.margins;
		if (ratio === this.ratio && margins.left === atLeft && margins.right === atRight && margins.top === above) {
			return;
		}
		if (ratio !== this.ratio) {
			this.stamps.clear();
		}
		this.ratio = ratio;
		this.margins = { ...margins };
		this.shownAt = -Infinity;
		if (this.ctx === null) {
			return;
		}
		const { left, top, width, height } = this.shown();
		this.canvas.width = Math.round(width * ratio);
		this.canvas.height = Math.round(height * ratio);
		this.canvas.style.width = width + 'px';
		this.canvas.style.height = height + 'px';
		this.canvas.style.marginLeft = left + 'px';
		this.canvas.style.marginTop = top + 'px';
	}

	// Asks for a sprite sheet, so that it is there by the time it is drawn
	sheet(name: string | undefined): void {
		if (this.ctx !== null) {
			loadSheet(name);
		}
	}

	// A sprite sheet once it has loaded, or null
	ready(name: string | undefined): HTMLImageElement | null {
		return this.ctx === null ? null : readySheet(name);
	}

	// All the canvas shows, measured from the top left of its part of the game
	shown(): { left: number; top: number; width: number; height: number } {
		const { left, right, top } = this.margins;
		return { left: -left, top: -top, width: this.width + left + right, height: this.height + top };
	}

	// The canvas wiped clean for the next frame, to be drawn on in the game's own
	// pixels; null where there is nothing to draw on
	next(): CanvasRenderingContext2D | null {
		const ctx = this.ctx;
		if (ctx !== null) {
			const { left, top, width, height } = this.shown();
			ctx.setTransform(this.ratio, 0, 0, this.ratio, -left * this.ratio, -top * this.ratio);
			ctx.clearRect(left, top, width, height);
			ctx.globalAlpha = 1;
			ctx.imageSmoothingEnabled = false;
		}
		return ctx;
	}

	// Shows the frame that the given function draws. It is drawn on a sketch first, and
	// the canvas is left as it is if that is what it shows already.
	show(now: number, draw: (pen: Pen) => void): void {
		if (this.ctx === null) {
			return;
		}
		this.coming.clear();
		draw(this.coming.pen);
		if (now - this.shownAt < ANEW_MS && this.coming.sameAs(this.showing)) {
			return;
		}
		this.coming.drawOn(this.next() as CanvasRenderingContext2D);
		[this.showing, this.coming] = [this.coming, this.showing];
		this.shownAt = now;
	}

	// A picture drawn the first time it is asked for, around its middle and as sharply as
	// the canvas, and kept under its name from then on
	stamp(name: string, width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): Stamp {
		let stamp = this.stamps.get(name);
		if (stamp === undefined) {
			const image = document.createElement('canvas');
			// An even number of pixels, so that its middle falls between two of them
			image.width = 2 * Math.ceil(width * this.ratio / 2);
			image.height = 2 * Math.ceil(height * this.ratio / 2);
			stamp = { image, width: image.width / this.ratio, height: image.height / this.ratio };
			this.stamps.set(name, stamp);
			const ctx = image.getContext('2d');
			if (ctx !== null) {
				ctx.setTransform(this.ratio, 0, 0, this.ratio, image.width / 2, image.height / 2);
				ctx.imageSmoothingEnabled = false;
				draw(ctx);
			}
		}
		return stamp;
	}
}
