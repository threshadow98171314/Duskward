import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EventManager from '../src/app/eventmanager.js';
import GameOptions from '../src/app/gameoptions.js';
import Graphics from '../src/app/graphics/graphics.js';
import SettingsPanel from '../src/app/graphics/settings.js';
import Settings from '../src/app/settings.js';
import TextStore from '../src/app/textStore.js';
import { installRow, settingsList } from '../src/ui/settings.ts';

function press(target: Element) {
	target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
}

describe('the settings', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		document.body.innerHTML = '<div id="hud"></div>';
		vi.spyOn(Graphics, 'closeMenu').mockImplementation(() => {});
		localStorage.clear();
	});

	afterEach(() => {
		vi.restoreAllMocks();
		vi.useRealTimers();
	});

	it('show a row for each, with the choice in use picked out, and say when another is pressed', () => {
		const changed: unknown[][] = [];
		const list = settingsList([
			{ key: 'speed', label: 'Speed', note: 'How fast', choices: [{ value: 1, label: 'Normal' }, { value: 2, label: 'Fast' }], value: 1 },
			{ key: 'tips', label: 'Tips', choices: [{ value: true, label: 'On' }, { value: false, label: 'Off' }], value: false },
		], (key, value) => changed.push([key, value]));
		const rows = [...list.querySelectorAll('.settingsRow')] as HTMLElement[];
		expect(rows.map((row) => row.dataset.setting)).toEqual(['speed', 'tips']);
		expect(rows[0].querySelector('.settingsNote')?.textContent).toBe('How fast');
		expect(rows[1].querySelector('.settingsNote')).toBeNull();
		const picked = (row: HTMLElement) => [...row.querySelectorAll('li')].map((choice) => choice.classList.contains('chosen'));
		expect(picked(rows[0])).toEqual([true, false]);
		expect(picked(rows[1])).toEqual([false, true]);
		press(rows[0].querySelectorAll('li')[1]);
		expect(picked(rows[0])).toEqual([false, true]);
		expect(changed).toEqual([['speed', 2]]);
	});

	it('stretch or shorten the animations by the speed chosen, and forget a speed no longer offered', () => {
		GameOptions.load();
		expect(Settings.get('animationSpeed')).toBe(1);
		expect(Settings.duration(400)).toBe(400);
		Settings.set('animationSpeed', 2);
		expect(Settings.duration(400)).toBe(200);
		Settings.set('animationSpeed', 0.75);
		expect(Settings.duration(300)).toBe(400);
		GameOptions.set('animationSpeed', 3);
		expect(Settings.get('animationSpeed')).toBe(1);
		Settings.set('animationSpeed', 1);
	});

	it('open from the menu over everything, keep what is chosen, and tell the game', () => {
		const texts = new TextStore('zh-TW');
		vi.spyOn(Graphics, 'getText').mockImplementation((...args: unknown[]) => texts.get(...(args as [string])));
		const added: HTMLElement[] = [];
		vi.spyOn(Graphics, 'addToMenu').mockImplementation((part: HTMLElement) => { added.push(part); });
		EventManager.init();
		const told: unknown[][] = [];
		EventManager.bind('settingChanged', (key: string, value: unknown) => told.push([key, value]));
		const held: string[] = [];
		EventManager.bind('hold', () => held.push('hold'));
		EventManager.bind('letGo', () => held.push('letGo'));
		GameOptions.load();
		SettingsPanel.init();

		// Until chosen, the hints and the tips are on
		expect(Settings.get('idleHints')).toBe(true);
		expect(Settings.get('mouseTips')).toBe(true);
		expect(added[0].className).toBe('settingsMenu submenu');
		press(added[0].querySelector('li') as Element);
		const panel = document.querySelector('#hud > .records.settingsPanel') as HTMLElement;
		expect(panel.querySelector('.recordsTitle')?.textContent).toBe('設定');
		expect([...panel.querySelectorAll('.settingsName')].map((name) => name.textContent)).toEqual(['動畫速度', '閒置提示', '說明提示', '色盲輔助圖樣']);
		expect(held).toEqual(['hold']);
		// Only one at a time
		press(added[0].querySelector('li') as Element);
		expect(document.querySelectorAll('.settingsPanel')).toHaveLength(1);

		press(panel.querySelector('[data-setting="mouseTips"] li:last-child') as Element);
		expect(Settings.get('mouseTips')).toBe(false);
		expect(JSON.parse(localStorage.gameOptions).mouseTips).toBe(false);
		expect(told).toEqual([['mouseTips', false]]);
		// The patterns, off until chosen, mark the page as soon as they are on
		expect(Settings.get('colorblindPatterns')).toBe(false);
		expect(document.body.classList.contains('patterns')).toBe(false);
		press(panel.querySelector('[data-setting="colorblindPatterns"] li:first-child') as Element);
		expect(document.body.classList.contains('patterns')).toBe(true);
		press(panel.querySelector('.recordsClose') as Element);
		expect(held).toEqual(['hold', 'letGo']);
	});

	it('show how to install the game: a button where the browser installs it, Safari’s way, or that it is done', () => {
		const texts = { label: 'Install', note: 'Play offline', button: 'Install now', safari: 'Share, then Add', installed: 'Done' };
		const installs: string[] = [];
		const row = installRow(texts, 'button', () => installs.push('install'));
		expect(row.dataset.setting).toBe('install');
		expect(row.querySelector('.settingsNote')?.textContent).toBe('Play offline');
		press(row.querySelector('li') as Element);
		expect(installs).toEqual(['install']);
		expect(installRow(texts, 'safari', () => {}).querySelector('.settingsHow')?.textContent).toBe('Share, then Add');
		expect(installRow(texts, 'installed', () => {}).querySelector('.settingsHow')?.textContent).toBe('Done');
	});

	// Last, as the page stays offered and installed after it
	it('offer to install the game at the foot of the panel once the browser can, and say when it is done', async () => {
		const texts = new TextStore('zh-TW');
		vi.spyOn(Graphics, 'getText').mockImplementation((...args: unknown[]) => texts.get(...(args as [string])));
		const added: HTMLElement[] = [];
		vi.spyOn(Graphics, 'addToMenu').mockImplementation((part: HTMLElement) => { added.push(part); });
		EventManager.init();
		GameOptions.load();
		SettingsPanel.init();
		press(added[0].querySelector('li') as Element);
		const panel = document.querySelector('#hud > .records.settingsPanel') as HTMLElement;
		// This browser has not offered to install it
		expect(panel.querySelector('[data-setting="install"]')).toBeNull();

		const prompted: string[] = [];
		window.dispatchEvent(Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
			prompt: async () => {
				prompted.push('prompt');
			},
			userChoice: Promise.resolve({ outcome: 'accepted' }),
		}));
		const row = panel.querySelector('[data-setting="install"]') as HTMLElement;
		expect(row.querySelector('.settingsName')?.textContent).toBe('安裝到裝置');
		expect(row.querySelector('li')?.textContent).toBe('安裝');
		press(row.querySelector('li') as Element);
		await vi.advanceTimersByTimeAsync(10);
		expect(prompted).toEqual(['prompt']);
		expect(panel.querySelector('[data-setting="install"] .settingsHow')?.textContent).toBe('已經裝好了。');
		press(panel.querySelector('.recordsClose') as Element);
	});
});
