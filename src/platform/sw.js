// The service worker, which lets the game play without the network once it has been
// opened. When it is installed it keeps every file of its build but the sounds; each
// sound is kept once it has been heard, and stays from one version to the next. The
// page itself comes from the network while there is one, so that a new version shows
// at once, and from what was kept when there is none.
//
// The build writes this file out as sw.js, with its version and files filled in
// (src/platform/offline.ts, vite.config.ts); the page registers it (src/app/main.js).

const VERSION = 'dev';
const FILES = [];

const GAME = 'duskward-' + VERSION;
const SOUNDS = 'duskward-sounds';
// A file is the same whoever asks for it: a server may say it varies with where the
// request came from (Vary: Origin), and the page's scripts are asked for differently
// than the worker asked for them when it kept them
const SAME = { ignoreVary: true };

self.addEventListener('install', (event) => {
	event.waitUntil(caches.open(GAME)
		.then((cache) => cache.addAll(FILES))
		.then(() => self.skipWaiting()));
});

// An earlier version's files go once this one takes over; the sounds stay
self.addEventListener('activate', (event) => {
	event.waitUntil(caches.keys()
		.then((names) => Promise.all(names
			.filter((name) => name.startsWith('duskward-') && name !== GAME && name !== SOUNDS)
			.map((name) => caches.delete(name))))
		.then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
	const request = event.request;
	const url = new URL(request.url);
	// Only the game's own files; and a part of a file (which an audio element may ask
	// for) the browser fetches itself
	if (request.method !== 'GET' || url.origin !== self.location.origin || request.headers.has('range')) {
		return;
	}
	if (request.mode === 'navigate') {
		event.respondWith(page(request));
	} else if (isSound(url)) {
		event.respondWith(kept(SOUNDS, request));
	} else {
		event.respondWith(kept(GAME, request));
	}
});

// On the first visit the page hears its sounds before this worker takes over; it
// names them once the worker has, to be kept from the browser's cache or the network
self.addEventListener('message', (event) => {
	const urls = event.data && Array.isArray(event.data.keep) ? event.data.keep : [];
	event.waitUntil(caches.open(SOUNDS).then((cache) => Promise.all(urls
		.filter((url) => isSound(new URL(url, self.location.href)))
		.map((url) => cache.match(url, SAME)
			.then((hit) => hit || fetch(url).then((response) => response.ok ? cache.put(url, response) : null))
			.catch(() => null)))));
});

function isSound(url) {
	return url.origin === self.location.origin && url.pathname.includes('/audio/');
}

// The page from the network, or the one this version kept
function page(request) {
	return fetch(request).catch(() => caches.open(GAME)
		.then((cache) => cache.match('index.html', SAME))
		.then((kept) => kept || Response.error()));
}

// A file as it was kept, or from the network, to be kept from then on
function kept(name, request) {
	return caches.open(name).then((cache) => cache.match(request, SAME).then((hit) => hit || fetch(request).then((response) => {
		if (response.ok) {
			cache.put(request, response.clone());
		}
		return response;
	})));
}
