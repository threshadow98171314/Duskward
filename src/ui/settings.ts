// The settings, in a panel opened from the menu (see openRecord in ./records.ts):
// one row for each, with what it does and the choices for it, the one in use picked
// out ('chosen': the page's 'selected' frames whatever it is on). Choosing one says
// so at once; the panel stays open for the next.

import type { InstallWay } from '../platform/install.ts';
import { element, onPress } from './dom.ts';

const TAP = ['click', 'touchstart'];

export interface Setting {
	key: string;
	label: string;
	// What it does, in a line under its name
	note?: string;
	choices: { value: unknown; label: string }[];
	value: unknown;
}

// The rows of the settings; onChange(key, value) once a choice is pressed
export function settingsList(settings: Setting[], onChange: (key: string, value: unknown) => void): HTMLElement {
	return element('div', 'settingsList', ...settings.map((setting) => {
		const label = element('div', 'settingsLabel', element('div', 'settingsName', setting.label));
		if (setting.note !== undefined) {
			label.append(element('div', 'settingsNote', setting.note));
		}
		const choices = element('ul', 'settingsChoices');
		setting.choices.forEach(({ value, label: text }) => {
			const choice = element('li', value === setting.value ? 'chosen' : '', text);
			choice.dataset.value = String(value);
			onPress(choice, () => {
				choices.querySelectorAll('li').forEach((other) => other.classList.toggle('chosen', other === choice));
				onChange(setting.key, value);
				return false;
			}, TAP);
			choices.append(choice);
		});
		const row = element('div', 'settingsRow', label, choices);
		row.dataset.setting = setting.key;
		return row;
	}));
}

// Installing the game as an app (src/platform/install.ts)
export interface InstallTexts {
	label: string;
	note: string;
	button: string;
	safari: string;
	installed: string;
}

// The row at the foot of the panel for installing the game: a button where the
// browser installs it, how to in Safari on an iPhone or iPad, or that it is done
export function installRow(texts: InstallTexts, way: Exclude<InstallWay, 'none'>, onInstall: () => void): HTMLElement {
	const label = element('div', 'settingsLabel', element('div', 'settingsName', texts.label),
		element('div', 'settingsNote', texts.note));
	let how: HTMLElement;
	if (way === 'button') {
		const button = element('li', '', texts.button);
		onPress(button, () => {
			onInstall();
			return false;
		}, TAP);
		how = element('ul', 'settingsChoices', button);
	} else {
		how = element('div', 'settingsHow', way === 'safari' ? texts.safari : texts.installed);
	}
	const row = element('div', 'settingsRow', label, how);
	row.dataset.setting = 'install';
	return row;
}
