// The time of day, where it can be read at a glance: which day it is, whether it is
// day, dusk or night, and how many moves are left of it, as a number and as a row of
// marks, one for each move, spent from the left as the sun (or the moon) crosses the
// sky. The last marks of a day are the dusk's.

import { element } from './dom.ts';

export type TimeOfDay = 'day' | 'dusk' | 'night' | 'held';

export interface ClockView {
	time: TimeOfDay;
	// Which day it is, and the time of it, in words
	day: string;
	name: string;
	// How many moves are left, out of how many, and the word for them; how many of
	// the last ones are dusk's
	left: number;
	total: number;
	moves: string;
	dusk: number;
}

const TIMES: TimeOfDay[] = ['day', 'dusk', 'night', 'held'];

export class ClockCard {
	private readonly card: HTMLElement;
	private readonly day = element('div', 'clockDay');
	private readonly name = element('div', 'clockName');
	private readonly left = element('b');
	private readonly moves = element('span');
	private readonly bar = element('div', 'clockBar');

	constructor(parent: HTMLElement) {
		this.card = element('div', 'clockCard', element('div', 'clockFace'),
			element('div', 'clockWords', this.day, this.name), element('div', 'clockLeft', this.left, this.moves), this.bar);
		parent.append(this.card);
	}

	show(view: ClockView): void {
		for (const time of TIMES) {
			this.card.classList.toggle(time, time === view.time);
		}
		this.day.textContent = view.day;
		this.name.textContent = view.name;
		// While a boss holds back the dawn, no number says when it comes
		this.left.textContent = view.time === 'held' ? '' : String(view.left);
		this.moves.textContent = view.time === 'held' ? '' : view.moves;
		while (this.bar.children.length > view.total) {
			this.bar.lastElementChild?.remove();
		}
		while (this.bar.children.length < view.total) {
			this.bar.append(element('i'));
		}
		[...this.bar.children].forEach((mark, i) => {
			mark.className = (i < view.total - view.left ? 'spent' : '') + (i >= view.total - view.dusk ? ' duskMark' : '');
		});
	}
}
