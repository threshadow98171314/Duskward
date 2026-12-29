// The magic button beside the board, filling with mana and glowing once it is full.
// Pressed, it opens the list of spells, each with its name and what it does, and
// pressing one casts it, if there is mana enough; pressing anything else closes the
// list. Beside it, the lasting effects of spells and skills, each flashing as it runs
// out.

import { element, onPress, PRESS, pressedIn, settle } from './dom.ts';

const SHOW_MS = 100;
// The list fades before it is put away
const CLOSE_MS = 200;
// A lasting effect flashes for its last few seconds
const EXPIRING_MS = 3000;

// A spell in the list, its name and what it does in words
export interface SpellEntry {
	name: string;
	label: string;
	text: string;
}

export interface MagicOptions {
	spells: () => SpellEntry[];
	// Whether there is mana enough to cast a spell, and what the list says about it
	canCast: () => boolean;
	hint: (canCast: boolean) => string;
	onCast: (spell: string) => void;
	// The game waits while the player reads
	onOpen?: () => void;
	onClose?: () => void;
}

export class MagicMenu {
	private magic: HTMLElement | null = null;
	private list: HTMLElement | null = null;
	private open = false;
	private putAway = 0;

	constructor(private readonly panel: HTMLElement, private readonly options: MagicOptions) {}

	// The mana, also in words: the button fills up, and glows once it is full. The
	// button comes up the first time.
	setMana(current: number, total: number, label = ''): void {
		const magic = this.card();
		magic.dataset.label = label;
		magic.querySelector(':scope > .button')?.classList.toggle('full', current === total);
		(magic.querySelector('.inner > div') as HTMLElement).style.height = Math.ceil(current / total * 100) + '%';
	}

	isOpen(): boolean {
		return this.open;
	}

	close(): void {
		if (!this.open) {
			return;
		}
		this.open = false;
		this.card().classList.remove('open');
		const list = this.list;
		this.putAway = window.setTimeout(() => list?.remove(), CLOSE_MS);
		PRESS.forEach((type) => document.removeEventListener(type, this.elsewhere, true));
		this.options.onClose?.();
	}

	// The list opens beside the button
	private show(): void {
		clearTimeout(this.putAway);
		this.list?.remove();
		const canCast = this.options.canCast();
		this.list = element('div', 'spells' + (canCast ? '' : ' waiting'),
			element('div', 'spellHint', this.options.hint(canCast)),
			...this.options.spells().map(({ name, label, text }) => {
				const spell = element('div', 'spell', element('div', 'spellIcon ' + name),
					element('div', 'spellName', label), element('div', 'spellText', text));
				spell.dataset.spell = name;
				return spell;
			}));
		this.card().append(this.list);
		// Over the button, or under it where the list would leave the window at the top
		this.list.classList.toggle('under', this.list.getBoundingClientRect().top < 0);
		settle(this.list);
		this.card().classList.add('open');
		this.open = true;
		PRESS.forEach((type) => document.addEventListener(type, this.elsewhere, true));
		this.options.onOpen?.();
	}

	// Something else was pressed: the list closes
	private readonly elsewhere = (event: Event): void => {
		if (!(event.target instanceof Node && this.card().contains(event.target))) {
			this.close();
		}
	};

	private card(): HTMLElement {
		if (this.magic === null) {
			const magic = this.magic = element('div', 'hidden magic',
				element('div', 'button litBorder', element('div', 'inner', element('div'))));
			this.panel.append(magic);
			setTimeout(() => magic.classList.remove('hidden'), SHOW_MS);
			onPress(magic, (event) => {
				const spell = pressedIn(magic, event, '.spell');
				if (spell !== null) {
					// The spells of a list fading away cannot be cast
					if (this.open && this.options.canCast()) {
						this.close();
						this.options.onCast(spell.dataset.spell ?? '');
					}
				} else if (this.open) {
					this.close();
				} else {
					this.show();
				}
				return false;
			}, ['click']);
		}
		return this.magic;
	}
}

// The lasting effects beside the magic button
export class LastingEffects {
	private column: HTMLElement | null = null;

	constructor(private readonly panel: HTMLElement) {}

	// An effect starts, or starts over: its icon shows until it is over, flashing at the end
	add(className: string, duration: number): void {
		const column = this.states();
		column.querySelector(':scope > .' + className)?.remove();
		const icon = element('div', className);
		column.append(icon);
		setTimeout(() => icon.classList.add('expiring'), duration - EXPIRING_MS);
		setTimeout(() => icon.remove(), duration);
	}

	// An effect is cut short
	remove(className: string): void {
		this.states().querySelector(':scope > .' + className)?.remove();
	}

	private states(): HTMLElement {
		if (this.column === null) {
			this.column = element('div', 'states');
			this.panel.append(this.column);
		}
		return this.column;
	}
}
