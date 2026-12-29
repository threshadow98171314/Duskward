// Installing the game as an app on the device it is played on. A browser that can
// install it offers to, before the page asks (beforeinstallprompt): the game keeps
// that offer for the button in the settings panel, rather than the browser's own
// banner over the game. Safari on an iPhone or iPad makes no such offer; the game is
// added to the home screen from its share menu instead.

// What can be done about it here: the button, Safari's way, nothing more (it is
// installed, and this is it), or nothing at all (this browser does not install it)
export type InstallWay = 'button' | 'safari' | 'installed' | 'none';

// The offer (BeforeInstallPromptEvent, not in every browser's types yet)
interface InstallOffer extends Event {
	prompt(): Promise<unknown>;
	readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export class Installer {
	private offer: InstallOffer | null = null;
	private installed: boolean;
	private readonly listeners: (() => void)[] = [];

	constructor(private readonly win: Window) {
		this.installed = runsInstalled(win);
		win.addEventListener('beforeinstallprompt', (event) => {
			event.preventDefault();
			this.offer = event as InstallOffer;
			this.changed();
		});
		win.addEventListener('appinstalled', () => {
			this.offer = null;
			this.installed = true;
			this.changed();
		});
	}

	way(): InstallWay {
		if (this.installed) {
			return 'installed';
		}
		if (this.offer !== null) {
			return 'button';
		}
		return isAppleTouch(this.win.navigator) ? 'safari' : 'none';
	}

	// Asks the browser to install the game; whether the player said yes. An offer is
	// good for one answer: the browser may make another later.
	async install(): Promise<boolean> {
		const offer = this.offer;
		if (offer === null) {
			return false;
		}
		this.offer = null;
		await offer.prompt();
		const accepted = (await offer.userChoice).outcome === 'accepted';
		if (accepted) {
			this.installed = true;
		}
		this.changed();
		return accepted;
	}

	// Called whenever the way changes
	onChange(listener: () => void): void {
		this.listeners.push(listener);
	}

	private changed(): void {
		this.listeners.forEach((listener) => listener());
	}
}

// Opened from the home screen, as an app: in a window of its own, or on the whole
// screen without having asked for it there
function runsInstalled(win: Window): boolean {
	return win.matchMedia?.('(display-mode: standalone)').matches === true
		|| (win.navigator as Navigator & { standalone?: boolean }).standalone === true
		|| ownsScreen(win);
}

// An app on a phone has the whole screen from the start (see the manifest). A page in a
// tab can go there too, but only by asking; on a computer it is the person who took it there.
export function ownsScreen(win: Window): boolean {
	return win.matchMedia?.('(display-mode: fullscreen) and (pointer: coarse)').matches === true
		&& !win.document?.fullscreenElement;
}

// An iPhone or an iPad (which says it is a Mac, but has a touch screen)
function isAppleTouch(nav: Navigator): boolean {
	return /iPhone|iPad|iPod/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1);
}
