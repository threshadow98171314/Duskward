// The result of today's challenge (see src/core/daily.ts), over the game once it is
// over: how it went, what each part of the score came to, how it stands against
// the day's best, and the result written out to copy and share. From here the
// keeper can try the day again, or go back to the title.

import { element, onPress, settle } from './dom.ts';

export interface DailyResultView {
	heading: string;
	outcome: string;
	vow: string;
	// Each part of the score: what was counted, how many, and the points it made
	rows: { label: string; count: number; points: number }[];
	total: string;
	best: string;
	share: string;
	copy: string;
	copied: string;
	copyFailed: string;
	again: string;
	toTitle: string;
}

export interface DailyResultActions {
	// Copies the text out, and says whether it could
	copy(text: string): Promise<boolean>;
	again(): void;
	toTitle(): void;
}

const FADE_MS = 500;
// A finger on the panel may be scrolling it, on a short screen: only a tap, which clicks, presses
const PRESS = ['click'];

export function showDailyResult(parent: HTMLElement, view: DailyResultView, actions: DailyResultActions): HTMLElement {
	const share = element('textarea', 'dailyShare');
	share.value = view.share;
	share.readOnly = true;
	share.rows = view.share.split('\n').length;
	const copy = element('div', 'panelButton dailyCopy', view.copy);
	const again = element('div', 'panelButton dailyAgain', view.again);
	const toTitle = element('div', 'choiceSkip dailyToTitle', view.toTitle);
	// How it went, and what to do next: one under the other, or side by side where the
	// window is too low for that
	const panel = element('div', 'duskChoice centered dailyResult hidden',
		element('div', 'dailyHow',
			element('div', 'choiceSpeaker', view.heading),
			element('div', 'dailyOutcome', view.outcome),
			element('div', 'choiceNote', view.vow),
			element('div', 'dailyTally', ...view.rows.map(({ label, count, points }) =>
				element('div', 'dailyRow', element('span', 'dailyLabel', label), element('span', 'dailyCount', String(count)),
					element('span', 'dailyPoints', '+' + points)))),
			element('div', 'dailyTotal', view.total),
			element('div', 'dailyBest', view.best)),
		element('div', 'dailyNext', share, copy, again, toTitle));

	// The text is selected first, so it can be copied by hand if nothing else works
	onPress(copy, () => {
		share.focus();
		share.select();
		if (copySelection()) {
			copy.textContent = view.copied;
		} else {
			void actions.copy(view.share).then((copied) => {
				copy.textContent = copied ? view.copied : view.copyFailed;
			});
		}
		return false;
	}, PRESS);
	const leave = (then: () => void) => {
		panel.classList.add('hidden');
		setTimeout(() => panel.remove(), FADE_MS);
		then();
	};
	onPress(again, () => {
		leave(actions.again);
		return false;
	}, PRESS);
	onPress(toTitle, () => {
		leave(actions.toTitle);
		return false;
	}, PRESS);
	// Nothing behind the panel reacts to it
	for (const type of ['click', 'touchstart']) {
		panel.addEventListener(type, (event) => event.stopPropagation());
	}

	parent.append(panel);
	settle(panel);
	panel.classList.remove('hidden');
	return panel;
}

// Copies what is selected, the way pages have long been able to
function copySelection(): boolean {
	try {
		return document.execCommand('copy');
	} catch {
		return false;
	}
}

// Copies text through the clipboard, if the page may use it
export async function copyText(text: string): Promise<boolean> {
	try {
		if (typeof navigator !== 'undefined' && navigator.clipboard !== undefined) {
			await navigator.clipboard.writeText(text);
			return true;
		}
	} catch {
		// Not allowed here; the keeper can still select the text
	}
	return false;
}
