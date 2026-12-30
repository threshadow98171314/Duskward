// The edges of the window. A phone's screen can have a notch and round corners, and at
// its foot a bar to swipe up from; the page reaches behind all of these (viewport-fit in
// index.html). The land goes on there, and everything else keeps clear of it. Only the
// style sheets are told how much of the window that takes at each edge: they keep it as
// --safe-left and so on (see layout.css), where it is read from here.

// In the page's pixels
export interface Edges {
	left: number;
	right: number;
	top: number;
	bottom: number;
}

export function windowEdges(page: Document): Edges {
	const style = getComputedStyle(page.documentElement);
	const at = (side: string) => parseFloat(style.getPropertyValue('--safe-' + side)) || 0;
	return { left: at('left'), right: at('right'), top: at('top'), bottom: at('bottom') };
}

// Calls back whenever they change. The window can stay as large as it was meanwhile, as
// when a phone is turned from one of its long sides to the other; so two boxes are kept
// as large as the edges are at the top left and at the bottom right, and watched.
export function followEdges(page: Document, changed: () => void): void {
	if (typeof ResizeObserver === 'undefined') {
		return;
	}
	const sizes = new ResizeObserver(() => changed());
	for (const corner of ['start', 'end']) {
		const box = page.createElement('div');
		box.className = 'windowEdge ' + corner;
		page.body.append(box);
		sizes.observe(box);
	}
}
