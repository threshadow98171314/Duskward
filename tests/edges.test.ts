import { afterEach, describe, expect, it, vi } from 'vitest';
import page from '../index.html?raw';
import styles from '../public/css/layout.css?raw';
import { followEdges, windowEdges } from '../src/platform/edges.ts';

describe('the edges of the window, behind a phone’s notch', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		document.documentElement.removeAttribute('style');
		document.body.innerHTML = '';
	});

	it('take up what the style sheets say, or nothing at all', () => {
		expect(windowEdges(document)).toEqual({ left: 0, right: 0, top: 0, bottom: 0 });
		const root = document.documentElement.style;
		root.setProperty('--safe-left', '47px');
		root.setProperty('--safe-right', '46.5px');
		root.setProperty('--safe-bottom', '21px');
		expect(windowEdges(document)).toEqual({ left: 47, right: 46.5, top: 0, bottom: 21 });
	});

	it('are followed as they change, though the window keeps its size', () => {
		const watched: Element[] = [];
		let grown = () => {};
		vi.stubGlobal('ResizeObserver', class {
			constructor(told: () => void) {
				grown = told;
			}
			observe(box: Element) {
				watched.push(box);
			}
		});
		const changed = vi.fn();
		followEdges(document, changed);
		// One box as large as the edges at the top left, and one for the other two
		expect(watched).toEqual([...document.querySelectorAll('body > .windowEdge')]);
		expect(watched.map((box) => box.className)).toEqual(['windowEdge start', 'windowEdge end']);
		expect(changed).not.toHaveBeenCalled();
		grown();
		expect(changed).toHaveBeenCalledTimes(1);
	});

	it('are left alone where a browser cannot tell', () => {
		vi.stubGlobal('ResizeObserver', undefined);
		followEdges(document, () => {});
		expect(document.querySelector('.windowEdge')).toBeNull();
	});

	// Without the first, a browser keeps the page away from the notch and fills in the
	// sides itself; without the rest, the page would lie behind it
	it('are the page’s to draw on, and the style sheets know how large they are', () => {
		expect(page).toMatch(/<meta name="viewport" content="[^"]*\bviewport-fit=cover\b/);
		for (const side of ['left', 'right', 'top', 'bottom']) {
			expect(styles).toContain(`--safe-${side}: env(safe-area-inset-${side}, 0px);`);
		}
		expect(styles).toMatch(/\.windowEdge \{[^}]*width: var\(--safe-left\);\s*height: var\(--safe-top\);/);
		expect(styles).toMatch(/\.windowEdge\.end \{[^}]*width: var\(--safe-right\);\s*height: var\(--safe-bottom\);/);
	});
});
