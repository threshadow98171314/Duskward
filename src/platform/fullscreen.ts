// Showing the game on the whole screen, where the browser can. Safari on an iPad
// still knows it by an older name; an iPhone does not have it for pages at all, and
// a game installed on a phone has the whole screen already.

import { ownsScreen } from './install.ts';

interface OlderDocument extends Document {
	webkitFullscreenEnabled?: boolean;
	webkitFullscreenElement?: Element | null;
	webkitExitFullscreen?: () => void;
}

interface OlderElement extends HTMLElement {
	webkitRequestFullscreen?: () => void;
}

export class Fullscreen {
	constructor(private readonly page: Document) {}

	// Whether the browser can show the page on the whole screen
	possible(): boolean {
		const page = this.page as OlderDocument;
		const view = this.page.defaultView;
		return !(view !== null && ownsScreen(view)) && (page.fullscreenEnabled === true || page.webkitFullscreenEnabled === true);
	}

	on(): boolean {
		const page = this.page as OlderDocument;
		return (page.fullscreenElement ?? page.webkitFullscreenElement ?? null) !== null;
	}

	// Goes to the whole screen, or back to the window. The browser may refuse, such as
	// when no one has pressed anything: then nothing changes.
	async toggle(): Promise<void> {
		const page = this.page as OlderDocument;
		const root = this.page.documentElement as OlderElement;
		try {
			if (this.on()) {
				await (page.exitFullscreen !== undefined ? page.exitFullscreen() : page.webkitExitFullscreen?.());
			} else {
				await (root.requestFullscreen !== undefined ? root.requestFullscreen({ navigationUI: 'hide' }) : root.webkitRequestFullscreen?.());
			}
		} catch {
			// It stays as it is
		}
	}

	// Calls back whenever the page goes to the whole screen or back, however it was asked to
	onChange(changed: () => void): void {
		for (const type of ['fullscreenchange', 'webkitfullscreenchange']) {
			this.page.addEventListener(type, changed);
		}
	}
}
