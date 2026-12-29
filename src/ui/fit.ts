// How the game fits the window: all of it, however large. From the top it is always
// the place for the story's boxes, the world, then the board; the board grows until
// the window has no more room for it. What goes with the board, the keeper's status
// and what can be pressed, sits at its sides in a wide window, and lines up below it,
// in the dock, in a tall one such as a phone held upright: whichever lets the board
// be larger. Height left over goes to the sky. The land runs on to the edges of the
// window behind it all (src/render/sky.ts, src/render/ground.ts).
//
// Two things are scaled here: the game (the land, the world and the board), and the
// interface around it, whose words must stay large enough to read when the game is
// small. Everything comes out in the page's pixels.

// The world above the board (see .world in the style sheets)
export const WORLD_HEIGHT = 160;
// The story's boxes have this much of the sky above the world, at the game's scale. In
// a short window (a phone held sideways) they have less, and reach further down into
// the world's own sky, which is empty above the village.
const STORY_ROOM = 84;
const STORY_ROOM_SHORT = 30;
const SHORT_WINDOW = 480;
// Below the board in a wide window
const BELOW = 8;
// At each side of the board: at least this much for the panels, in a wide window; and
// in a tall one, just enough to see its frame
const PANEL_ROOM = 150;
const TALL_SIDE = 4;
// The dock below the board, with one row of what can be pressed, and the space
// between them; in the interface's pixels
export const DOCK_HEIGHT = 130;
const DOCK_GAP = 8;
// The panels are at most this wide, and keep this far from the board and the window's edge
const PANEL_WIDTH = 264;
const PANEL_GAP = 14;
// The interface's scale: never so small that its words cannot be read, nor larger
// than the game's; and simply 1 where it is about that, which keeps its words sharp
const HUD_LEAST = 0.85;
const HUD_MOST = 2.5;
const HUD_MOST_TALL = 1.5;
const NEARLY_ONE = 0.09;
// A phone narrower than this shrinks its interface to fit
const NARROW = 360;
// A record opens beside the board where there is this much room, in the interface's pixels
const ROOM_BESIDE = 300;

export interface Size {
	width: number;
	height: number;
}

export interface Fit {
	// Whether what goes with the board is at its sides, or below it
	wide: boolean;
	// How large the game is shown, and the interface around it
	scale: number;
	hud: number;
	// Where the board is, frame and all; its top is the ground the village stands on
	board: { left: number; top: number; width: number; height: number };
	// How wide the panels at the board's sides are, and whether a record can open
	// beside the board without covering it
	panel: number;
	roomy: boolean;
}

function hudScale(scale: number, most: number): number {
	const hud = Math.min(most, Math.max(HUD_LEAST, scale));
	return Math.abs(hud - 1) <= NEARLY_ONE ? 1 : hud;
}

// How much the game can be scaled in a wide window
function wideScale(page: Size, board: Size): number {
	const room = page.height < SHORT_WINDOW ? STORY_ROOM_SHORT : STORY_ROOM;
	return Math.min(page.width / (board.width + 2 * PANEL_ROOM), page.height / (room + WORLD_HEIGHT + board.height + BELOW));
}

// ... and in a tall one, where the dock keeps its own size until the game grows past it
function tallScale(page: Size, board: Size): number {
	const column = STORY_ROOM + WORLD_HEIGHT + board.height;
	const dock = DOCK_GAP + DOCK_HEIGHT;
	const height = (page.height - dock) / column;
	return Math.min(page.width / (board.width + 2 * TALL_SIDE), height <= 1 ? height : page.height / (column + dock));
}

// Fits the game into the window. The board is given with its frame, at its own size;
// the dock with the height it has taken up below the board, in the interface's pixels,
// once it has grown past one row (the board then moves up a little, into the sky);
// and the density is how many pixels of the screen go to each of the page's, so that
// the board starts on a whole one and its edges are sharp.
export function fitWindow(page: Size, board: Size, dock = DOCK_HEIGHT, density = 1): Fit {
	const wideAt = wideScale(page, board), tallAt = tallScale(page, board);
	const wide = wideAt >= tallAt;
	const scale = Math.max(0.1, wide ? wideAt : tallAt);
	const hud = wide ? hudScale(scale, HUD_MOST) : Math.min(1, page.width / NARROW) * hudScale(Math.max(1, scale), HUD_MOST_TALL);
	const width = board.width * scale, height = board.height * scale;
	const snap = (at: number) => Math.round(at * density) / density;
	const below = wide ? BELOW * scale : (DOCK_GAP + Math.max(DOCK_HEIGHT, dock)) * hud;
	const left = snap((page.width - width) / 2);
	// The world is never pushed out of the window, however tall the dock has grown
	const top = snap(Math.max(WORLD_HEIGHT * scale, page.height - below - height));
	const side = left / hud;
	return {
		wide, scale, hud,
		board: { left, top, width, height },
		panel: Math.min(PANEL_WIDTH, Math.max(0, Math.floor(side - 2 * PANEL_GAP))),
		roomy: wide && side >= ROOM_BESIDE + 2 * PANEL_GAP,
	};
}

// The title: with its saves side by side in a wide window, or one under another in a
// tall one, each needing this much room
const TITLE_WIDE: Size = { width: 880, height: 500 };
const TITLE_TALL: Size = { width: 344, height: 640 };
// It grows with the window, up to this; side by side is kept until it would be this
// much smaller than one under another
const TITLE_MOST = 2.5;
const TITLE_PREFER = 1.2;
// The horizon behind the title is this far down the window
export const TITLE_HORIZON = 0.84;

export function fitTitle(page: Size): { wide: boolean; scale: number } {
	const at = (needs: Size) => Math.min(TITLE_MOST, page.width / needs.width, page.height / needs.height);
	const across = at(TITLE_WIDE), down = at(TITLE_TALL);
	const wide = across * TITLE_PREFER >= down;
	return { wide, scale: wide ? across : down };
}
