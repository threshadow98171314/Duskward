// The colourblind patterns, a setting: each kind of material gets marks of its own
// over its colour, so that the kinds tell apart without telling the colours apart.
// A pattern is a small tile of pixels, repeated; its marks are dark over a light
// colour and light over a dark one.

import type { Pen } from './sketch.ts';

// The tiles, each row of pixels a string: '#' a mark, '.' clear
export const PATTERNS: Record<string, string[]> = {
	// Upright stripes, like the grain of wood
	wood: ['#..'],
	// Dots
	stone: ['...', '.#.', '...'],
	// Stripes rising to the right, like courses of brick
	clay: ['..#', '.#.', '#..'],
	// Flat stripes, like a weave
	cloth: ['#', '.', '.'],
	// Small crosses, like sparks
	lantern: ['.#..', '###.', '.#..', '....'],
	// Stripes falling to the right
	grain: ['#..', '.#.', '..#'],
};

// The marks are kept on patches this large, on which every pattern comes out even
const PATCH = 60;

export const DARK_INK = 'rgba(0, 0, 0, 0.5)';
export const LIGHT_INK = 'rgba(255, 255, 255, 0.6)';

// The marks for a colour, as '#rrggbb': dark ones over a light colour, light ones over a dark one
export function inkFor(colour: string): string {
	const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(colour);
	if (hex === null) {
		return DARK_INK;
	}
	const [r, g, b] = hex.slice(1).map((part) => parseInt(part, 16));
	return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.55 ? DARK_INK : LIGHT_INK;
}

const patches = new Map<string, HTMLCanvasElement | null>();

// A kind's marks in an ink, on a patch made once; null for a kind without any, or
// where the page has no canvas to make it on
function patchOf(kind: string, ink: string): HTMLCanvasElement | null {
	const name = kind + ' ' + ink;
	let patch = patches.get(name);
	if (patch === undefined) {
		const rows = PATTERNS[kind];
		patch = rows === undefined || typeof document === 'undefined' ? null : document.createElement('canvas');
		if (patch !== null) {
			patch.width = patch.height = PATCH;
			const ctx = patch.getContext('2d');
			if (ctx === null) {
				patch = null;
			} else {
				ctx.fillStyle = ink;
				for (let y = 0; y < PATCH; y++) {
					const row = rows[y % rows.length];
					for (let x = 0; x < PATCH; x++) {
						if (row[x % row.length] === '#') {
							ctx.fillRect(x, y, 1, 1);
						}
					}
				}
			}
		}
		patches.set(name, patch);
	}
	return patch;
}

// Covers a box with a kind's marks, in an ink (see inkFor). They are cut from patches
// lying side by side from the corner of the canvas, so that the marks stay where they
// are while the box grows over them.
export function drawPattern(pen: Pen, kind: string, ink: string, left: number, top: number, width: number, height: number): void {
	const patch = width > 0 && height > 0 ? patchOf(kind, ink) : null;
	if (patch === null) {
		return;
	}
	const right = left + width, bottom = top + height;
	for (let y = Math.floor(top / PATCH) * PATCH; y < bottom; y += PATCH) {
		for (let x = Math.floor(left / PATCH) * PATCH; x < right; x += PATCH) {
			const l = Math.max(left, x), t = Math.max(top, y);
			const w = Math.min(right, x + PATCH) - l, h = Math.min(bottom, y + PATCH) - t;
			pen.drawImage(patch, l - x, t - y, w, h, l, t, w, h);
		}
	}
}
