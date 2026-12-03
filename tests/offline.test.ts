// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { fillWorker, filesToKeep } from '../src/platform/offline.ts';
import source from '../src/platform/sw.js?raw';

const BASE = 'https://example.test/Duskward/';
const FILES = ['assets/index-1.js', 'css/main.css', 'index.html'];

type Handler = (event: object) => void;
interface FakeRequest {
	url: string;
	method: string;
	mode: string;
	headers: Headers;
}

// A service worker's world, kept in memory: what it keeps, what it fetches, and
// whether there is a network
function world(version = 'v2', files = FILES) {
	const handlers: Record<string, Handler> = {};
	const stores = new Map<string, Map<string, Response>>();
	const fetched: string[] = [];
	const net = { online: true };
	const urlOf = (request: string | FakeRequest) => new URL(typeof request === 'string' ? request : request.url, BASE).href;
	const path = (url: string) => url.slice(BASE.length);

	async function fetch(request: string | FakeRequest): Promise<Response> {
		if (!net.online) {
			throw new TypeError('Failed to fetch');
		}
		const url = urlOf(request);
		fetched.push(path(url));
		// As some servers say of every file
		return new Response(path(url), { headers: { vary: 'Origin' } });
	}

	function store(name: string) {
		const kept = stores.get(name) ?? new Map<string, Response>();
		stores.set(name, kept);
		return {
			// A file said to vary with the request's origin is not found for a request
			// from elsewhere, unless the worker asks to ignore that
			match: async (request: string | FakeRequest, options?: { ignoreVary?: boolean }) => {
				const hit = kept.get(urlOf(request));
				const fromElsewhere = typeof request !== 'string' && request.headers.has('origin');
				return hit === undefined || (fromElsewhere && options?.ignoreVary !== true) ? undefined : hit.clone();
			},
			put: async (request: string | FakeRequest, response: Response) => {
				kept.set(urlOf(request), response);
			},
			addAll: async (requests: string[]) => {
				for (const request of requests) {
					kept.set(urlOf(request), await fetch(request));
				}
			},
		};
	}

	const caches = {
		open: async (name: string) => store(name),
		keys: async () => [...stores.keys()],
		delete: async (name: string) => stores.delete(name),
	};
	const self = {
		location: new URL('sw.js', BASE),
		addEventListener: (type: string, handler: Handler) => {
			handlers[type] = handler;
		},
		skipWaiting: async () => {},
		clients: { claim: async () => {} },
	};
	new Function('self', 'caches', 'fetch', fillWorker(source, version, files))(self, caches, fetch);

	// Runs an install, activate or message event to its end
	async function lifecycle(type: string, data?: unknown): Promise<void> {
		let done: Promise<unknown> = Promise.resolve();
		handlers[type]({ data, waitUntil: (promise: Promise<unknown>) => { done = promise; } });
		await done;
	}

	// What the page gets for a request: the worker's answer, or null if it leaves the request to the browser
	async function get(url: string, mode = 'cors', headers: Record<string, string> = {}): Promise<string | null> {
		const answer: { response?: Promise<Response> } = {};
		handlers.fetch({
			request: { url: new URL(url, BASE).href, method: 'GET', mode, headers: new Headers(headers) },
			respondWith: (response: Promise<Response>) => {
				answer.response = response;
			},
		});
		if (answer.response === undefined) {
			return null;
		}
		const response = await answer.response;
		return response.type === 'error' ? 'error' : response.text();
	}

	const keptIn = (name: string) => [...(stores.get(name)?.keys() ?? [])].map(path).sort();
	return { lifecycle, get, fetched, net, stores, keptIn, store };
}

describe('the build of the service worker', () => {
	it('keeps every file of the build but the sounds and the worker itself', () => {
		expect(filesToKeep(['index.html', 'audio\\click.ogg', 'assets\\index-1.js', 'sw.js', 'img/tiles.png', 'audio/theme-day.ogg']))
			.toEqual(['assets/index-1.js', 'img/tiles.png', 'index.html']);
	});

	it('fills in the version and the files, and stops if the worker has no place for them', () => {
		const filled = fillWorker(source, 'abc123', ['index.html']);
		expect(filled).toContain('const VERSION = "abc123";');
		expect(filled).toContain('const FILES = ["index.html"];');
		expect(() => fillWorker('self.addEventListener();', 'abc123', [])).toThrow();
	});
});

describe('the service worker', () => {
	it('keeps the files of its build when it is installed, and serves them without the network', async () => {
		const sw = world();
		await sw.lifecycle('install');
		expect(sw.fetched).toEqual(FILES);
		expect(sw.keptIn('duskward-v2')).toEqual(FILES);

		sw.net.online = false;
		// The page asks for its scripts with its origin, which the worker did not
		expect(await sw.get('assets/index-1.js', 'cors', { origin: 'https://example.test' })).toBe('assets/index-1.js');
		expect(await sw.get('css/main.css')).toBe('css/main.css');
		expect(sw.fetched).toEqual(FILES);
	});

	it('keeps a sound once it has been heard, and plays it again without the network', async () => {
		const sw = world();
		await sw.lifecycle('install');
		expect(sw.keptIn('duskward-sounds')).toEqual([]);
		expect(await sw.get('audio/click.ogg')).toBe('audio/click.ogg');
		expect(sw.fetched.at(-1)).toBe('audio/click.ogg');
		expect(sw.keptIn('duskward-sounds')).toEqual(['audio/click.ogg']);

		sw.net.online = false;
		expect(await sw.get('audio/click.ogg')).toBe('audio/click.ogg');
		// One never heard cannot be played
		await expect(sw.get('audio/theme-night.ogg')).rejects.toThrow();
	});

	it('keeps the sounds the page heard before it took over, once the page names them', async () => {
		const sw = world();
		await sw.lifecycle('install');
		await sw.store('duskward-sounds').put('audio/open.ogg', new Response('kept already'));
		sw.fetched.length = 0;
		await sw.lifecycle('message', { keep: [BASE + 'audio/click.ogg', BASE + 'audio/open.ogg',
			'https://elsewhere.test/audio/theirs.ogg', BASE + 'img/tiles.png'] });
		expect(sw.fetched).toEqual(['audio/click.ogg']);
		expect(sw.keptIn('duskward-sounds')).toEqual(['audio/click.ogg', 'audio/open.ogg']);

		// Anything else said to it is let be
		await sw.lifecycle('message', 'hello');
		expect(sw.keptIn('duskward-sounds')).toEqual(['audio/click.ogg', 'audio/open.ogg']);
	});

	it('brings the page from the network while there is one, and the one it kept when there is none', async () => {
		const sw = world();
		await sw.lifecycle('install');
		sw.fetched.length = 0;
		expect(await sw.get('./?silent', 'navigate')).toBe('?silent');
		expect(sw.fetched).toEqual(['?silent']);

		sw.net.online = false;
		expect(await sw.get('./?silent', 'navigate')).toBe('index.html');
	});

	it('lets the files of an earlier version go once it takes over, but not the sounds', async () => {
		const sw = world('v2');
		await sw.store('duskward-v1').put('index.html', new Response('old'));
		await sw.store('duskward-sounds').put('audio/click.ogg', new Response('click'));
		await sw.store('someone-else').put('page', new Response('theirs'));
		await sw.lifecycle('install');
		await sw.lifecycle('activate');
		expect([...sw.stores.keys()].sort()).toEqual(['duskward-sounds', 'duskward-v2', 'someone-else']);
	});

	it('leaves other sites, and parts of a file, to the browser', async () => {
		const sw = world();
		expect(await sw.get('https://elsewhere.test/font.woff')).toBeNull();
		expect(await sw.get('audio/theme-day.mp3', 'no-cors', { range: 'bytes=0-' })).toBeNull();
	});
});
