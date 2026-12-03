// The crash screen comes first, so it also covers errors while the game loads
import '../ui/crash-guard.ts';
import { installIcons } from '../ui/icons.ts';
import Engine from './engine.js';

// The interface's icons, placed from the sprite list
installIcons(document);

// Initialize the board
Engine.init();

// Once the game has been opened, it plays without the network too (src/platform/sw.js).
// On the first visit the sounds start coming before the worker takes over, and do not
// come through it: they are named to it, those heard by then as soon as it takes over,
// and the rest as each comes.
function keepSounds(entries) {
	var worker = navigator.serviceWorker.controller;
	var sounds = entries.map(function(entry) {
		return entry.name;
	}).filter(function(url) {
		return url.indexOf('/audio/') >= 0;
	});
	if(worker && sounds.length > 0) {
		worker.postMessage({ keep: sounds });
	}
}

if(import.meta.env.PROD && 'serviceWorker' in navigator) {
	navigator.serviceWorker.addEventListener('controllerchange', function() {
		keepSounds(performance.getEntriesByType('resource'));
	});
	if(typeof PerformanceObserver !== 'undefined') {
		new PerformanceObserver(function(list) {
			keepSounds(list.getEntries());
		}).observe({ type: 'resource' });
	}
	window.addEventListener('load', function() {
		navigator.serviceWorker.register('./sw.js').catch(function(error) {
			console.log('The game cannot be kept for playing offline: ' + error);
		});
	});
}
