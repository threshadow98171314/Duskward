import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The sounds, on a page whose files take a moment to come. Each test loads the game's
// modules afresh, since the sounds are set up once per page.
const DOWNLOAD_MS = 100;

let requested: string[];
let started: FakeSource[];
let played: FakeAudio[];
const contexts: FakeContext[] = [];

// Web Audio that only notes what it is asked to play
class FakeGain {
	gain = { value: 1 };
	connect(): void {}
}

class FakeSource {
	buffer: string | null = null;
	loop = false;
	onended: (() => void) | null = null;
	output: FakeGain | null = null;
	connect(node: FakeGain): void {
		this.output = node;
	}
	start(): void {
		started.push(this);
	}
	stop(): void {}
}

class FakeContext {
	state = 'suspended';
	destination = {};
	constructor() {
		contexts.push(this);
	}
	createGain(): FakeGain {
		return new FakeGain();
	}
	createBufferSource(): FakeSource {
		return new FakeSource();
	}
	// A file decodes into a buffer named after it
	decodeAudioData(data: string, done: (buffer: string) => void): void {
		done(data);
	}
	resume(): void {
		this.state = 'running';
	}
}

// Files that cannot come: no network (and never kept), or not there
const unreachable = new Set<string>();
const missing = new Set<string>();

class FakeRequest {
	url = '';
	status = 0;
	response: string | null = null;
	responseType = '';
	onload: (() => void) | null = null;
	onerror: (() => void) | null = null;
	open(_method: string, url: string): void {
		this.url = url;
	}
	send(): void {
		requested.push(this.url);
		setTimeout(() => {
			if (unreachable.has(this.url)) {
				this.onerror?.();
				return;
			}
			this.status = missing.has(this.url) ? 404 : 200;
			this.response = this.url;
			this.onload?.();
		}, DOWNLOAD_MS);
	}
}

// Audio elements, for a browser without Web Audio
class FakeAudio extends EventTarget {
	volume = 1;
	loop = false;
	paused = true;
	constructor(readonly src = '') {
		super();
		if (src !== '') {
			requested.push(src);
			setTimeout(() => this.dispatchEvent(new Event('canplaythrough')), DOWNLOAD_MS);
		}
	}
	canPlayType(): string {
		return 'probably';
	}
	play(): Promise<void> {
		this.paused = false;
		played.push(this);
		return Promise.resolve();
	}
	pause(): void {
		this.paused = true;
	}
	cloneNode(): FakeAudio {
		return new FakeAudio();
	}
}

const music = (): string[] => requested.filter((file) => file.includes('theme'));

async function loadGame(night = false) {
	vi.resetModules();
	const { default: GameAudio } = await import('../src/app/audio/audio.js');
	const { default: EventManager } = await import('../src/app/eventmanager.js');
	const { default: Engine } = await import('../src/app/engine.js');
	vi.spyOn(Engine, 'isNight').mockReturnValue(night);
	EventManager.init();
	return { GameAudio, EventManager };
}

beforeEach(() => {
	vi.useFakeTimers();
	requested = [];
	started = [];
	played = [];
	unreachable.clear();
	missing.clear();
	vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('probably');
});

afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

describe('the sounds, with Web Audio', () => {
	beforeEach(() => {
		vi.stubGlobal('AudioContext', FakeContext);
		vi.stubGlobal('XMLHttpRequest', FakeRequest);
	});

	it('only wait for the sound effects before a game can start', async () => {
		const { GameAudio } = await loadGame();
		GameAudio.init();
		expect(requested.length).toBeGreaterThan(20);
		expect(music()).toEqual([]);
		expect(GameAudio.isReady()).toBe(false);

		vi.advanceTimersByTime(DOWNLOAD_MS);
		expect(GameAudio.isReady()).toBe(true);
	});

	it('give up at once on a sound that cannot come, so that the game does not wait for it', async () => {
		const { GameAudio } = await loadGame();
		unreachable.add('audio/click.ogg');
		missing.add('audio/heal.ogg');
		vi.spyOn(console, 'log').mockImplementation(() => {});
		GameAudio.init();
		vi.advanceTimersByTime(DOWNLOAD_MS);
		expect(GameAudio.isReady()).toBe(true);
	});

	it('bring the music in the background once a game starts: the day, then the night, then the boss', async () => {
		const { GameAudio, EventManager } = await loadGame();
		GameAudio.init();
		vi.advanceTimersByTime(DOWNLOAD_MS);
		expect(music()).toEqual([]);

		EventManager.trigger('gameLoaded');
		vi.advanceTimersByTime(1);
		expect(music()).toEqual(['audio/theme-day-0.ogg']);
		vi.advanceTimersByTime(10_000);
		expect(music()).toEqual(['audio/theme-day-0.ogg', 'audio/theme-day-1.ogg', 'audio/theme-night.ogg',
			'audio/theme-day-2.ogg', 'audio/theme-boss.ogg', 'audio/theme-day-3.ogg']);
	});

	it('play the music asked for before it came as soon as it comes, and only once', async () => {
		const { GameAudio, EventManager } = await loadGame();
		GameAudio.init();
		vi.advanceTimersByTime(DOWNLOAD_MS);
		const effects = started.length;

		// The day breaks before any music has come
		EventManager.trigger('dayBreak');
		EventManager.trigger('gameLoaded');
		expect(started).toHaveLength(effects);

		// The day's first part starts as soon as it comes; the other parts do not start it over
		vi.advanceTimersByTime(DOWNLOAD_MS + 1);
		expect(started.slice(effects).map((source) => source.buffer)).toEqual(['audio/theme-day-0.ogg']);
		vi.advanceTimersByTime(10_000);
		const playing = started.slice(effects);
		expect(playing.map((source) => source.buffer)).toEqual(['audio/theme-day-0.ogg', 'audio/theme-night.ogg']);

		// The night's plays along, silent until night falls; the boss's waits for the boss
		expect(playing[0].output?.gain.value).toBe(1);
		expect(playing[1].output?.gain.value).toBe(0);

		// Then the day's goes on from part to part
		playing[0].onended?.();
		expect(started.at(-1)?.buffer).toBe('audio/theme-day-1.ogg');
	});

	it('load the music only once, however many games are played', async () => {
		const { GameAudio, EventManager } = await loadGame();
		GameAudio.init();
		vi.advanceTimersByTime(DOWNLOAD_MS);
		EventManager.trigger('gameLoaded');
		vi.advanceTimersByTime(10_000);
		expect(music()).toHaveLength(6);

		EventManager.init();
		GameAudio.init();
		EventManager.trigger('gameLoaded');
		vi.advanceTimersByTime(10_000);
		expect(music()).toHaveLength(6);
	});

	it('load no music when the page asks for none', async () => {
		const { GameAudio, EventManager } = await loadGame();
		GameAudio.init({ nomusic: true });
		vi.advanceTimersByTime(DOWNLOAD_MS);
		expect(GameAudio.isReady()).toBe(true);
		EventManager.trigger('gameLoaded');
		vi.advanceTimersByTime(10_000);
		expect(music()).toEqual([]);
	});

	it('let the sound out at the first press, as browsers keep a page quiet until then', async () => {
		const { GameAudio } = await loadGame();
		GameAudio.init();
		const context = contexts.at(-1)!;
		expect(context.state).toBe('suspended');

		document.dispatchEvent(new Event('pointerdown'));
		expect(context.state).toBe('running');

		// Only the first: the page stays as it is after that
		context.state = 'suspended';
		document.dispatchEvent(new Event('keydown'));
		expect(context.state).toBe('suspended');
	});
});

describe('the sounds, with only audio elements', () => {
	beforeEach(() => {
		vi.stubGlobal('Audio', FakeAudio);
	});

	it('play the music asked for before it came as soon as it comes, silent if it is not its time', async () => {
		const { GameAudio, EventManager } = await loadGame();
		GameAudio.init();
		vi.advanceTimersByTime(DOWNLOAD_MS);
		expect(GameAudio.isReady()).toBe(true);
		expect(music()).toEqual([]);

		EventManager.trigger('dayBreak');
		EventManager.trigger('gameLoaded');
		vi.advanceTimersByTime(DOWNLOAD_MS + 1);
		const tunes = (): FakeAudio[] => played.filter((audio) => audio.src.includes('theme'));
		expect(tunes().map((audio) => audio.src)).toEqual(['audio/theme-day.ogg']);

		vi.advanceTimersByTime(10_000);
		expect(music()).toEqual(['audio/theme-day.ogg', 'audio/theme-night.ogg', 'audio/theme-boss.ogg']);
		expect(tunes().map((audio) => [audio.src, audio.volume, audio.loop])).toEqual([
			['audio/theme-day.ogg', 1, true],
			['audio/theme-night.ogg', 0, true],
		]);
	});
});
