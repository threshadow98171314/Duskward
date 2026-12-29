import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EndScreen } from '../src/ui/ending.ts';
import { difficultyMenu, homeMenu, languageMenu, MenuPanel, recordsMenu, screenMenu, settingsMenu, VolumeSliders } from '../src/ui/menu.ts';
import { bestiaryList, journalList, openRecord } from '../src/ui/records.ts';
import { TitleScreen } from '../src/ui/title.ts';

const TEXTS = {
	newGame: 'New game', import: 'Import', export: 'Export', delete: 'Delete', confirm: 'OK', cancel: 'Cancel',
	importCode: 'Paste a code', exportCode: 'Copy this code', areYouSure: 'Sure?', importInvalid: 'Not a save',
	day: (day: number) => 'Day ' + day,
};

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
	document.body.innerHTML = '';
});

afterEach(() => {
	vi.useRealTimers();
});

describe('the title screen', () => {
	function title() {
		document.body.innerHTML = '<div id="loadingScreen"><div class="saveSpinner"></div></div>';
		const screen = document.getElementById('loadingScreen') as HTMLElement;
		const done: string[] = [];
		const titleScreen = new TitleScreen(screen, TEXTS, {
			choose: (slot) => done.push('choose ' + slot),
			exportCode: (slot) => 'CODE' + slot,
			importCode: (slot, code) => done.push('import ' + slot + ' ' + code),
			remove: (slot) => done.push('remove ' + slot),
		});
		titleScreen.show('The last lamp', [{ maxHealth: 30, day: 4, prestiged: true }, null, null]);
		return { screen, done, titleScreen, slots: () => [...screen.querySelectorAll('.saveSlots > .saveSlot')] as HTMLElement[] };
	}

	it('shows a slot for each saved game, with its hearts and its day', () => {
		const { screen, slots } = title();
		expect(screen.querySelector('.saveSpinner')?.className).toBe('saveSpinner hidden');
		expect(screen.querySelector('.subtitle')?.textContent).toBe('The last lamp');
		const [saved, empty] = slots();
		expect(saved.querySelectorAll('.slotSide > .full.heart > .mask')).toHaveLength(3);
		expect(saved.querySelector('.day')?.textContent).toBe('Day 4');
		expect(saved.querySelector('.day > .star')).not.toBeNull();
		expect([...saved.querySelectorAll('.buttons > li')].map((button) => button.className + ':' + (button as HTMLElement).title))
			.toEqual(['export:Export', 'delete:Delete']);
		expect(empty.className).toBe('saveSlot empty');
		expect(empty.querySelector('.slotSide')?.firstChild?.textContent).toBe('New game');
	});

	it('starts the game in a slot pressed, and fades away', () => {
		const { screen, done, slots } = title();
		press(slots()[1]);
		expect(done).toEqual(['choose 1']);
		expect(screen.classList.contains('hidden')).toBe(true);
		vi.advanceTimersByTime(1000);
		expect(screen.isConnected).toBe(false);
	});

	it('starts the game only once, and on the click: a finger coming down may yet scroll', () => {
		const { done, slots } = title();
		press(slots()[1], 'touchstart');
		expect(done).toEqual([]);
		press(slots()[1]);
		press(slots()[2]);
		expect(done).toEqual(['choose 1']);
	});

	it('turns a slot over to copy its code out, and back', () => {
		const { done, slots } = title();
		const saved = slots()[0];
		expect(press(saved.querySelector('.export') as Element)).toBe(false);
		expect(saved.className).toBe('saveSlot bigView flipped');
		const code = saved.querySelector('.infoSide textarea') as HTMLTextAreaElement;
		expect(code.value).toBe('CODE0');
		expect(code.readOnly).toBe(true);
		// Pressing the back starts nothing
		press(saved.querySelector('.labelText') as Element);
		expect(done).toEqual([]);
		press(saved.querySelector('.infoSide .confirm') as Element);
		expect(saved.className).toBe('saveSlot bigView');
		vi.advanceTimersByTime(500);
		expect(saved.className).toBe('saveSlot');
		expect(saved.querySelector('.infoSide')?.children).toHaveLength(0);
	});

	it('brings a code into an empty slot, and says so when it holds no save', () => {
		const { done, slots, titleScreen } = title();
		const empty = slots()[2];
		press(empty.querySelector('.import') as Element);
		(empty.querySelector('textarea') as HTMLTextAreaElement).value = 'abc';
		press(empty.querySelector('.infoSide .confirm') as Element);
		expect(done).toEqual(['import 2 abc']);
		titleScreen.rejectImport(2);
		expect(empty.querySelector('.labelText')?.textContent).toBe('Not a save');
		titleScreen.replace(2, { maxHealth: 10, day: 1, prestiged: false });
		expect(slots()[2].className).toBe('saveSlot');
		expect(slots()[2].querySelectorAll('.full.heart')).toHaveLength(1);
	});

	it('deletes a game once that is confirmed', () => {
		const { done, slots } = title();
		press(slots()[0].querySelector('.delete') as Element);
		expect(slots()[0].className).toBe('saveSlot confirmDelete flipped');
		expect(slots()[0].querySelector('.confirmText')?.textContent).toBe('Sure?');
		press(slots()[0].querySelector('.infoSide .confirm') as Element);
		expect(done).toEqual(['remove 0']);
		expect(slots()[0].className).toBe('saveSlot empty');
	});
});

describe('the end screen', () => {
	it('comes down with the counts of the game, fresh each time', () => {
		const chosen: string[] = [];
		const end = new EndScreen(document.body, { clear: 'Clear', continue: 'Play on', newGamePlus: 'Again' },
			() => chosen.push('continue'), () => chosen.push('again'));
		end.show([['Killed', 12], ['Days', 30]]);
		const panel = document.getElementById('endGame') as HTMLElement;
		expect(panel.className).toBe('down');
		expect(panel.querySelector('h2')?.textContent).toBe('Clear');
		expect([...panel.querySelectorAll('.counts > li')].map((count) => count.textContent)).toEqual(['Killed12', 'Days30']);
		press(panel.querySelector('.menu > li') as Element);
		expect(chosen).toEqual(['continue']);
		end.hide();
		expect(panel.className).toBe('');
		end.show([['Killed', 40]]);
		expect([...panel.querySelectorAll('.counts > li')].map((count) => count.textContent)).toEqual(['Killed40']);
	});
});

describe('the menu', () => {
	it('opens over the game, and closes with its button or a press beside it', () => {
		const told: string[] = [];
		const menu = new MenuPanel(document.body, 'Menu', 'Close', () => told.push('open'), () => told.push('close'));
		const panel = document.querySelector('.menuPanel') as HTMLElement, shade = document.querySelector('.menuShade') as HTMLElement;
		expect(panel.querySelector('.menuTitle')?.textContent).toBe('Menu');
		menu.add(document.createElement('hr'));
		expect(panel.querySelector('.menuParts > hr')).not.toBeNull();
		menu.toggle();
		expect([menu.isOpen(), panel.className, shade.className]).toEqual([true, 'menuPanel open', 'menuShade open']);
		press(panel.querySelector('.menuClose') as Element);
		expect(menu.isOpen()).toBe(false);
		menu.toggle();
		expect(press(shade)).toBe(false);
		// Shut already, it has nothing more to say
		menu.close();
		expect(told).toEqual(['open', 'close', 'open', 'close']);
	});

	it('picks the difficulty, and a language', () => {
		const picked: boolean[] = [];
		const difficulty = difficultyMenu('Difficulty', { usual: 'Normal', casual: 'Casual', note: 'Weaker monsters' }, false,
			(casual) => picked.push(casual));
		document.body.append(difficulty);
		expect(difficulty.dataset.heading).toBe('Difficulty');
		expect(difficulty.querySelector('.menuNote')?.textContent).toBe('Weaker monsters');
		const [usual, casual] = [...difficulty.querySelectorAll('li')];
		press(usual);
		press(casual);
		press(casual);
		expect(picked).toEqual([true]);
		expect([usual, casual].map((choice) => choice.className)).toEqual(['litBorder', 'litBorder selected']);
		const chosen: string[] = [];
		const languages = languageMenu('Language', [{ code: 'zh-TW', name: '繁體中文' }, { code: 'en', name: 'English' }], 'zh-TW',
			(code) => chosen.push(code));
		document.body.append(languages);
		expect([...languages.children].map((choice) => choice.className)).toEqual(['litBorder selected', 'litBorder']);
		expect(press(languages.children[1])).toBe(false);
		expect(chosen).toEqual(['en']);
	});

	it('opens the records', () => {
		const opened: string[] = [];
		const records = recordsMenu('Records', [{ label: 'Journal', open: () => opened.push('journal') }]);
		document.body.append(records);
		press(records.children[0]);
		expect(opened).toEqual(['journal']);
	});

	it('goes to the whole screen and back, its button saying which', () => {
		let pressed = 0;
		const screen = screenMenu('Whole screen', () => pressed++);
		document.body.append(screen.element);
		press(screen.element.children[0]);
		screen.set('Back to the window');
		expect([pressed, screen.element.textContent]).toEqual([1, 'Back to the window']);
	});

	it('goes back to the title only once that is confirmed', () => {
		let left = 0;
		const home = homeMenu({ label: 'To the title', ask: () => 'Unsaved!', yes: 'Leave', no: 'Stay' }, () => left++);
		document.body.append(home.element);
		press(home.element.children[0]);
		expect([...home.element.children].map((part) => part.textContent)).toEqual(['Unsaved!', 'Leave', 'Stay']);
		press(home.element.children[2]);
		expect(home.element.textContent).toBe('To the title');
		press(home.element.children[0]);
		// The menu closed on the question takes it back
		home.reset();
		expect(home.element.textContent).toBe('To the title');
		press(home.element.children[0]);
		press(home.element.children[1]);
		expect(left).toBe(1);
	});

	it('opens the settings, from beside the languages', () => {
		let opened = 0;
		const settings = settingsMenu('Settings', 'Game settings', () => opened++);
		document.body.append(settings);
		expect(settings.className).toBe('settingsMenu submenu');
		expect(settings.dataset.heading).toBe('Settings');
		expect(press(settings.children[0])).toBe(false);
		expect(opened).toBe(1);
	});

	it('sets a volume as its slider moves, and says how loud it is', () => {
		const changed: string[] = [];
		const sliders = new VolumeSliders('Volume', { music: 'Music', effects: 'Sounds' },
			(volume, level) => changed.push(volume + ' ' + level));
		document.body.append(sliders.element);
		expect(sliders.element.dataset.heading).toBe('Volume');
		sliders.set('music', 1);
		sliders.set('effects', 0.5);
		const effects = sliders.element.querySelector('.effectsVolume') as HTMLElement;
		const input = effects.querySelector('input') as HTMLInputElement;
		expect([input.type, input.value, effects.textContent]).toEqual(['range', '50', 'Sounds50%']);
		// Shown, not changed
		expect(changed).toEqual([]);
		input.value = '25';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		expect(changed).toEqual(['effects 0.25']);
		expect(effects.textContent).toBe('Sounds25%');
		expect(input.style.getPropertyValue('--level')).toBe('25%');
	});
});

describe('the records', () => {
	it('open over the game, and close with their button', () => {
		const closed: string[] = [];
		const panel = openRecord(document.body, 'Journal', journalList([
			{ day: 'Day 2', lines: [{ who: 'Sera', say: 'Hold the lamp.' }] },
		], 'Nothing yet'), 'Close', () => closed.push('closed'));
		expect(panel.className).toBe('records');
		expect(panel.querySelector('.recordsLine')?.textContent).toBe('Sera：Hold the lamp.');
		// Presses inside go no further
		expect(press(panel.querySelector('.recordsList') as Element)).toBe(false);
		press(panel.querySelector('.recordsClose') as Element);
		press(panel.querySelector('.recordsClose') as Element);
		expect(closed).toEqual(['closed']);
		vi.advanceTimersByTime(500);
		expect(panel.isConnected).toBe(false);
	});

	it('say when the journal is empty, and show only shadows of monsters not met', () => {
		expect(journalList([], 'Nothing yet').textContent).toBe('Nothing yet');
		const list = bestiaryList([
			{ known: true, name: 'Rat', stats: 'HP 5', line: 'Small.', sprite: 'rat' },
			{ known: false, name: 'Lich', stats: 'HP 50', line: 'Cold.', sprite: 'lich' },
			{ known: true, name: 'Dawnwyrm', stats: 'HP 400', line: 'Fallen.', sprite: 'dragonhead', row: 0 },
			{ known: true, name: 'Eclipse', stats: 'HP 900', line: 'Hungry.', boss: 'eclipse' },
		]);
		const [rat, lich, dragon, eclipse] = [...list.children] as HTMLElement[];
		const sprite = rat.querySelector('.recordsSprite') as HTMLElement;
		expect(sprite.style.backgroundImage).toContain('img/monsters.png');
		expect(rat.querySelector('.recordsStats')?.textContent).toBe('HP 5');
		expect(lich.className).toBe('recordsEntry recordsMonster unknown');
		expect(lich.querySelector('.recordsName')?.textContent).toBe('？？？');
		// Its shape is there, for the style sheet to darken
		expect(lich.querySelector('.recordsSprite')).not.toBeNull();
		expect(lich.querySelector('.recordsStats')).toBeNull();
		expect(dragon.querySelector('.recordsSprite')?.getAttribute('style')).toContain('dragonsprite.png');
		expect(eclipse.querySelector('.recordsPicture')?.className).toBe('recordsPicture boss eclipse');
	});

	it('show each monster walking on the spot, grown or shrunk to fill its picture', () => {
		const list = bestiaryList([
			{ known: true, name: 'Rat', stats: 'HP 5', line: 'Small.', sprite: 'rat' },
			{ known: true, name: 'Rotwalker', stats: 'HP 4', line: 'Slow.', sprite: 'zombie' },
			{ known: true, name: 'Dawnwyrm', stats: 'HP 400', line: 'Fallen.', sprite: 'dragonhead', row: 0 },
		]);
		const [rat, zombie, dragon] = [...list.querySelectorAll('.recordsSprite')] as HTMLElement[];
		// The rat (40 by 13) walks along its second row, four steps of 40 pixels
		expect(rat.style.getPropertyValue('--walk-from')).toBe('0px -3800px');
		expect(rat.style.getPropertyValue('--walk-to')).toBe('-160px -3800px');
		expect(rat.style.getPropertyValue('--walk-steps')).toBe('4');
		expect(rat.style.transform).toBe('scale(1.6)');
		// A small one grows no more than three times
		expect(zombie.style.transform).toBe('scale(2)');
		// The Dawnwyrm's head (81 by 30) moves along its first row, three steps
		expect(dragon.style.getPropertyValue('--walk-from')).toBe('0px -1640px');
		expect(dragon.style.getPropertyValue('--walk-steps')).toBe('3');
		expect(parseFloat(dragon.style.transform.slice(6))).toBeCloseTo(64 / 81);
	});
});
