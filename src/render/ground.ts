// The earth under the village, seen from the side: a line of grass along the top, and
// layers of soil below it, darker the deeper they go, with stones and roots in them.
// It fills the window below the horizon, behind the board and everything beside it.
// It is drawn once, by day and by night, in the game's own pixels, whenever the window
// changes; the page fades one into the other as night falls (see .ground in the style
// sheets). The same place in the earth always looks the same, however wide the window.

import { createRandom } from '../core/random.ts';

// The colours of the earth: the grass, the layers of soil from the top down, and what
// lies in them, lighter and darker than the soil around it
interface Look {
	grass: [string, string];
	soil: string[];
	light: string;
	dark: string;
	stone: [string, string];
}

const DAY: Look = {
	grass: ['#93a35a', '#6f7f48'],
	soil: ['#b98a5e', '#a97a55', '#97694d', '#845a46', '#714b40'],
	light: 'rgba(255, 226, 178, 0.22)',
	dark: 'rgba(66, 36, 36, 0.2)',
	stone: ['#b7a79c', '#7d6a66'],
};

const NIGHT: Look = {
	grass: ['#4a4470', '#38325a'],
	soil: ['#2f2749', '#292141', '#231c39', '#1e1832', '#19142b'],
	light: 'rgba(150, 134, 200, 0.12)',
	dark: 'rgba(4, 2, 12, 0.28)',
	stone: ['#4b436a', '#2b2445'],
};

// How deep the grass and each layer of soil go. A layer's lower edge is ragged: every
// step along it moves up or down by a step or two.
const GRASS = 5;
const LAYERS = [34, 78, 150, 260];
const STEP = 4;
const RAGGED = 5;
// Specks and stones are scattered one to a patch at most, this large
const PATCH = 14;
const STONES = 74;

// A number from 0 up to 1 that always comes out the same for the same place
function chance(x: number, y: number, salt: number): number {
	return createRandom((x * 73856093) ^ (y * 19349663) ^ (salt * 83492791)).next();
}

export class GroundView {
	constructor(private readonly day: HTMLCanvasElement, private readonly night: HTMLCanvasElement) {}

	// Fills this much of the window, measured from the middle of the village
	fit(width: number, height: number): void {
		for (const [canvas, look] of [[this.day, DAY], [this.night, NIGHT]] as const) {
			const across = 2 * Math.ceil(width / 2), down = Math.ceil(height);
			if (canvas.width === across && canvas.height === down) {
				continue;
			}
			canvas.width = across;
			canvas.height = down;
			canvas.style.width = across + 'px';
			canvas.style.height = down + 'px';
			const ctx = canvas.getContext('2d');
			if (ctx !== null) {
				ctx.translate(across / 2, 0);
				draw(ctx, across / 2, down, look);
			}
		}
	}
}

// Draws the earth from half the width to the left of the village's middle to half the
// width to its right
function draw(ctx: CanvasRenderingContext2D, half: number, height: number, look: Look): void {
	ctx.fillStyle = look.soil[look.soil.length - 1];
	ctx.fillRect(-half, 0, 2 * half, height);
	// From the deepest layer up, each over the one below it
	const first = Math.floor(-half / STEP), last = Math.ceil(half / STEP);
	for (let layer = LAYERS.length - 1; layer >= 0; layer--) {
		ctx.fillStyle = look.soil[layer];
		for (let step = first; step < last; step++) {
			// Two waves of different lengths, and a little chance, make the edge
			const wave = Math.sin(step / 9 + layer * 2.1) + Math.sin(step / 23 + layer);
			const rough = Math.floor(chance(step, layer, 1) * 3);
			ctx.fillRect(step * STEP, 0, STEP, LAYERS[layer] + Math.round(wave * RAGGED / 2) * 2 + rough * 2);
		}
	}
	scatter(half, height, PATCH, (x, y, roll, size) => {
		if (roll < 0.55) {
			ctx.fillStyle = roll < 0.25 ? look.light : look.dark;
			ctx.fillRect(x, y, size < 0.5 ? 2 : 4, 2);
		}
	});
	scatter(half, height, STONES, (x, y, roll, size) => {
		if (roll < 0.5) {
			const wide = 6 + Math.floor(size * 4) * 2;
			ctx.fillStyle = look.stone[1];
			ctx.fillRect(x, y + 2, wide, 4);
			ctx.fillRect(x + 2, y, wide - 4, 8);
			ctx.fillStyle = look.stone[0];
			ctx.fillRect(x + 2, y, wide - 4, 2);
			ctx.fillRect(x, y + 2, 2, 2);
		}
	});
	// The grass, with blades hanging over the soil here and there
	ctx.fillStyle = look.grass[1];
	ctx.fillRect(-half, 0, 2 * half, GRASS);
	for (let blade = Math.floor(-half / 3); blade < half / 3; blade++) {
		const roll = chance(blade, 0, 2);
		if (roll < 0.4) {
			ctx.fillRect(blade * 3, GRASS, 2, roll < 0.15 ? 4 : 2);
		}
	}
	ctx.fillStyle = look.grass[0];
	ctx.fillRect(-half, 0, 2 * half, 2);
}

// Goes over the earth below the grass a patch at a time, with a place in each patch
// and two numbers of its own
function scatter(half: number, height: number, patch: number,
	put: (x: number, y: number, roll: number, size: number) => void): void {
	for (let row = 0; row * patch < height; row++) {
		for (let column = Math.floor(-half / patch); column * patch < half; column++) {
			const x = column * patch + 2 * Math.floor(chance(column, row, patch) * patch / 2);
			const y = GRASS + 5 + row * patch + 2 * Math.floor(chance(column, row, patch + 1) * patch / 2);
			put(x, y, chance(column, row, patch + 2), chance(column, row, patch + 3));
		}
	}
}
