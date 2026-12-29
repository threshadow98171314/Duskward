// The sky over the village, drawn on a canvas behind everything else in the world:
// its colours by day and by night, the stars, the glow of dusk, the sun or the
// moon (with the bite the Eclipse has taken out of the sun), clouds drifting across
// it, the distant mountains the sun sets behind and the nearer hills at their feet,
// and the lights the village keeps burning through the night. Night and dusk fade in
// and out; the game says where the sun or moon is headed. The sky, the clouds and the
// land go on past the village as far as the canvas shows (see ./surface.ts).

import { SPRITES } from '../content/sprites.ts';
import { Surface, type Margins } from './surface.ts';

export interface SkySize {
	width: number;
	height: number;
}

interface Motion {
	from: number;
	to: number;
	start: number;
	duration: number;
}

const FADE_MS = 1400;
// The clouds only drift and the village's lights only flicker, so a calm sky is drawn
// this often; every frame is drawn while the sun is on its way or night or dusk falls
const CALM_MS = 66;
const DAY_SKY = [188, 221, 233];
const NIGHT_SKY = [26, 20, 51];
// Higher up, above the village's part of the sky, its colour deepens, until this far
// up; and dusk colours the sky from this far up. Everything above the village is at
// a height of its own, so that nothing moves as the sky shows more or less of it.
const HIGH_DAY = 'rgba(104, 164, 204, 0.6)';
const HIGH_NIGHT = 'rgba(8, 6, 22, 0.6)';
const HEIGHTS = 260;
const DUSK_HEIGHTS = 220;
// The bite out of the sun: a disc of the Eclipse's black creeping across its face
const BITE_RADIUS = 11;
// The village's lights: a small window and its glow, a little above the ground
const LIGHT_SIZE = 4;
const LIGHT_HEIGHT = 12;
const FLICKER_MS = 2800;
const FLICKER_SPREAD_MS = 700;
// The clouds: which picture, how high, how fast they drift (px/s) and where they start;
// the higher ones, further off, drift slower
const CLOUDS = [
	{ frame: 2, y: 6, speed: 3, from: 60 },
	{ frame: 0, y: 14, speed: 4.5, from: 300 },
	{ frame: 1, y: 24, speed: 6, from: 170 },
	{ frame: 0, y: 34, speed: 8, from: 420 },
];
// The clouds' heights are for a sky this tall; a taller one spreads them out
const CLOUDS_SKY = 110;
// A sky wider than the village's part has the same clouds again, this far along and
// up or down; and there are more of them this far above it, the furthest off
const CLOUDS_ALONG = 437;
const CLOUDS_UP = [0, -4, 5, -7];
const HIGH_CLOUDS = [
	{ frame: 0, up: 44, speed: 2.6, from: 20 },
	{ frame: 2, up: 104, speed: 2, from: 210 },
	{ frame: 1, up: 178, speed: 1.6, from: 90 },
	{ frame: 2, up: 262, speed: 1.2, from: 330 },
];

// By night the clouds all but fade
const NIGHT_CLOUDS = 0.35;
// The ridges along the bottom of the sky, far to near
const RIDGES = ['mountains', 'hills'];

function clamp(t: number): number {
	return Math.min(1, Math.max(0, t));
}

function at(motion: Motion, now: number): number {
	const t = motion.duration <= 0 ? (now >= motion.start ? 1 : 0) : clamp((now - motion.start) / motion.duration);
	return motion.from + (motion.to - motion.from) * t;
}

function mix(a: number[], b: number[], t: number): string {
	return 'rgb(' + a.map((value, i) => Math.round(value + (b[i] - value) * t)).join(', ') + ')';
}

export class SkyView {
	// Called before every frame, to catch up with the page
	beforeDraw: (() => void) | null = null;

	private readonly surface: Surface;
	private night = false;
	private nightSince = -Infinity;
	private dusk = false;
	private duskSince = -Infinity;
	private sunX: Motion;
	private sunY: Motion;
	private face = 0;
	private frameNumber = 0;
	private shown = false;
	private bite = 0;
	private lights: number[] = [];
	// The ridges, tiled across the sky by day and darkened for the night
	private strips: Record<string, { left: number; day: CanvasImageSource; night: CanvasImageSource }> = {};
	private frame = 0;
	private drawnAt = -Infinity;

	constructor(
		canvas: HTMLCanvasElement,
		readonly size: SkySize,
		private readonly now: () => number = () => performance.now(),
	) {
		this.surface = new Surface(canvas, size.width, size.height);
		// Below the horizon until it rises
		const sunWidth = SPRITES.sun?.width ?? 30;
		this.sunX = { from: sunWidth / 2, to: sunWidth / 2, start: 0, duration: 0 };
		this.sunY = { from: size.height + 10, to: size.height + 10, start: 0, duration: 0 };
		if (this.surface.ctx !== null) {
			for (const name of ['sun', 'stars', 'clouds', ...RIDGES]) {
				this.surface.sheet(SPRITES[name]?.sheet);
			}
		}
	}

	// How sharply the sky is drawn, and how far it goes on past the village's part of it
	fit(ratio: number, margins: Margins): void {
		this.surface.fit(ratio, margins);
		this.strips = {};
		this.drawnAt = -Infinity;
	}

	setNight(night: boolean, fade = true): void {
		if (night !== this.night) {
			this.night = night;
			this.nightSince = fade ? this.now() : -Infinity;
		}
	}

	setDusk(dusk: boolean, fade = true): void {
		if (dusk !== this.dusk) {
			this.dusk = dusk;
			this.duskSince = fade ? this.now() : -Infinity;
		}
	}

	// Sends the sun (or moon) to a point: x is its middle, y its top; it takes a while, or none
	moveSun(x: number, y: number, duration: number): void {
		const now = this.now();
		this.sunX = { from: at(this.sunX, now), to: x, start: now, duration };
		this.sunY = { from: at(this.sunY, now), to: y, start: now, duration };
	}

	// Which face shows (0 the sun, 1 the moon) and its frame
	showSun(face: number, frame: number): void {
		if (face !== this.face || frame !== this.frameNumber || !this.shown) {
			this.drawnAt = -Infinity;
		}
		this.face = face;
		this.frameNumber = frame;
		this.shown = true;
	}

	// How much of the sun the Eclipse has eaten, from 0 to 1
	setBite(bite: number): void {
		this.bite = bite;
	}

	// Where the village's buildings stand, each keeping a light burning at night
	setLights(xs: number[]): void {
		this.lights = xs.slice();
	}

	// Where the village's lights burn
	lightsAt(): number[] {
		return this.lights.slice();
	}

	// Where a cloud is now: its left edge, wrapping round once it has drifted off the
	// sky. The clouds go on past the first ones for a sky wider than the village's part.
	cloudAt(index: number, now: number): { x: number; y: number } {
		const cloud = CLOUDS[index % CLOUDS.length], again = Math.floor(index / CLOUDS.length);
		const y = cloud.y + CLOUDS_UP[again % CLOUDS_UP.length];
		return { x: this.driftOf(cloud.from + again * CLOUDS_ALONG, cloud.speed, now), y: Math.round(y * this.size.height / CLOUDS_SKY) };
	}

	// How many clouds the sky has at the village's height
	cloudCount(): number {
		return CLOUDS.length * Math.ceil(this.surface.shown().width / this.size.width);
	}

	// Where a cloud that started somewhere has drifted to
	private driftOf(from: number, speed: number, now: number): number {
		const width = SPRITES.clouds?.width ?? 0;
		const { left, width: across } = this.surface.shown();
		const span = across + width;
		const along = ((from - left + width + speed * now / 1000) % span + span) % span;
		return along - width + left;
	}

	// How far night has fallen, and dusk: from 0 to 1
	nightness(): number {
		const t = clamp((this.now() - this.nightSince) / FADE_MS);
		return this.night ? t : 1 - t;
	}

	duskness(): number {
		const t = clamp((this.now() - this.duskSince) / FADE_MS);
		return this.dusk ? t : 1 - t;
	}

	// Whether a point in the sky falls on the sun or the moon
	sunAt(x: number, y: number): boolean {
		const sprite = SPRITES.sun;
		const sun = this.sun();
		return sprite !== undefined && sun.shown && Math.abs(x - sun.x) <= sprite.width / 2 && y >= sun.y && y < sun.y + sprite.height;
	}

	// Where the sun or moon is drawn now, and what of it
	sun(): { x: number; y: number; face: number; frame: number; bite: number; shown: boolean } {
		const now = this.now();
		return {
			x: at(this.sunX, now), y: at(this.sunY, now), face: this.face, frame: this.frameNumber,
			bite: this.face === 0 ? this.bite : 0, shown: this.shown,
		};
	}

	start(): void {
		this.stop();
		const step = () => {
			this.beforeDraw?.();
			if (this.due()) {
				this.draw();
			}
			this.frame = requestAnimationFrame(step);
		};
		this.frame = requestAnimationFrame(step);
	}

	// Whether the sky has changed enough since it was last drawn to be drawn again
	due(): boolean {
		const now = this.now();
		const moving = now < this.sunX.start + this.sunX.duration || now < this.sunY.start + this.sunY.duration;
		return moving || now - this.nightSince < FADE_MS || now - this.duskSince < FADE_MS || now - this.drawnAt >= CALM_MS;
	}

	stop(): void {
		cancelAnimationFrame(this.frame);
	}

	draw(): void {
		this.beforeDraw?.();
		const ctx = this.surface.next();
		if (ctx === null) {
			return;
		}
		const now = this.now();
		this.drawnAt = now;
		const sky = this.surface.shown();
		const night = this.nightness();

		// The sky, deeper the higher it goes, its glow towards the horizon, and the stars by night
		ctx.fillStyle = mix(DAY_SKY, NIGHT_SKY, night);
		ctx.fillRect(sky.left, sky.top, sky.width, sky.height);
		this.fillHeights(ctx, HIGH_DAY, 1 - night);
		this.fillHeights(ctx, HIGH_NIGHT, night);
		this.fillGlow(ctx, 0.3, 'rgba(255, 236, 205, 0.75)', 1 - night);
		this.drawStars(ctx, night);
		this.fillGlow(ctx, 0.4, 'rgba(74, 50, 110, 0.6)', night);

		// Dusk sets the sky on fire
		const dusk = this.duskness();
		if (dusk > 0) {
			const glow = ctx.createLinearGradient(0, -DUSK_HEIGHTS, 0, this.size.height);
			glow.addColorStop(0, '#6b4a8c');
			glow.addColorStop(0.45, '#c8607a');
			glow.addColorStop(0.8, '#f29a3a');
			glow.addColorStop(1, '#ffd27a');
			ctx.globalAlpha = 0.85 * dusk;
			ctx.fillStyle = glow;
			ctx.fillRect(sky.left, sky.top, sky.width, sky.height);
			ctx.globalAlpha = 1;
		}

		this.drawSun(ctx, now);
		this.drawClouds(ctx, now, night);
		for (const ridge of RIDGES) {
			this.drawRidge(ctx, ridge, night);
		}
		this.drawLights(ctx, now, night);
	}

	// The stars, one piece of the sky after another. Not as a pattern: once a canvas as
	// large as this has been filled with one, some browsers draw it without the graphics
	// card from then on, and the whole night at a tenth of the speed.
	private drawStars(ctx: CanvasRenderingContext2D, night: number): void {
		const piece = SPRITES.stars;
		const sheet = this.surface.ready(piece?.sheet);
		if (piece === undefined || sheet === null || night <= 0) {
			return;
		}
		const { left, top, width } = this.surface.shown();
		ctx.globalAlpha = night;
		for (let y = Math.floor(top / piece.height) * piece.height; y < this.size.height; y += piece.height) {
			for (let x = Math.floor(left / piece.width) * piece.width; x < left + width; x += piece.width) {
				ctx.drawImage(sheet, piece.x, piece.y, piece.width, piece.height, x, y, piece.width, piece.height);
			}
		}
		ctx.globalAlpha = 1;
	}

	// A glow rising from the horizon, from part of the way down the sky
	private fillGlow(ctx: CanvasRenderingContext2D, from: number, colour: string, alpha: number): void {
		if (alpha <= 0) {
			return;
		}
		const { left, width } = this.surface.shown();
		const glow = ctx.createLinearGradient(0, 0, 0, this.size.height);
		glow.addColorStop(from, colour.replace(/[\d.]+\)$/, '0)'));
		glow.addColorStop(1, colour);
		ctx.globalAlpha = alpha;
		ctx.fillStyle = glow;
		ctx.fillRect(left, 0, width, this.size.height);
		ctx.globalAlpha = 1;
	}

	// The colour of the heights, fading out where the village's part of the sky begins to glow
	private fillHeights(ctx: CanvasRenderingContext2D, colour: string, alpha: number): void {
		const { left, top, width } = this.surface.shown();
		if (alpha <= 0) {
			return;
		}
		const bottom = this.size.height * 0.4;
		const high = ctx.createLinearGradient(0, -HEIGHTS, 0, bottom);
		high.addColorStop(0, colour);
		high.addColorStop(1, colour.replace(/[\d.]+\)$/, '0)'));
		ctx.globalAlpha = alpha;
		ctx.fillStyle = high;
		ctx.fillRect(left, top, width, bottom - top);
		ctx.globalAlpha = 1;
	}

	private drawSun(ctx: CanvasRenderingContext2D, now: number): void {
		const sprite = SPRITES.sun;
		const sheet = this.surface.ready(sprite?.sheet);
		if (!this.shown || sprite === undefined || sheet === null) {
			return;
		}
		const x = at(this.sunX, now) - sprite.width / 2, y = at(this.sunY, now);
		const row = Math.min(this.face, sprite.rows - 1), frame = this.frameNumber % sprite.frames;
		ctx.drawImage(sheet, sprite.x + frame * sprite.width, sprite.y + row * sprite.height, sprite.width, sprite.height,
			x, y, sprite.width, sprite.height);
		if (this.face === 0 && this.bite > 0) {
			const cx = x + sprite.width / 2, cy = y + sprite.height / 2;
			ctx.save();
			ctx.beginPath();
			ctx.arc(cx, cy, BITE_RADIUS, 0, 2 * Math.PI);
			ctx.clip();
			const bx = cx + 2 * BITE_RADIUS * (1 - this.bite);
			ctx.fillStyle = '#2a1438';
			ctx.beginPath();
			ctx.arc(bx, cy, BITE_RADIUS - 0.5, 0, 2 * Math.PI);
			ctx.fill();
			ctx.fillStyle = '#07040d';
			ctx.beginPath();
			ctx.arc(bx, cy, BITE_RADIUS - 1.5, 0, 2 * Math.PI);
			ctx.fill();
			ctx.restore();
		}
	}

	private drawClouds(ctx: CanvasRenderingContext2D, now: number, night: number): void {
		const sprite = SPRITES.clouds;
		const sheet = this.surface.ready(sprite?.sheet);
		if (sprite === undefined || sheet === null) {
			return;
		}
		const draw = (frame: number, x: number, y: number) => {
			ctx.drawImage(sheet, sprite.x + frame * sprite.width, sprite.y, sprite.width, sprite.height,
				Math.round(x), y, sprite.width, sprite.height);
		};
		const shown = 1 - (1 - NIGHT_CLOUDS) * night;
		const { top, width } = this.surface.shown();
		ctx.globalAlpha = 0.7 * shown;
		for (const cloud of HIGH_CLOUDS.filter(({ up }) => sprite.height - up > top)) {
			for (let along = 0; along < width; along += this.size.width) {
				draw(cloud.frame, this.driftOf(cloud.from + along * 0.9, cloud.speed, now), -cloud.up);
			}
		}
		ctx.globalAlpha = shown;
		for (let i = 0; i < this.cloudCount(); i++) {
			const place = this.cloudAt(i, now);
			draw(CLOUDS[i % CLOUDS.length].frame, place.x, place.y);
		}
		ctx.globalAlpha = 1;
	}

	// A ridge along the bottom of the sky, darkening as night falls
	private drawRidge(ctx: CanvasRenderingContext2D, name: string, night: number): void {
		const strip = this.ridgeStrips(name);
		const sprite = SPRITES[name];
		if (strip === null || sprite === undefined) {
			return;
		}
		const top = this.size.height - sprite.height;
		if (night < 1) {
			ctx.drawImage(strip.day, strip.left, top);
		}
		if (night > 0) {
			ctx.globalAlpha = night;
			ctx.drawImage(strip.night, strip.left, top);
			ctx.globalAlpha = 1;
		}
	}

	private drawLights(ctx: CanvasRenderingContext2D, now: number, night: number): void {
		if (night <= 0) {
			return;
		}
		const top = this.size.height - LIGHT_HEIGHT - LIGHT_SIZE;
		this.lights.forEach((x, i) => {
			// Each flickers in its own time
			const t = ((now + i * FLICKER_SPREAD_MS) % (2 * FLICKER_MS)) / FLICKER_MS;
			const swing = t < 1 ? t : 2 - t;
			const flicker = 1 - 0.45 * (1 - Math.cos(Math.PI * swing)) / 2;
			ctx.globalAlpha = night * flicker;
			const glow = ctx.createRadialGradient(x, top + LIGHT_SIZE / 2, 0, x, top + LIGHT_SIZE / 2, 9);
			glow.addColorStop(0, 'rgba(255, 170, 70, 0.5)');
			glow.addColorStop(1, 'rgba(255, 170, 70, 0)');
			ctx.fillStyle = glow;
			ctx.fillRect(x - 9, top + LIGHT_SIZE / 2 - 9, 18, 18);
			ctx.fillStyle = '#ffd27a';
			ctx.fillRect(Math.round(x - LIGHT_SIZE / 2), top, LIGHT_SIZE, LIGHT_SIZE);
		});
		ctx.globalAlpha = 1;
	}

	// A ridge tiled across the sky, once by day and once darkened for the night. Every
	// other piece is turned round, so that the same peaks do not come by so often; a
	// piece meets the one turned round at the same edge, so no seam shows.
	private ridgeStrips(name: string): { left: number; day: CanvasImageSource; night: CanvasImageSource } | null {
		if (this.strips[name] !== undefined) {
			return this.strips[name];
		}
		const sprite = SPRITES[name];
		const image = this.surface.ready(sprite?.sheet);
		if (sprite === undefined || image === null || typeof document === 'undefined') {
			return null;
		}
		const sky = this.surface.shown();
		// From the piece the left edge of the sky falls in, counting from the village's
		const first = Math.floor(sky.left / sprite.width);
		const left = first * sprite.width;
		const strip = (darken: boolean): HTMLCanvasElement => {
			const canvas = document.createElement('canvas');
			canvas.width = Math.ceil(sky.left + sky.width - left);
			canvas.height = sprite.height;
			const ctx = canvas.getContext('2d');
			if (ctx !== null) {
				ctx.imageSmoothingEnabled = false;
				for (let piece = first; piece * sprite.width - left < canvas.width; piece++) {
					ctx.save();
					ctx.translate(piece * sprite.width - left, 0);
					if (piece % 2 !== 0) {
						ctx.translate(sprite.width, 0);
						ctx.scale(-1, 1);
					}
					ctx.drawImage(image, sprite.x, sprite.y, sprite.width, sprite.height, 0, 0, sprite.width, sprite.height);
					ctx.restore();
				}
				if (darken) {
					// Only where the ridge is, so the sky shows above it
					ctx.globalCompositeOperation = 'source-atop';
					ctx.fillStyle = 'rgba(20, 16, 34, 0.62)';
					ctx.fillRect(0, 0, canvas.width, canvas.height);
				}
			}
			return canvas;
		};
		this.strips[name] = { left, day: strip(false), night: strip(true) };
		return this.strips[name];
	}
}
