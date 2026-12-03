import { describe, expect, it } from 'vitest';
import { Installer } from '../src/platform/install.ts';

const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';

// A window as the installer sees it: the browser, and whether the game was opened from the home screen
function page(userAgent = CHROME, opts: { touch?: number; standalone?: boolean; iosStandalone?: boolean } = {}): Window {
	return Object.assign(new EventTarget(), {
		navigator: { userAgent, maxTouchPoints: opts.touch ?? 0, standalone: opts.iosStandalone },
		matchMedia: (query: string) => ({ matches: query === '(display-mode: standalone)' && opts.standalone === true }),
	}) as unknown as Window;
}

// The browser's offer to install the game, and the player's answer to it
function offer(outcome: 'accepted' | 'dismissed') {
	const prompted: string[] = [];
	const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
		prompt: async () => {
			prompted.push('prompt');
		},
		userChoice: Promise.resolve({ outcome }),
	});
	return { event, prompted };
}

describe('installing the game', () => {
	it('offers nothing where the browser does not install it', () => {
		expect(new Installer(page()).way()).toBe('none');
	});

	it('keeps the browser’s offer for its own button, instead of the browser’s banner', () => {
		const win = page();
		const installer = new Installer(win);
		let changes = 0;
		installer.onChange(() => changes++);
		const { event } = offer('accepted');
		win.dispatchEvent(event);
		expect(event.defaultPrevented).toBe(true);
		expect(installer.way()).toBe('button');
		expect(changes).toBe(1);
	});

	it('installs once the player says yes', async () => {
		const win = page();
		const installer = new Installer(win);
		const { event, prompted } = offer('accepted');
		win.dispatchEvent(event);
		expect(await installer.install()).toBe(true);
		expect(prompted).toEqual(['prompt']);
		expect(installer.way()).toBe('installed');
	});

	it('has no button once the player says no, until the browser offers again', async () => {
		const win = page();
		const installer = new Installer(win);
		win.dispatchEvent(offer('dismissed').event);
		expect(await installer.install()).toBe(false);
		expect(installer.way()).toBe('none');
		expect(await installer.install()).toBe(false);
		win.dispatchEvent(offer('accepted').event);
		expect(installer.way()).toBe('button');
	});

	it('shows Safari’s way on an iPhone or an iPad, which says it is a Mac with a touch screen', () => {
		expect(new Installer(page(IPHONE)).way()).toBe('safari');
		expect(new Installer(page(MAC, { touch: 5 })).way()).toBe('safari');
		expect(new Installer(page(MAC)).way()).toBe('none');
	});

	it('knows when it is installed: opened from the home screen, or just installed', () => {
		expect(new Installer(page(CHROME, { standalone: true })).way()).toBe('installed');
		expect(new Installer(page(IPHONE, { iosStandalone: true })).way()).toBe('installed');
		const win = page();
		const installer = new Installer(win);
		win.dispatchEvent(offer('accepted').event);
		win.dispatchEvent(new Event('appinstalled'));
		expect(installer.way()).toBe('installed');
	});
});
