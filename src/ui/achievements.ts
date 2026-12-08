// Achievements as the player sees them: a word that comes up over the world as one
// is earned, and the list of them all in the records. A medal from the icon sheet
// marks each: gold once earned, grey until then.

import { element, settle } from './dom.ts';

// An achievement in the records: what it is called and what it asks, and the day it
// was earned, or null. One kept secret and not yet earned comes as '？？？'.
export interface AchievementEntry {
	name: string;
	text: string;
	earned: string | null;
}

// A word stays up this long, then fades
const SHOW_MS = 3500;
const FADE_MS = 500;

// The records' list: how many are earned, then every achievement in order
export function achievementList(entries: AchievementEntry[], summary: string): HTMLElement {
	return element('div', '', element('div', 'recordsSummary', summary), ...entries.map((entry) => {
		const text = element('div', 'recordsText', element('div', 'recordsName', entry.name), element('div', 'recordsLine', entry.text));
		if (entry.earned !== null) {
			text.append(element('div', 'recordsDay', entry.earned));
		}
		return element('div', 'recordsEntry recordsAchievement' + (entry.earned === null ? ' unknown' : ''),
			element('div', entry.earned === null ? 'medal locked' : 'medal'), text);
	}));
}

// Words over the world, one after another: a heading, and what was earned
export class AchievementToasts {
	private readonly waiting: [string, string][] = [];
	private showing = false;

	// The world can be made anew while a word waits, so it is asked for each time
	constructor(private readonly parent: () => HTMLElement | null) {}

	show(heading: string, line: string): void {
		this.waiting.push([heading, line]);
		if (!this.showing) {
			this.next();
		}
	}

	private next(): void {
		const words = this.waiting.shift();
		const parent = this.parent();
		this.showing = words !== undefined && parent !== null;
		if (!this.showing || words === undefined || parent === null) {
			return;
		}
		const toast = element('div', 'achievementToast hidden', element('div', 'medal'),
			element('div', 'achievementWords', element('div', 'achievementHeading', words[0]), element('div', 'achievementName', words[1])));
		parent.append(toast);
		settle(toast);
		toast.classList.remove('hidden');
		setTimeout(() => toast.classList.add('hidden'), SHOW_MS);
		setTimeout(() => {
			toast.remove();
			this.next();
		}, SHOW_MS + FADE_MS);
	}
}
