// The board, drawn on a canvas. The game says what happens to each tile (it is
// placed, slides to another cell, fades away, gains or loses a power) and the view
// animates it, so it knows nothing of the rules. Tiles are drawn from the sprite
// list with their day or night side up, and flip over when night falls or the day
// breaks; power tiles, shadow binds and the selected tile are drawn over them. A
// move the game points out nudges its two tiles towards each other. With the
// colourblind patterns on, the special tiles wear signs as well as their colours.
//
// Everything many tiles share (the picture of a kind in its box, the borders, the
// lights of the special tiles) is drawn once and pasted on each of them after that:
// boxes with round corners are slow work for a graphics card, and a board has 64.

import { SPRITES, type Sprite } from '../content/sprites.ts';
import { inSteps, type Pen } from './sketch.ts';
import { Surface, type Stamp } from './surface.ts';

export interface BoardLayout {
	rows: number;
	columns: number;
	// The size of a cell and the gap around the grid, in CSS pixels
	cell: number;
	pad: number;
	// How much bigger than on a desktop a tile is drawn (tiles are bigger on phones)
	scale: number;
}

export interface Cell {
	row: number;
	column: number;
}

// A value on its way from one number to another, over a while
interface Motion {
	from: number;
	to: number;
	start: number;
	duration: number;
}

// A tile as drawn. Its row and column are where it is headed; x and y are where it
// is drawn on the way there, in cells.
export interface DrawnTile extends Cell {
	kind: string;
	effects: Set<string>;
	x: Motion;
	y: Motion;
	// Fading away; the tile is dropped once it is gone
	fade: Motion | null;
	// On a powder keg, the moves left before it goes out, for its sign
	count?: number;
}

// A tile's picture and the border around it, at desktop size
const PICTURE = 52;
const BOX = 56;
const BORDER = 2;
// Power tiles and binds are drawn this far inside the cell
const INSET = 4;
const FLIP_MS = 500;
const BORDER_MS = 1400;
const KIND_FADE_MS = 200;
const EXPLOSION_MS = 400;
// A move pointed out: its two tiles nudge towards each other twice, then rest, over
// and over, with a light rim pulsing around them
const NUDGE_MS = 1600;
const NUDGE = 0.12;
const HINT_RIM = '#e0862a';
// With the colourblind patterns on, a special tile wears a sign in its corner, light
// on dark, so that the three kinds tell apart without their colours
const SIGN = 18;
const SIGN_FILL = '#2a1838';
const SIGN_INK = '#fbe9c8';
const SIGNS = ['explosive', 'sunPower', 'lanternPower'];
// The kinds whose night side changes while the dragon is out
const DRAGON_KINDS = new Set(['grain', 'clay', 'cloth']);
const SELECT_BORDER = 'img/select-border.png';
// The warm palette of the page: behind each side of a tile, and its border by day and night
const DAY_FILL = '#fffaf0';
const NIGHT_FILL = '#241c3a';
const DAY_BORDER = 'rgb(59, 42, 63)';
const NIGHT_BORDER = 'rgb(233, 220, 196)';

function clamp(t: number): number {
	return Math.min(1, Math.max(0, t));
}

function at(motion: Motion, now: number): number {
	const t = motion.duration <= 0 ? (now >= motion.start ? 1 : 0) : clamp((now - motion.start) / motion.duration);
	return motion.from + (motion.to - motion.from) * t;
}

function still(value: number): Motion {
	return { from: value, to: value, start: 0, duration: 0 };
}

// Swells and fades back, once a period
function pulse(now: number, period: number): number {
	return 0.55 + 0.45 * (1 - Math.cos(2 * Math.PI * inSteps(now) / period)) / 2;
}

function roundedRect(pen: Pen, x: number, y: number, w: number, h: number, r: number): void {
	pen.beginPath();
	pen.moveTo(x + r, y);
	pen.arcTo(x + w, y, x + w, y + h, r);
	pen.arcTo(x + w, y + h, x, y + h, r);
	pen.arcTo(x, y + h, x, y, r);
	pen.arcTo(x, y, x + w, y, r);
	pen.closePath();
}

// A square with round corners around the middle
function box(pen: Pen, size: number, r: number): void {
	roundedRect(pen, -size / 2, -size / 2, size, size, r);
}

// Light that grows from one radius to another around the middle, over a square
function light(pen: Pen, size: number, from: number, to: number, inner: string, outer: string): void {
	const glow = pen.createRadialGradient(0, 0, from, 0, 0, to);
	glow.addColorStop(0, inner);
	glow.addColorStop(1, outer);
	pen.fillStyle = glow;
	pen.fillRect(-size / 2, -size / 2, size, size);
}

// What lies on the cell of a special tile: its layers, each drawn on a canvas of its
// own around the middle of the cell, and how long its light takes to swell and fade
// (0 if it stays the same)
const MARKS: { effect: string; period: number; layers: ((ctx: CanvasRenderingContext2D, size: number) => void)[] }[] = [
	{
		// A shadow bind: dark stripes across the cell
		effect: 'shadowBind', period: 0, layers: [(ctx, size) => {
			box(ctx, size, 6);
			ctx.clip();
			ctx.fillStyle = 'rgba(36, 20, 52, 0.7)';
			ctx.fillRect(-size / 2, -size / 2, size, size);
			ctx.strokeStyle = 'rgba(96, 66, 128, 0.7)';
			ctx.lineWidth = 3;
			ctx.beginPath();
			for (let d = -1.5 * size; d < size / 2; d += 9 * Math.SQRT2) {
				ctx.moveTo(d, -size / 2);
				ctx.lineTo(d + size, size / 2);
			}
			ctx.stroke();
			box(ctx, size, 6);
			ctx.lineWidth = 4;
			ctx.strokeStyle = '#2a1838';
			ctx.stroke();
		}],
	},
	{
		// A lantern tile: light pooling inside an orange rim
		effect: 'lanternPower', period: 1200, layers: [(ctx, size) => {
			box(ctx, size, 6);
			ctx.clip();
			light(ctx, size, size * 0.15, size * 0.75, 'rgba(255, 196, 64, 0)', 'rgba(255, 196, 64, 0.75)');
		}, (ctx, size) => {
			// Half of the stroke falls outside the clip, leaving a rim inside the cell
			box(ctx, size, 6);
			ctx.clip();
			ctx.lineWidth = 6;
			ctx.strokeStyle = '#f29a3a';
			ctx.stroke();
		}],
	},
	{
		// A sun tile: light at its heart, and a golden rim that shines out
		effect: 'sunPower', period: 800, layers: [(ctx, size) => {
			light(ctx, size, 0, size * 0.5, 'rgba(255, 246, 228, 0.55)', 'rgba(255, 210, 92, 0)');
		}, (ctx, size) => {
			box(ctx, size - 3, 5);
			ctx.shadowColor = 'rgba(255, 210, 92, 0.9)';
			ctx.shadowBlur = 14;
			ctx.lineWidth = 3;
			ctx.strokeStyle = '#ffd25c';
			ctx.stroke();
		}],
	},
];
// How far past the cell the light of a sun tile shines
const SHINE = 16;

export class BoardView {
	readonly tiles: DrawnTile[] = [];
	// The level of each kind of tile, and whether the dragon fight has changed the night side
	levels: Record<string, number> = {};
	dragonFight = false;
	// Whether special tiles wear their signs (the colourblind patterns)
	patterns = false;
	// Called before every frame, to catch up with the page
	beforeDraw: (() => void) | null = null;

	private readonly surface: Surface;
	private selectBorder: HTMLImageElement | null = null;
	private night = false;
	private nightSince = -Infinity;
	private readonly kindAlpha: Record<string, Motion> = {};
	private selected: DrawnTile | null = null;
	private hinted: { a: Cell; b: Cell; since: number } | null = null;
	private readonly explosions: { cell: Cell; start: number }[] = [];
	private frame = 0;

	constructor(
		private readonly canvas: HTMLCanvasElement,
		readonly layout: BoardLayout,
		private readonly now: () => number = () => performance.now(),
	) {
		this.surface = new Surface(canvas, this.width(), this.height());
		if (this.surface.ctx !== null) {
			// Load the tiles' sheets now, so the first frames have pictures to draw
			for (const [name, sprite] of Object.entries(SPRITES)) {
				if (name.startsWith('tile.')) {
					this.surface.sheet(sprite.sheet);
				}
			}
			this.selectBorder = new Image();
			this.selectBorder.src = SELECT_BORDER;
		}
	}

	// How sharply the board is drawn
	fit(ratio: number): void {
		this.surface.fit(ratio);
	}

	// A tile placed at a cell; it shows at fromRow (above the board, to drop in) until it slides
	add(kind: string, row: number, column: number, fromRow = row): DrawnTile {
		const tile: DrawnTile = { kind, row, column, effects: new Set(), x: still(column), y: still(fromRow), fade: null };
		this.tiles.push(tile);
		return tile;
	}

	// Sends a tile to a cell: it waits a while where it is, then slides there
	slide(tile: DrawnTile, row: number, column: number, delay: number, duration: number): void {
		const now = this.now();
		tile.x = { from: at(tile.x, now), to: column, start: now + delay, duration };
		tile.y = { from: at(tile.y, now), to: row, start: now + delay, duration };
		tile.row = row;
		tile.column = column;
	}

	fade(tile: DrawnTile, duration: number): void {
		tile.fade = { from: 1, to: 0, start: this.now(), duration };
		if (this.selected === tile) {
			this.selected = null;
		}
	}

	setEffect(tile: DrawnTile, effect: string, on: boolean): void {
		if (on) {
			tile.effects.add(effect);
		} else {
			tile.effects.delete(effect);
		}
	}

	select(tile: DrawnTile | null): void {
		this.selected = tile;
	}

	// Points out a move: the tiles in these two cells nudge towards each other until
	// the hint is taken away (with null)
	hint(a: Cell | null, b: Cell | null = null): void {
		this.hinted = a !== null && b !== null ? { a: { ...a }, b: { ...b }, since: this.now() } : null;
	}

	// How far a tile is nudged now, in cells, by the move pointed out
	nudgeOf(tile: DrawnTile, now = this.now()): { x: number; y: number } {
		const hint = this.hinted;
		if (hint === null || tile.fade !== null) {
			return { x: 0, y: 0 };
		}
		const at = (cell: Cell) => tile.row === cell.row && tile.column === cell.column;
		const towards = at(hint.a) ? hint.b : at(hint.b) ? hint.a : null;
		if (towards === null) {
			return { x: 0, y: 0 };
		}
		// Two quick nudges in the first half of each round, then a rest
		const t = ((now - hint.since) % NUDGE_MS) / NUDGE_MS;
		const amount = t < 0.5 ? NUDGE * Math.abs(Math.sin(t * 4 * Math.PI)) : 0;
		return { x: (towards.column - tile.column) * amount, y: (towards.row - tile.row) * amount };
	}

	// Whether a tile is part of the move pointed out
	isHinted(tile: DrawnTile): boolean {
		const hint = this.hinted;
		return hint !== null && tile.fade === null && [hint.a, hint.b].some((cell) => cell.row === tile.row && cell.column === tile.column);
	}

	// Tiles of these kinds fade out (while their pictures change), or back in
	hideKinds(kinds: string[]): void {
		this.fadeKinds(kinds, 0);
	}

	showKinds(kinds: string[]): void {
		this.fadeKinds(kinds, 1);
	}

	// Night falls or the day breaks; the tiles flip over, unless the change should simply be so
	setNight(night: boolean, flip = true): void {
		if (night !== this.night) {
			this.night = night;
			this.nightSince = flip ? this.now() : -Infinity;
		}
	}

	explode(cell: Cell): void {
		this.explosions.push({ cell, start: this.now() });
	}

	// The cell at a point on the canvas, in CSS pixels from its top left corner
	cellAt(x: number, y: number): Cell | null {
		const { rows, columns, cell, pad } = this.layout;
		const column = Math.floor((x - pad) / cell), row = Math.floor((y - pad) / cell);
		return row >= 0 && row < rows && column >= 0 && column < columns ? { row, column } : null;
	}

	// The cell under a point on the screen
	cellAtClient(clientX: number, clientY: number): Cell | null {
		const rect = this.canvas.getBoundingClientRect();
		if (rect.width === 0 || rect.height === 0) {
			return null;
		}
		return this.cellAt((clientX - rect.left) * this.width() / rect.width, (clientY - rect.top) * this.height() / rect.height);
	}

	// Where a cell is on the screen; null while the canvas is not laid out
	clientRectOf(cell: Cell): { left: number; top: number; width: number; height: number } | null {
		const rect = this.canvas.getBoundingClientRect();
		if (rect.width === 0 || rect.height === 0) {
			return null;
		}
		const sx = rect.width / this.width(), sy = rect.height / this.height();
		const { cell: size, pad } = this.layout;
		return {
			left: rect.left + (pad + cell.column * size) * sx, top: rect.top + (pad + cell.row * size) * sy,
			width: size * sx, height: size * sy,
		};
	}

	// Where a tile is drawn now, in cells
	positionOf(tile: DrawnTile): { x: number; y: number } {
		const now = this.now();
		return { x: at(tile.x, now), y: at(tile.y, now) };
	}

	// The side that is up, and how far round it has turned (1 flat, 0 edge on)
	side(): { night: boolean; turn: number } {
		const p = clamp((this.now() - this.nightSince) / FLIP_MS);
		return { night: p < 0.5 ? !this.night : this.night, turn: Math.abs(Math.cos(Math.PI * p)) };
	}

	// A kind of tile's picture for one side: its sprite, and the row for its level
	picture(kind: string, night: boolean): { sprite: Sprite; row: number } | null {
		if (night && this.dragonFight && DRAGON_KINDS.has(kind)) {
			const sprite = SPRITES['tile.' + kind + '.dragon'];
			return sprite === undefined ? null : { sprite, row: 0 };
		}
		const sprite = SPRITES['tile.' + kind + (night ? '.night' : '')];
		if (sprite === undefined) {
			return null;
		}
		return { sprite, row: Math.min(Math.max(1, this.levels[kind] ?? 1), sprite.rows) - 1 };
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
		const now = this.now();
		this.forgetGone(now);
		this.beforeDraw?.();
		this.surface.show(now, (pen) => this.drawAll(pen, now));
	}

	private drawAll(pen: Pen, now: number): void {
		const { rows, columns, cell, pad } = this.layout;

		// Tiles dropping in from above the board only show once they are on it
		pen.save();
		pen.beginPath();
		pen.rect(pad, pad, columns * cell, rows * cell);
		pen.clip();
		const side = this.side();
		const q = clamp((now - this.nightSince) / BORDER_MS);
		const toNight = this.night ? q : 1 - q;
		for (const tile of this.tiles) {
			this.drawTile(pen, tile, now, side, toNight);
		}
		pen.restore();
		this.drawExplosions(pen, now);
	}

	private drawTile(pen: Pen, tile: DrawnTile, now: number, side: { night: boolean; turn: number }, toNight: number): void {
		const { cell, pad, scale } = this.layout;
		const alpha = (tile.fade === null ? 1 : at(tile.fade, now)) * (this.kindAlpha[tile.kind] ? at(this.kindAlpha[tile.kind], now) : 1);
		if (alpha <= 0) {
			return;
		}
		const nudge = this.nudgeOf(tile, now);
		const left = pad + (at(tile.x, now) + nudge.x) * cell, top = pad + (at(tile.y, now) + nudge.y) * cell;
		const paste = (stamp: Stamp, strength: number, turn = 1) => {
			pen.globalAlpha = alpha * strength;
			this.paste(pen, stamp, left + cell / 2, top + cell / 2, turn);
		};

		// The tile itself turns over at nightfall and daybreak, its border changing colour
		// from the day's to the night's more slowly
		paste(this.face(tile.kind, side.night), 1, side.turn);
		if (tile.effects.has('explosive')) {
			// A powder keg glows red, on and off
			paste(this.part('keg', PICTURE, (ctx) => {
				box(ctx, PICTURE, 2);
				ctx.clip();
				light(ctx, PICTURE, PICTURE * 0.15, PICTURE * 0.7, 'rgba(255, 0, 0, 0)', 'rgba(255, 0, 0, 0.9)');
			}), pulse(now, 500), side.turn);
		}
		if (toNight < 1) {
			paste(this.border(DAY_BORDER), 1, side.turn);
		}
		if (toNight > 0) {
			paste(this.border(NIGHT_BORDER), toNight, side.turn);
		}

		// Powers and binds lie on the cell and do not turn with it
		const size = cell - 2 * INSET, reach = size + 2 * SHINE;
		for (const { effect, period, layers } of MARKS) {
			if (tile.effects.has(effect)) {
				layers.forEach((draw, i) => paste(this.surface.stamp(effect + ' ' + i, reach, reach, (ctx) => draw(ctx, size)),
					period === 0 ? 1 : pulse(now, period)));
			}
		}
		const sign = this.patterns ? SIGNS.find((effect) => tile.effects.has(effect)) : undefined;
		if (sign !== undefined) {
			this.drawSign(pen, sign, left + 3, top + 3, tile.count, alpha);
		}
		if (this.isHinted(tile)) {
			const rim = BOX * scale + 3;
			pen.globalAlpha = alpha * pulse(now, 800);
			pen.strokeStyle = HINT_RIM;
			pen.lineWidth = 3;
			roundedRect(pen, left + (cell - rim) / 2, top + (cell - rim) / 2, rim, rim, 6);
			pen.stroke();
		}
		const select = this.selectBorder;
		if (tile === this.selected && select !== null && select.complete && select.naturalWidth > 0) {
			pen.globalAlpha = alpha;
			pen.imageSmoothingEnabled = true;
			pen.drawImage(select, left, top, cell, cell);
			pen.imageSmoothingEnabled = false;
		}
		pen.globalAlpha = 1;
	}

	// One side of a kind of tile: its picture in a box, or a bare box until the picture
	// has loaded
	private face(kind: string, night: boolean): Stamp {
		const picture = this.picture(kind, night);
		const sheet = this.surface.ready(picture?.sprite.sheet);
		const bare = (ctx: CanvasRenderingContext2D) => {
			ctx.fillStyle = night ? NIGHT_FILL : DAY_FILL;
			box(ctx, PICTURE, 2);
			ctx.fill();
		};
		if (picture === null || sheet === null) {
			return this.part('bare ' + night, PICTURE, bare);
		}
		const { sprite, row } = picture, top = sprite.y + row * sprite.height;
		return this.part([sprite.sheet, sprite.x, top, night].join(' '), PICTURE, (ctx) => {
			bare(ctx);
			ctx.clip();
			ctx.drawImage(sheet, sprite.x, top, sprite.width, sprite.height, -PICTURE / 2, -PICTURE / 2, PICTURE, PICTURE);
		});
	}

	private border(colour: string): Stamp {
		return this.part(colour, BOX, (ctx) => {
			ctx.lineWidth = BORDER;
			ctx.strokeStyle = colour;
			box(ctx, BOX - BORDER, 4 - BORDER / 2);
			ctx.stroke();
		});
	}

	// Part of a tile, given its size on a desktop
	private part(name: string, size: number, draw: (ctx: CanvasRenderingContext2D) => void): Stamp {
		const { scale } = this.layout;
		return this.surface.stamp(name, size * scale, size * scale, (ctx) => {
			ctx.scale(scale, scale);
			draw(ctx);
		});
	}

	// Pastes a picture around a point, so far turned round (1 flat, 0 edge on). It goes
	// on whole pixels of the canvas, to stay as sharp as it was drawn.
	private paste(pen: Pen, stamp: Stamp, x: number, y: number, turn: number): void {
		const { ratio } = this.surface;
		const width = stamp.width * turn;
		pen.drawImage(stamp.image, Math.round((x - width / 2) * ratio) / ratio, Math.round((y - stamp.height / 2) * ratio) / ratio,
			width, stamp.height);
	}

	// A special tile's sign, in its corner: a cross for a lantern tile (it gathers its
	// row and its column), a sun for a sun tile, and for a powder keg the moves left
	// before it goes out
	private drawSign(pen: Pen, sign: string, x: number, y: number, count: number | undefined, alpha: number): void {
		const r = SIGN / 2, cx = x + r, cy = y + r;
		pen.save();
		pen.globalAlpha = alpha;
		pen.beginPath();
		pen.arc(cx, cy, r, 0, 2 * Math.PI);
		pen.fillStyle = SIGN_FILL;
		pen.fill();
		pen.lineWidth = 1;
		pen.strokeStyle = SIGN_INK;
		pen.stroke();
		pen.fillStyle = SIGN_INK;
		if (sign === 'lanternPower') {
			pen.lineWidth = 2;
			pen.beginPath();
			pen.moveTo(cx - 5, cy);
			pen.lineTo(cx + 5, cy);
			pen.moveTo(cx, cy - 5);
			pen.lineTo(cx, cy + 5);
			pen.stroke();
		} else if (sign === 'sunPower') {
			pen.beginPath();
			pen.arc(cx, cy, 2.5, 0, 2 * Math.PI);
			pen.fill();
			pen.lineWidth = 1.5;
			pen.beginPath();
			for (let i = 0; i < 8; i++) {
				const angle = i * Math.PI / 4;
				pen.moveTo(cx + 4 * Math.cos(angle), cy + 4 * Math.sin(angle));
				pen.lineTo(cx + 6.5 * Math.cos(angle), cy + 6.5 * Math.sin(angle));
			}
			pen.stroke();
		} else {
			pen.font = 'bold 11px sans-serif';
			pen.textAlign = 'center';
			pen.textBaseline = 'middle';
			pen.fillText(count === undefined ? '!' : String(count), cx, cy + 0.5);
		}
		pen.restore();
	}

	// A powder keg going off: a red ring that swells and fades
	private drawExplosions(pen: Pen, now: number): void {
		const { cell, pad } = this.layout;
		for (let i = this.explosions.length - 1; i >= 0; i--) {
			const { cell: spot, start } = this.explosions[i];
			const t = clamp((now - start) / EXPLOSION_MS);
			if (t >= 1) {
				this.explosions.splice(i, 1);
				continue;
			}
			const eased = 1 - (1 - t) * (1 - t);
			pen.globalAlpha = 1 - eased;
			pen.fillStyle = 'red';
			pen.beginPath();
			pen.arc(pad + spot.column * cell + cell / 2, pad + spot.row * cell + cell / 2, 5 + 85 * eased, 0, 2 * Math.PI);
			pen.fill();
		}
		pen.globalAlpha = 1;
	}

	private fadeKinds(kinds: string[], to: number): void {
		const now = this.now();
		for (const kind of kinds) {
			const from = this.kindAlpha[kind] ? at(this.kindAlpha[kind], now) : 1;
			this.kindAlpha[kind] = { from, to, start: now, duration: KIND_FADE_MS };
		}
	}

	// Tiles that have faded away are dropped
	private forgetGone(now: number): void {
		for (let i = this.tiles.length - 1; i >= 0; i--) {
			const fade = this.tiles[i].fade;
			if (fade !== null && now >= fade.start + fade.duration) {
				this.tiles.splice(i, 1);
			}
		}
	}

	private width(): number {
		return this.layout.columns * this.layout.cell + 2 * this.layout.pad;
	}

	private height(): number {
		return this.layout.rows * this.layout.cell + 2 * this.layout.pad;
	}
}
