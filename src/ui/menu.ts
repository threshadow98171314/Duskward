// The menu: a panel over the game, which waits while it is open. It holds the keeper's
// records, the volume of the music and the sounds, the difficulty, the language, the
// button to the other settings, the full screen and the way back to the title. The
// style sheet draws each part's heading from its data-heading, and puts the parts in
// their order.

import { element, onPress } from './dom.ts';
import { IconButton } from './buttons.ts';

const TAP = ['click'];

export class MenuPanel {
	// Behind the panel, over everything else: pressing it closes the menu
	private readonly shade = element('div', 'menuShade');
	private readonly panel: HTMLElement;
	private readonly parts = element('div', 'menuParts');

	constructor(parent: HTMLElement, title: string, close: string,
		private readonly onOpen: () => void, private readonly onClose: () => void) {
		this.panel = element('div', 'menuPanel', element('div', 'menuTop', element('div', 'menuTitle', title),
			new IconButton('menuClose', 'close', close, () => this.close()).element), this.parts);
		onPress(this.shade, () => {
			this.close();
			return false;
		}, TAP);
		parent.append(this.shade, this.panel);
	}

	isOpen(): boolean {
		return this.panel.classList.contains('open');
	}

	toggle(): void {
		if (this.isOpen()) {
			this.close();
		} else {
			this.show(true);
			this.onOpen();
		}
	}

	// Puts the menu away, if it is open
	close(): void {
		if (this.isOpen()) {
			this.show(false);
			this.onClose();
		}
	}

	// Adds a part to the menu
	add(part: HTMLElement): void {
		this.parts.append(part);
	}

	private show(open: boolean): void {
		this.shade.classList.toggle('open', open);
		this.panel.classList.toggle('open', open);
	}
}

// A part of the menu, under its heading if it has one
function submenu<K extends 'ul' | 'div'>(tag: K, className: string, heading: string, ...children: HTMLElement[]) {
	const part = element(tag, className + ' submenu', ...children);
	if (heading !== '') {
		part.dataset.heading = heading;
	}
	return part;
}

// Something in the menu to press
function choice(label: string, press: () => void, className = ''): HTMLElement {
	const button = element('li', ('litBorder ' + className).trim(), label);
	onPress(button, () => {
		press();
		return false;
	}, TAP);
	return button;
}

// The difficulty: the usual one, or casual play, the one in use picked out, with a
// word about what it changes
export function difficultyMenu(heading: string, names: { usual: string; casual: string; note: string }, casual: boolean,
	onChoose: (casual: boolean) => void): HTMLElement {
	const buttons: HTMLElement[] = [false, true].map((easy) => choice(easy ? names.casual : names.usual, () => {
		if (!buttons[Number(easy)].classList.contains('selected')) {
			pick(easy);
			onChoose(easy);
		}
	}));
	const pick = (easy: boolean) => buttons.forEach((button, i) => button.classList.toggle('selected', i === Number(easy)));
	pick(casual);
	return submenu('ul', 'difficulty', heading, ...buttons, element('div', 'menuNote', names.note));
}

// The languages, the one in use picked out
export function languageMenu(heading: string, languages: { code: string; name: string }[], current: string,
	onChoose: (code: string) => void): HTMLElement {
	return submenu('ul', 'language', heading, ...languages.map(({ code, name }) =>
		choice(name, () => onChoose(code), code === current ? 'selected' : '')));
}

// The settings: a button that opens them (see ./settings.ts)
export function settingsMenu(heading: string, label: string, open: () => void): HTMLElement {
	return submenu('ul', 'settingsMenu', heading, choice(label, open));
}

// The keeper's records to open
export function recordsMenu(heading: string, records: { label: string; open: () => void }[]): HTMLElement {
	return submenu('ul', 'recordsMenu', heading, ...records.map(({ label, open }) => choice(label, open)));
}

// The full screen; what the button says changes with what pressing it does
export function screenMenu(label: string, toggle: () => void): { element: HTMLElement; set: (label: string) => void } {
	const button = choice(label, toggle);
	return {
		element: submenu('ul', 'screenMenu', '', button),
		set: (says) => {
			button.textContent = says;
		},
	};
}

export interface HomeTexts {
	label: string;
	// What would be lost by leaving now
	ask: () => string;
	yes: string;
	no: string;
}

// The way back to the title, which asks first; reset() takes the question back
export function homeMenu(texts: HomeTexts, leave: () => void): { element: HTMLElement; reset: () => void } {
	const part = submenu('ul', 'homeMenu', '');
	const reset = () => part.replaceChildren(choice(texts.label, () => {
		part.replaceChildren(element('div', 'homeAsk', texts.ask()), choice(texts.yes, leave), choice(texts.no, reset));
	}));
	reset();
	return { element: part, reset };
}

export type Volume = 'music' | 'effects';

// The volume sliders, for the music and the sounds, each with its name and how loud it
// is. The change is heard while the slider moves.
export class VolumeSliders {
	readonly element: HTMLElement;
	private readonly sliders = new Map<Volume, { input: HTMLInputElement; level: HTMLElement }>();

	constructor(heading: string, names: Record<Volume, string>, private readonly onChange: (volume: Volume, level: number) => void) {
		this.element = submenu('div', 'volumeControls', heading, this.slider('music', names.music), this.slider('effects', names.effects));
	}

	// Shows a volume, from 0 to 1
	set(volume: Volume, level: number): void {
		const slider = this.sliders.get(volume);
		if (slider !== undefined) {
			slider.input.value = String(Math.round(level * 100));
			this.tell(volume);
		}
	}

	private slider(volume: Volume, name: string): HTMLElement {
		const input = element('input', 'volumeInput'), level = element('span', 'volumeLevel');
		input.type = 'range';
		input.min = '0';
		input.max = '100';
		input.step = '5';
		this.sliders.set(volume, { input, level });
		input.addEventListener('input', () => {
			this.tell(volume);
			this.onChange(volume, Number(input.value) / 100);
		});
		return element('label', volume + 'Volume volumeSlider', element('span', 'volumeName', name), input, level);
	}

	// How loud, in words, and as much of the track filled in
	private tell(volume: Volume): void {
		const { input, level } = this.sliders.get(volume) as { input: HTMLInputElement; level: HTMLElement };
		level.textContent = input.value + '%';
		input.style.setProperty('--level', input.value + '%');
	}
}
