// What the keeper works towards next: the building, and its materials, each with how
// much of it is there, as a bar and as a number, and how much is on its way. Pressing
// it asks which building should come first, while there is more than one to choose from.

import { element, onPress } from './dom.ts';

export interface NextBar {
	// The material, for its colour, and in words
	kind: string;
	label: string;
	blocks: number;
	// How much of it is there, and on its way, from 0 to 1
	share: number;
	waiting: number;
}

export interface NextView {
	heading: string;
	name: string;
	// Whether the keeper was asked to see to it first
	asked: boolean;
	bars: NextBar[];
	// What pressing it does, if anything
	action: string | null;
}

export class NextCard {
	private readonly card: HTMLElement;

	constructor(parent: HTMLElement, onAsk: () => void) {
		this.card = element('div', 'nextCard hidden');
		parent.append(this.card);
		onPress(this.card, () => {
			if (this.card.classList.contains('choosable')) {
				onAsk();
			}
			return false;
		}, ['click']);
	}

	// Null once there is nothing left to build
	show(view: NextView | null): void {
		this.card.classList.toggle('hidden', view === null);
		this.card.classList.toggle('choosable', view !== null && view.action !== null);
		if (view === null) {
			return;
		}
		const name = element('div', 'nextName', view.name);
		if (view.asked) {
			name.prepend(element('span', 'star'));
		}
		this.card.replaceChildren(element('div', 'nextHeading', view.heading), name,
			element('div', 'nextBars', ...view.bars.map((bar) => {
				const has = element('i', 'has'), waits = element('i', 'waits');
				has.style.width = bar.share * 100 + '%';
				waits.style.width = Math.min(1 - bar.share, bar.waiting) * 100 + '%';
				return element('div', 'nextBar ' + bar.kind, element('span', 'swatch'), element('span', 'nextKind', bar.label),
					element('span', 'nextTrack', has, waits), element('span', 'nextCount', Math.round(bar.share * bar.blocks) + '/' + bar.blocks));
			})));
		if (view.action !== null) {
			this.card.append(element('div', 'nextAction', view.action));
		}
	}
}
