// The colourblind patterns, a setting: each kind of material gets marks of its own
// over its colour, so that the kinds tell apart without telling the colours apart.
// A pattern is a small tile of pixels, repeated; its marks are dark over a light
// colour and light over a dark one.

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

const tiles = new Map<string, HTMLCanvasElement | null>();

// A kind's pattern as a tile in an ink, made once; null for a kind without one, or
// where the page has no canvas to make it on
function tileOf(kind: string, ink: string): HTMLCanvasElement | null {
	const name = kind + ' ' + ink;
	if (!tiles.has(name)) {
		const rows = PATTERNS[kind];
		let tile: HTMLCanvasElement | null = null;
		if (rows !== undefined && typeof document !== 'undefined') {
			tile = document.createElement('canvas');
			tile.width = rows[0].length;
			tile.height = rows.length;
			const ctx = tile.getContext('2d');
			if (ctx === null) {
				tile = null;
			} else {
				ctx.fillStyle = ink;
				rows.forEach((row, y) => [...row].forEach((pixel, x) => {
					if (pixel === '#') {
						ctx.fillRect(x, y, 1, 1);
					}
				}));
			}
		}
		tiles.set(name, tile);
	}
	return tiles.get(name) ?? null;
}

// Covers a box with a kind's marks, in an ink (see inkFor)
export function drawPattern(ctx: CanvasRenderingContext2D, kind: string, ink: string,
	left: number, top: number, width: number, height: number): void {
	const tile = width > 0 && height > 0 ? tileOf(kind, ink) : null;
	const pattern = tile === null ? null : ctx.createPattern(tile, 'repeat');
	if (pattern === null) {
		return;
	}
	ctx.save();
	ctx.fillStyle = pattern;
	ctx.fillRect(left, top, width, height);
	ctx.restore();
}
