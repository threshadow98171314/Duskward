import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IconButton } from '../src/ui/buttons.ts';
import { Inventory } from '../src/ui/inventory.ts';
import { LastingEffects, MagicMenu } from '../src/ui/magic.ts';
import { SkillBar } from '../src/ui/skills.ts';

function board(): HTMLElement {
	document.body.innerHTML = '<div class="gameBoard"></div>';
	return document.querySelector('.gameBoard') as HTMLElement;
}

// Presses an element; whether the press went on to the page
function press(target: Element, type = 'click'): boolean {
	let reachedPage = false;
	const onPage = () => {
		reachedPage = true;
	};
	document.body.addEventListener(type, onPage);
	target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
	document.body.removeEventListener(type, onPage);
	return reachedPage;
}

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
});

describe('the inventory', () => {
	it('fades in with a button for each item, a pip for each one held', () => {
		const used: string[] = [];
		const inventory = new Inventory(board(), (item) => used.push(item));
		inventory.set('healthPotion', 2, false);
		inventory.set('dawnHeart', 1, true);
		const row = document.querySelector('.inventory') as HTMLElement;
		expect(row.className).toBe('hidden inventory litBorder');
		vi.advanceTimersByTime(100);
		expect(row.className).toBe('inventory litBorder');
		const [potion, heart] = [...row.children] as HTMLElement[];
		expect(potion.className).toBe('button litBorder healthPotion charge_2');
		expect(potion.children).toHaveLength(4);
		expect(heart.className).toBe('button litBorder dawnHeart large charge_1');
		expect(heart.children).toHaveLength(2);
		inventory.set('healthPotion', 1, false);
		expect(potion.className).toBe('button litBorder healthPotion charge_1');
	});

	it('uses an item pressed, and keeps the press to itself', () => {
		const used: string[] = [];
		const inventory = new Inventory(board(), (item) => used.push(item));
		inventory.set('bomb', 1, false);
		const bomb = document.querySelector('.button.bomb') as HTMLElement;
		expect(press(bomb.firstElementChild as Element)).toBe(false);
		expect(press(bomb)).toBe(false);
		expect(used).toEqual(['bomb', 'bomb']);
		// A finger or a mouse coming down is not a press yet
		press(bomb, 'mousedown');
		press(bomb, 'touchstart');
		expect(used).toHaveLength(2);
		// Between the buttons, the press goes on
		expect(press(document.querySelector('.inventory') as Element)).toBe(true);
		expect(used).toHaveLength(2);
	});

	it('names its items, where there is room for the names', () => {
		const inventory = new Inventory(board(), () => {}, (item) => 'a ' + item);
		inventory.set('bomb', 1, false);
		expect((document.querySelector('.button.bomb') as HTMLElement).dataset.name).toBe('a bomb');
	});
});

describe('a button with a picture', () => {
	it('says in words what it does, and does it once clicked', () => {
		const done: string[] = [];
		const button = new IconButton('pauseButton', 'pause', 'Pause', () => done.push('pressed'));
		document.body.append(button.element);
		expect(button.element.className).toBe('iconButton pauseButton');
		expect([button.element.title, button.element.getAttribute('aria-label')]).toEqual(['Pause', 'Pause']);
		expect(press(button.element)).toBe(false);
		expect(done).toEqual(['pressed']);
		const drawn = button.element.querySelector('path')?.getAttribute('d');
		button.set('play', 'Go on');
		expect(button.element.title).toBe('Go on');
		expect(button.element.querySelectorAll('svg')).toHaveLength(1);
		expect(button.element.querySelector('path')?.getAttribute('d')).not.toBe(drawn);
	});
});

describe('the magic button', () => {
	function magic(mana = { enough: true }) {
		const done: string[] = [];
		const menu = new MagicMenu(board(), {
			spells: () => ['resetBoard', 'haste'].map((name) => ({ name, label: 'The ' + name, text: 'What it does' })),
			canCast: () => mana.enough,
			hint: (canCast) => canCast ? 'Pick one' : 'Not enough',
			onCast: (spell) => done.push(spell),
			onOpen: () => done.push('open'),
			onClose: () => done.push('close'),
		});
		menu.setMana(4, 10, 'Crystals 4/10');
		const card = document.querySelector('.magic') as HTMLElement;
		return { menu, done, card, button: card.querySelector('.button') as HTMLElement };
	}

	it('fills with mana, and glows once it is full', () => {
		const { menu, button } = magic();
		expect((button.querySelector('.inner > div') as HTMLElement).style.height).toBe('40%');
		expect(button.classList.contains('full')).toBe(false);
		menu.setMana(10, 10);
		expect(button.classList.contains('full')).toBe(true);
		expect(document.querySelector('.magic')?.className).toBe('hidden magic');
		vi.advanceTimersByTime(100);
		expect(document.querySelector('.magic')?.className).toBe('magic');
	});

	it('opens the list of spells, each in words, casts the one pressed, and closes', () => {
		const { menu, done, card, button } = magic();
		expect(card.dataset.label).toBe('Crystals 4/10');
		expect(press(button)).toBe(false);
		expect(menu.isOpen()).toBe(true);
		expect(card.classList.contains('open')).toBe(true);
		const list = card.querySelector('.spells') as HTMLElement;
		expect(list.className).toBe('spells');
		expect(list.querySelector('.spellHint')?.textContent).toBe('Pick one');
		const haste = list.querySelector('[data-spell="haste"]') as HTMLElement;
		expect(haste.querySelector('.spellIcon')?.className).toBe('spellIcon haste');
		expect([...haste.children].map((part) => part.textContent)).toEqual(['', 'The haste', 'What it does']);
		// The list is put away before the spell is cast, so the game goes on first
		press(haste.lastElementChild as Element);
		expect(done).toEqual(['open', 'close', 'haste']);
		expect(menu.isOpen()).toBe(false);
		// The spells fade before they are put away, and cannot be cast meanwhile
		press(haste);
		expect(done).toHaveLength(3);
		vi.advanceTimersByTime(200);
		expect(card.querySelector('.spells')).toBeNull();
	});

	it('still opens without mana for a spell, to be read, but casts none', () => {
		const { menu, done, card, button } = magic({ enough: false });
		press(button);
		expect(card.querySelector('.spells')?.className).toBe('spells waiting');
		expect(card.querySelector('.spellHint')?.textContent).toBe('Not enough');
		press(card.querySelector('.spell') as Element);
		expect(menu.isOpen()).toBe(true);
		expect(done).toEqual(['open']);
	});

	it('closes when it is pressed again, or anything else is', () => {
		const { menu, done, card, button } = magic();
		press(button);
		press(card);
		expect(menu.isOpen()).toBe(false);
		press(button);
		press(card.querySelector('.spell') as Element, 'mousedown');
		expect(menu.isOpen()).toBe(true);
		press(document.body, 'touchstart');
		expect(menu.isOpen()).toBe(false);
		// Once shut, it has nothing more to say
		press(document.body, 'mousedown');
		menu.close();
		expect(done).toEqual(['open', 'close', 'open', 'close']);
	});

	it('has only one list when it opens again while the last one fades', () => {
		const { menu, card, button } = magic();
		press(button);
		menu.close();
		vi.advanceTimersByTime(100);
		press(button);
		vi.advanceTimersByTime(200);
		expect(menu.isOpen()).toBe(true);
		expect(card.querySelectorAll('.spells > .spell')).toHaveLength(2);
	});
});

describe('the lasting effects', () => {
	it('show while they last, flashing for the last three seconds, and start over when renewed', () => {
		const effects = new LastingEffects(board());
		effects.add('haste', 10000);
		const states = document.querySelector('.states') as HTMLElement;
		vi.advanceTimersByTime(7000);
		expect(states.querySelector('.haste')?.className).toBe('haste expiring');
		effects.add('haste', 10000);
		expect(states.children).toHaveLength(1);
		expect(states.querySelector('.haste')?.className).toBe('haste');
		effects.add('frozen', 8000);
		effects.remove('frozen');
		expect(states.querySelector('.frozen')).toBeNull();
		vi.advanceTimersByTime(10000);
		expect(states.children).toHaveLength(0);
	});
});

describe('the dusk skills', () => {
	it('show the skills that can be cast, ready once the gauge is full', () => {
		const cast: string[] = [];
		const skills = new SkillBar(board(), (skill) => cast.push(skill));
		skills.setGauge(3, 10);
		expect(document.querySelector('.duskSkills')).toBeNull();
		skills.setSkills([{ name: 'dawnlight', label: 'Dawnlight' }, { name: 'timelamp', label: 'Timelamp' }]);
		const bar = document.querySelector('.duskSkills') as HTMLElement;
		vi.advanceTimersByTime(100);
		expect(bar.className).toBe('duskSkills');
		expect([...bar.querySelectorAll('.skill')].map((skill) => skill.textContent)).toEqual(['Dawnlight', 'Timelamp']);
		skills.setGauge(10, 10);
		expect((bar.querySelector('.duskGauge .fill') as HTMLElement).style.width).toBe('100%');
		expect(bar.classList.contains('ready')).toBe(true);
		expect(press(bar.querySelector('.skill.timelamp') as Element, 'click')).toBe(false);
		expect(cast).toEqual(['timelamp']);
	});
});
