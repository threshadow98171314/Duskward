// The keeper's records, opened from the menu: the journal, every chapter told so far
// to read again, and the bestiary, every monster met with what Sera said of it,
// walking. A record opens over the game, or where it is put (see recordPlace), and
// closes with its button; the list scrolls, and nothing behind it reacts while it is
// open.

import { element, onPress, settle } from './dom.ts';
import { iconImage, iconPosition } from './icons.ts';
import { SPRITES } from '../content/sprites.ts';

// A chapter in the journal: the day it was told, and its lines
export interface JournalEntry {
	day: string;
	lines: { who: string; say: string }[];
}

// A monster in the bestiary. One not met yet is only a shadow, with no name.
export interface BestiaryEntry {
	known: boolean;
	name: string;
	stats: string;
	line: string;
	// Its picture: its sprite, moving through the frames of a row (its walk, unless
	// said), or a boss's own picture from the style sheet
	sprite?: string;
	row?: number;
	boss?: string;
}

const FADE_MS = 500;
const TAP = ['click', 'touchstart'];
// A picture is at most this big, a monster in it at most three times its size
const PICTURE = 64;
const MOST_GROWN = 3;
// A step of a monster's walk, which is the second row of its sprite
const STEP_MS = 160;
const WALK = 1;

// A box on the page
export interface Box {
	left: number;
	top: number;
	width: number;
	height: number;
}

// A record beside the game is this wide, at least and at most, and keeps this far from
// it and from the edges of the page
const BESIDE_MIN = 300;
const BESIDE_MAX = 420;
const GAP = 12;

// Where a record opens so that it hides none of the game: beside it, on whichever
// side of the page has room for it (the right first), from the top of the game down
// to the menu bar; or else, on a page with no room beside it (a phone), over the board.
export function recordPlace(game: Box, board: Box, page: { width: number; height: number }, menuBar: number): Box {
	const top = Math.max(GAP, game.top);
	const height = page.height - menuBar - GAP - top;
	const right = page.width - (game.left + game.width) - 2 * GAP;
	if (right >= BESIDE_MIN) {
		return { left: game.left + game.width + GAP, top, width: Math.min(BESIDE_MAX, right), height };
	}
	const left = game.left - 2 * GAP;
	if (left >= BESIDE_MIN) {
		const width = Math.min(BESIDE_MAX, left);
		return { left: game.left - GAP - width, top, width, height };
	}
	return { ...board };
}

// Puts an open record in its place
export function placeRecord(panel: HTMLElement, box: Box): void {
	panel.classList.add('placed');
	panel.style.left = box.left + 'px';
	panel.style.top = box.top + 'px';
	panel.style.width = box.width + 'px';
	panel.style.height = box.height + 'px';
}

// Opens a record over the game; onClose once it is closed
export function openRecord(parent: HTMLElement, title: string, list: HTMLElement, close: string, onClose: () => void): HTMLElement {
	list.classList.add('recordsList');
	const button = element('div', 'recordsClose litBorder', close);
	const panel = element('div', 'records hidden', element('div', 'recordsTitle', title), list, button);
	const listening = new AbortController();
	onPress(button, () => {
		if (listening.signal.aborted) {
			return false;
		}
		listening.abort();
		panel.classList.add('hidden');
		setTimeout(() => panel.remove(), FADE_MS);
		onClose();
		return false;
	}, TAP);
	// Scrolling the list is fine; nothing behind it reacts
	for (const type of TAP) {
		panel.addEventListener(type, (event) => event.stopPropagation(), { signal: listening.signal });
	}
	parent.append(panel);
	settle(panel);
	panel.classList.remove('hidden');
	return panel;
}

// The journal's chapters, newest first
export function journalList(entries: JournalEntry[], empty: string): HTMLElement {
	if (entries.length === 0) {
		return element('div', '', element('div', 'recordsEmpty', empty));
	}
	return element('div', '', ...entries.map((entry) => element('div', 'recordsEntry',
		element('div', 'recordsDay', entry.day),
		...entry.lines.map((line) => element('div', 'recordsLine', element('b', '', line.who + '：'), element('span', '', line.say))))));
}

// The bestiary's monsters, then its bosses
export function bestiaryList(entries: BestiaryEntry[]): HTMLElement {
	return element('div', '', ...entries.map((entry) => {
		const text = element('div', 'recordsText', element('div', 'recordsName', entry.known ? entry.name : '？？？'));
		if (entry.known) {
			text.append(element('div', 'recordsStats', entry.stats), element('div', 'recordsLine', entry.line));
		}
		return element('div', 'recordsEntry recordsMonster' + (entry.known ? '' : ' unknown'), picture(entry), text);
	}));
}

// A monster's picture: walking on the spot, from its sprite, grown or shrunk to fill
// the picture, in the middle of it (the style sheet runs the steps of its walk)
function picture(entry: BestiaryEntry): HTMLElement {
	if (entry.boss !== undefined) {
		return element('div', 'recordsPicture boss ' + entry.boss);
	}
	const frame = entry.known && entry.sprite !== undefined ? SPRITES[entry.sprite] : undefined;
	if (frame === undefined || entry.sprite === undefined) {
		return element('div', 'recordsPicture');
	}
	const sprite = element('div', 'recordsSprite');
	const first = iconPosition({ sprite: entry.sprite, row: entry.row ?? WALK });
	const [x, y] = first.split(' ');
	sprite.style.width = frame.width + 'px';
	sprite.style.height = frame.height + 'px';
	sprite.style.backgroundImage = iconImage(entry.sprite);
	sprite.style.backgroundPosition = first;
	sprite.style.setProperty('--walk-from', first);
	sprite.style.setProperty('--walk-to', (parseFloat(x) - frame.frames * frame.width) + 'px ' + y);
	sprite.style.setProperty('--walk-steps', String(frame.frames));
	sprite.style.setProperty('--walk-ms', frame.frames * STEP_MS + 'ms');
	sprite.style.transform = 'scale(' + Math.min(MOST_GROWN, PICTURE / Math.max(frame.width, frame.height)) + ')';
	return element('div', 'recordsPicture', sprite);
}
