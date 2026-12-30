// The dark of night over the ground, with pools of light cut out of it: around the
// keeper's lantern, and at the village's windows. It is there all night and changes
// with every step the keeper takes, so it has a canvas of its own in front of the
// world. The dark is all soft edges: it is drawn much coarser than the game, and the
// browser smooths it out over the window.

import { inSteps, type Pen } from './sketch.ts';
import { Surface } from './surface.ts';

const NIGHT_FADE_MS = 1400;
// Deepest at the ground, and none above this share of the world's height
const DARK = '8, 5, 18';
const DARKNESS = 0.62;
const DARK_FROM = 0.25;
// The same dark as a background for the page: for land that the canvas does not go over,
// where no light reaches
export const NIGHT_SHADE = `linear-gradient(rgba(${DARK}, 0) ${DARK_FROM * 100}%, rgba(${DARK}, ${DARKNESS}))`;
// How far lights reach into it
const LANTERN_REACH = 72;
const WINDOW_REACH = 26;
// How many of the canvas's pixels go to each of the game's
const RATIO = 0.5;

// Something giving light at night, in the world: where it is and how far it reaches
export interface Light {
	x: number;
	y: number;
	reach: number;
}

function clamp(t: number): number {
	return Math.min(1, Math.max(0, t));
}

export class DarknessView {
	// Called before every frame, to catch up with the page
	beforeDraw: (() => void) | null = null;
	// Where the keeper is, and the village's buildings with their windows lit at night
	keeper: number | null = null;
	windows: number[] = [];

	private readonly surface: Surface;
	private night = false;
	private nightSince = -Infinity;
	private frame = 0;

	constructor(
		canvas: HTMLCanvasElement,
		readonly size: { width: number; height: number },
		private readonly now: () => number = () => performance.now(),
	) {
		this.surface = new Surface(canvas, size.width, size.height);
		this.fit(0, 0);
	}

	// How far the dark goes on past the village, at each side: in whole pixels of the
	// canvas, as one it covers only part of would never be wiped clean
	fit(left: number, right: number): void {
		this.surface.fit(RATIO, { left: Math.ceil(left * RATIO) / RATIO, right: Math.floor(right * RATIO) / RATIO, top: 0 });
	}

	setNight(night: boolean, fade = true): void {
		if (night !== this.night) {
			this.night = night;
			this.nightSince = fade ? this.now() : -Infinity;
		}
	}

	// How far night has fallen, from 0 to 1
	nightness(): number {
		const t = clamp((this.now() - this.nightSince) / NIGHT_FADE_MS);
		return this.night ? t : 1 - t;
	}

	// The lights in the world now: the windows, and the keeper's lantern, flickering a little
	lights(now: number): Light[] {
		const ground = this.size.height;
		const lights: Light[] = this.windows.map((x) => ({ x, y: ground - 14, reach: WINDOW_REACH }));
		if (this.keeper !== null) {
			const t = inSteps(now);
			const flicker = 1 + 0.04 * Math.sin(t / 90) + 0.03 * Math.sin(t / 37);
			lights.push({ x: this.keeper, y: ground - 20, reach: LANTERN_REACH * flicker });
		}
		return lights;
	}

	start(): void {
		this.stop();
		const step = () => {
			this.draw();
			this.frame = requestAnimationFrame(step);
		};
		this.frame = requestAnimationFrame(step);
	}

	stop(): void {
		cancelAnimationFrame(this.frame);
	}

	draw(): void {
		this.beforeDraw?.();
		const now = this.now();
		this.surface.show(now, (pen) => this.drawAll(pen, now));
	}

	private drawAll(pen: Pen, now: number): void {
		const night = this.nightness();
		if (night <= 0) {
			return;
		}
		const { left, width } = this.surface.shown(), height = this.size.height;
		const shade = pen.createLinearGradient(0, 0, 0, height);
		shade.addColorStop(DARK_FROM, `rgba(${DARK}, 0)`);
		shade.addColorStop(1, `rgba(${DARK}, ${DARKNESS * night})`);
		pen.fillStyle = shade;
		pen.fillRect(left, 0, width, height);
		const lights = this.lights(now);
		pen.globalCompositeOperation = 'destination-out';
		for (const light of lights) {
			const pool = pen.createRadialGradient(light.x, light.y, 0, light.x, light.y, light.reach);
			pool.addColorStop(0, 'rgba(0, 0, 0, 1)');
			pool.addColorStop(0.55, 'rgba(0, 0, 0, 0.75)');
			pool.addColorStop(1, 'rgba(0, 0, 0, 0)');
			pen.fillStyle = pool;
			pen.fillRect(light.x - light.reach, light.y - light.reach, light.reach * 2, light.reach * 2);
		}
		pen.globalCompositeOperation = 'source-over';
		// A warm glow around the lantern itself
		if (this.keeper !== null) {
			const lantern = lights[lights.length - 1];
			const glow = pen.createRadialGradient(lantern.x, lantern.y, 0, lantern.x, lantern.y, lantern.reach * 0.6);
			glow.addColorStop(0, `rgba(255, 196, 110, ${0.16 * night})`);
			glow.addColorStop(1, 'rgba(255, 196, 110, 0)');
			pen.fillStyle = glow;
			pen.fillRect(lantern.x - lantern.reach, lantern.y - lantern.reach, lantern.reach * 2, lantern.reach * 2);
		}
	}
}
