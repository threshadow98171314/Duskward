// The vows a keeper can take on as New Game+ begins (see src/core/vows.ts). Sera
// puts them over the end of the game, each as a card with what it asks and what it
// gives, and the keeper takes on as many as they like, or none, and begins. What the
// vows picked come to is added up as they are picked. The keeper can also turn back.

import { element, onPress, pressedIn, settle } from './dom.ts';

export interface VowCard {
	id: string;
	name: string;
	asks: string;
	gives: string;
}

export interface VowOffer {
	speaker: string;
	text: string;
	vows: VowCard[];
	// Picked as the panel opens: the vows of the game before, say
	picked: readonly string[];
	// What the vows picked come to, in words
	total: (picked: string[]) => string;
	begin: string;
	back: string;
}

const FADE_MS = 500;
// A finger on the panel may be scrolling it, on a short screen: only a tap, which
// clicks, picks a vow
const PICK = ['click'];

// Shows the vows; done with those taken on, in the order they are listed, or with
// null if the keeper turned back
export function chooseVows(parent: HTMLElement, offer: VowOffer, done: (vows: string[] | null) => void): HTMLElement {
	const listed = offer.vows.map((vow) => vow.id);
	const picked = new Set(offer.picked.filter((id) => listed.includes(id)));
	const chosen = () => listed.filter((id) => picked.has(id));

	const cards = offer.vows.map((vow) => {
		const card = element('div', 'choiceCard vowCard', element('div', 'cardName', vow.name),
			element('div', 'cardPrice', vow.asks), element('div', 'cardGift', vow.gives));
		card.dataset.vow = vow.id;
		return card;
	});
	const total = element('div', 'vowTotal');
	const show = () => {
		for (const card of cards) {
			card.classList.toggle('picked', picked.has(card.dataset.vow ?? ''));
		}
		total.textContent = offer.total(chosen());
	};
	const panel = element('div', 'duskChoice centered vowChoice hidden',
		element('div', 'choiceSpeaker', offer.speaker), element('div', 'choiceText', offer.text),
		element('div', 'vowCards', ...cards),
		element('div', 'vowEnd', total,
			element('div', 'panelButton vowBegin', offer.begin), element('div', 'choiceSkip', offer.back)));
	show();

	const listening = new AbortController();
	const close = (vows: string[] | null) => {
		listening.abort();
		panel.classList.add('hidden');
		setTimeout(() => panel.remove(), FADE_MS);
		done(vows);
	};
	onPress(panel, (event) => {
		const card = pressedIn(panel, event, '.vowCard');
		if (card !== null) {
			const id = card.dataset.vow ?? '';
			if (picked.has(id)) {
				picked.delete(id);
			} else {
				picked.add(id);
			}
			show();
			return false;
		}
		if (pressedIn(panel, event, '.vowBegin') !== null) {
			close(chosen());
			return false;
		}
		if (pressedIn(panel, event, '.choiceSkip') !== null) {
			close(null);
			return false;
		}
		return true;
	}, PICK, listening.signal);
	// Nothing behind the panel reacts to it
	for (const type of ['click', 'touchstart']) {
		panel.addEventListener(type, (event) => event.stopPropagation(), { signal: listening.signal });
	}

	parent.append(panel);
	settle(panel);
	panel.classList.remove('hidden');
	return panel;
}
