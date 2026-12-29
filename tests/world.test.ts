import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EventManager from '../src/app/eventmanager.js';
import GameState from '../src/app/gamestate.js';
import Graphics from '../src/app/graphics/graphics.js';
import WorldGraphics from '../src/app/graphics/world.js';
import Resources from '../src/app/resources.js';
import World from '../src/app/world.js';

// Has part of the game do something else, or nothing at all
function stub(owner: object, name: string, instead: (...args: never[]) => unknown = () => undefined) {
	vi.spyOn(owner as Record<string, (...args: never[]) => unknown>, name).mockImplementation(instead);
}

// Whatever the world asks of a view, without one to show it
const anything = () => new Proxy({}, { get: () => () => undefined });

describe('turning day to night', () => {
	let turns: unknown[];

	beforeEach(() => {
		vi.useFakeTimers();
		stub(console, 'log');
		for (const [name, value] of Object.entries(Graphics)) {
			if (typeof value === 'function') {
				stub(Graphics, name);
			}
		}
		for (const [name, value] of Object.entries(WorldGraphics)) {
			if (typeof value === 'function') {
				stub(WorldGraphics, name, anything);
			}
		}
		stub(Graphics, 'worldWidth', () => 480);
		turns = [];
		stub(Graphics, 'phaseTransition', (celestial: unknown, done: () => void) => {
			turns.push(celestial);
			done();
		});
		stub(GameState, 'save');
		EventManager.init();
		GameState.create();
		(Resources as unknown as { loaded: boolean }).loaded = false;
		World.init({});
		EventManager.trigger('launchDude');
	});

	afterEach(() => {
		vi.restoreAllMocks();
		vi.useRealTimers();
	});

	// The board has come up, and with it the first sun
	const sunrise = () => EventManager.trigger('resourceStoreChanged', [3, 3]);

	it('happens at once by day', () => {
		sunrise();
		EventManager.trigger('phaseChange', [true]);
		expect(turns).toHaveLength(1);
		expect(World.isNight()).toBe(true);
	});

	it('waits for the first sun, when a spell asks for it as soon as the game is loaded', () => {
		EventManager.trigger('phaseChange', [true]);
		vi.advanceTimersByTime(4000);
		expect(turns).toHaveLength(0);
		expect(World.isNight()).toBe(false);
		// Nobody moves a tile meanwhile
		expect(World.canMove()).toBe(false);
		sunrise();
		vi.advanceTimersByTime(300);
		expect(turns).toHaveLength(1);
		expect(turns[0]).not.toBeNull();
		expect(World.isNight()).toBe(true);
		vi.advanceTimersByTime(5000);
		expect(turns).toHaveLength(1);
		expect(World.canMove()).toBe(true);
	});

	it('is forgotten with the game it was asked for in', () => {
		EventManager.trigger('phaseChange', [true]);
		EventManager.init();
		World.init({});
		EventManager.trigger('launchDude');
		sunrise();
		vi.advanceTimersByTime(5000);
		expect(turns).toHaveLength(0);
		expect(World.isNight()).toBe(false);
	});
});
