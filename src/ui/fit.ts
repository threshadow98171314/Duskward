// How the game fits the window. The title, and the game on a computer, keep their
// size until the window is too small for them, then shrink to fit. On a phone held
// upright, the board fills the width, with the world above it and the dock below
// it (see .portrait in the style sheet), and all of it sits in the middle of the
// screen above the menu bar.

// The title, and the game on a computer, need this much room
export const SCREEN_WIDTH = 600;
export const SCREEN_HEIGHT = 650;

// The game on a phone held upright: the board with a little room at its sides; and
// the world, the board and the dock, with room for the dock's pieces to take a
// second row each (its buttons are drawn larger, for fingers)
export const PORTRAIT_WIDTH = 510;
export const PORTRAIT_HEIGHT = 950;

// The menu bar along the bottom of the screen, which the game does not cover
export const MENU_BAR = 50;

// How much the title, or the game on a computer, shrinks to fit (1 if it does not)
export function fitScreen(width: number, height: number): number {
	return Math.min(1, width / SCREEN_WIDTH, height / SCREEN_HEIGHT);
}

// How much the game on a phone held upright shrinks to fit, and how far down the
// screen it starts
export function fitPortrait(width: number, height: number): { scale: number; top: number } {
	const room = height - MENU_BAR;
	const scale = Math.min(1, width / PORTRAIT_WIDTH, room / PORTRAIT_HEIGHT);
	return { scale, top: Math.max(0, Math.floor((room - PORTRAIT_HEIGHT * scale) / 2)) };
}
