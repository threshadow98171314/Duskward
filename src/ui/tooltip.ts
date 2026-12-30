// Tips under the mouse: rest the mouse on something for a moment and a small box
// says what it is. Each part of the page that has tips gets a finder: given the
// element under the mouse (and where the mouse is, for a canvas), it tells what is
// there, as a key to tell it from what was there before, and its tip. The tip
// follows the mouse while it stays on the same thing, and goes when the mouse moves
// off it, presses it or leaves the page; after a press it stays away until the
// mouse moves on to something else. A finger has no hover: it brings a tip up by
// holding still on something, and then letting go of it does nothing else. The tip
// stands clear of the finger, and stays a while after it has gone.

import { windowEdges } from '../platform/edges.ts';
import { element } from './dom.ts';

// A tip: a heading, and a few lines under it
export interface Tip {
	title: string;
	lines?: string[];
}

export interface Found {
	key: unknown;
	tip: Tip;
	// How long the mouse rests before this tip comes up, if not the usual while
	delay?: number;
}

export type Finder = (target: HTMLElement, clientX: number, clientY: number) => Found | null;

export const TIP_DELAY_MS = 400;
// A finger is held this long, and at most so long where the mouse would rest longer
export const HOLD_MS = 500;
const MOST_HOLD_MS = 700;
// Moving this far, the finger is doing something else
const SLIP = 10;
// How long the tip stays once the finger has gone
const STAY_MS = 2000;
// The box keeps this far below and to the right of the mouse, or over the finger, and
// inside the window and clear of a phone's notch
const OFFSET = 16;
const FINGER = 34;
const MARGIN = 4;

export class Tooltips {
	private readonly finders: { selector: string; find: Finder }[] = [];
	private readonly box: HTMLElement;
	private readonly listening = new AbortController();
	private current: unknown = null;
	private shown = false;
	private enabled = true;
	private timer = 0;
	private pressed: unknown = null;
	private last: { x: number; y: number; target: HTMLElement | null } = { x: 0, y: 0, target: null };
	// Whether the last tip came up under a finger, which did only that
	private byFinger = false;

	constructor(private readonly root: HTMLElement) {
		this.box = element('div', 'tooltip hidden');
		this.box.setAttribute('role', 'tooltip');
		root.ownerDocument.body.append(this.box);
		const signal = this.listening.signal;
		root.addEventListener('pointermove', (event) => this.move(event), { signal });
		root.addEventListener('pointerdown', (event) => this.press(event), { signal, capture: true });
		root.addEventListener('pointerleave', (event) => this.leave(event), { signal });
		for (const type of ['pointerup', 'pointercancel']) {
			root.addEventListener(type, () => this.lift(), { signal, capture: true });
		}
		// What a held finger asked about is not pressed as the finger goes
		root.addEventListener('click', (event) => {
			if (this.byFinger) {
				this.byFinger = false;
				event.preventDefault();
				event.stopPropagation();
			}
		}, { signal, capture: true });
		root.addEventListener('contextmenu', (event) => {
			if (this.byFinger) {
				event.preventDefault();
			}
		}, { signal });
	}

	// Finds tips inside elements that match a selector. The first finder added whose
	// selector matches decides, even when it finds nothing there.
	add(selector: string, find: Finder): void {
		this.finders.push({ selector, find });
	}

	// Tips can be turned off in the settings; off, none comes up
	setEnabled(enabled: boolean): void {
		this.enabled = enabled;
		if (!enabled) {
			this.hide();
		}
	}

	// The tip on screen, if there is one
	showing(): Tip | null {
		return this.shown ? this.tipOf(this.last.target) : null;
	}

	hide(): void {
		clearTimeout(this.timer);
		this.shown = false;
		this.current = null;
		this.box.classList.add('hidden');
	}

	remove(): void {
		this.hide();
		this.listening.abort();
		this.box.remove();
	}

	private find(target: HTMLElement | null, x: number, y: number): Found | null {
		for (const { selector, find } of this.finders) {
			const part = target?.closest<HTMLElement>(selector);
			if (part) {
				return find(part, x, y);
			}
		}
		return null;
	}

	private tipOf(target: HTMLElement | null): Tip | null {
		return this.find(target, this.last.x, this.last.y)?.tip ?? null;
	}

	private move(event: PointerEvent): void {
		if (event.pointerType !== 'mouse') {
			if (!this.shown && Math.hypot(event.clientX - this.last.x, event.clientY - this.last.y) > SLIP) {
				this.hide();
			}
			return;
		}
		if (!this.enabled || !(event.target instanceof HTMLElement)) {
			return;
		}
		this.last = { x: event.clientX, y: event.clientY, target: event.target };
		const found = this.find(event.target, event.clientX, event.clientY);
		if (found === null || found.key === this.pressed) {
			if (found === null) {
				this.pressed = null;
			}
			this.hide();
			return;
		}
		this.pressed = null;
		if (found.key !== this.current) {
			this.hide();
			this.current = found.key;
			this.timer = window.setTimeout(() => this.show(), found.delay ?? TIP_DELAY_MS);
		} else if (this.shown) {
			this.render(found.tip);
			this.place();
		}
	}

	// The mouse has rested: what is under it now, as it is now. A part of the page made
	// anew since then is looked for where the mouse is.
	private show(): void {
		if (this.last.target !== null && !this.last.target.isConnected) {
			const under = this.root.ownerDocument.elementFromPoint(this.last.x, this.last.y);
			this.last.target = under instanceof HTMLElement ? under : null;
		}
		const found = this.find(this.last.target, this.last.x, this.last.y);
		if (found === null || found.key !== this.current) {
			this.hide();
			return;
		}
		this.render(found.tip);
		this.box.classList.remove('hidden');
		this.shown = true;
		this.place();
	}

	private press(event: PointerEvent): void {
		this.pressed = this.current;
		this.hide();
		this.byFinger = false;
		if (this.enabled && event.pointerType !== 'mouse' && event.target instanceof HTMLElement) {
			this.hold(event, event.target);
		}
	}

	// A finger comes down on something: held there, it asks what it is
	private hold(event: PointerEvent, target: HTMLElement): void {
		this.last = { x: event.clientX, y: event.clientY, target };
		const found = this.find(target, event.clientX, event.clientY);
		if (found === null) {
			return;
		}
		this.current = found.key;
		this.timer = window.setTimeout(() => {
			this.byFinger = true;
			this.show();
			this.byFinger = this.shown;
		}, Math.min(found.delay ?? HOLD_MS, MOST_HOLD_MS));
	}

	// The finger goes: before the tip came up, it was only a tap
	private lift(): void {
		if (!this.byFinger) {
			if (!this.shown) {
				this.hide();
			}
			return;
		}
		clearTimeout(this.timer);
		this.timer = window.setTimeout(() => this.hide(), STAY_MS);
	}

	private leave(event: PointerEvent): void {
		if (event.pointerType === 'mouse') {
			this.pressed = null;
			this.hide();
		}
	}

	private render(tip: Tip): void {
		this.box.replaceChildren(element('div', 'tipTitle', tip.title),
			...(tip.lines ?? []).map((line) => element('div', 'tipLine', line)));
	}

	// Below and to the right of the mouse, flipped to the other side near the edges; over
	// a finger, or under it near the top
	private place(): void {
		const page = this.root.ownerDocument, view = page.defaultView;
		const width = this.box.offsetWidth, height = this.box.offsetHeight;
		const edges = windowEdges(page);
		const least = { left: edges.left + MARGIN, top: edges.top + MARGIN };
		const most = {
			left: (view?.innerWidth ?? Infinity) - edges.right - MARGIN - width,
			top: (view?.innerHeight ?? Infinity) - edges.bottom - MARGIN - height,
		};
		let left = this.last.x + OFFSET, top = this.last.y + OFFSET;
		if (this.byFinger) {
			left = Math.min(this.last.x - width / 2, most.left);
			top = this.last.y - FINGER - height;
			if (top < least.top) {
				top = this.last.y + FINGER;
			}
		} else {
			if (left > most.left) {
				left = this.last.x - OFFSET - width;
			}
			if (top > most.top) {
				top = this.last.y - OFFSET - height;
			}
		}
		this.box.style.left = Math.max(least.left, left) + 'px';
		this.box.style.top = Math.max(least.top, top) + 'px';
	}
}
