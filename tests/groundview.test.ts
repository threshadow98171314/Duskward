import { afterEach, describe, expect, it, vi } from 'vitest';
import { GroundView } from '../src/render/ground.ts';
import { fakeCanvases, type Done } from './canvases.ts';

describe('the earth the village stands on', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
	});

	function ground() {
		const drawn = fakeCanvases();
		const day = document.createElement('canvas'), night = document.createElement('canvas');
		return { drawn, day, night, view: new GroundView(day, night) };
	}

	it('reaches as far to each side of the village as it is told, and is only drawn again for more or less of it', () => {
		const { drawn, day, night, view } = ground();
		view.fit({ left: 299.5, right: 500, down: 199.2 });
		for (const canvas of [day, night]) {
			expect([canvas.width, canvas.height, canvas.style.marginLeft]).toEqual([800, 200, '-300px']);
		}
		// Measured from the middle of the village
		for (const done of drawn) {
			expect(done[0]).toEqual(['translate', 300, 0]);
			expect(done).toContainEqual(['fillRect', -300, 0, 800, 200]);
			done.length = 0;
		}
		view.fit({ left: 299.7, right: 500, down: 200 });
		expect(drawn).toEqual([[], []]);
		view.fit({ left: 299.7, right: 501, down: 200 });
		expect(drawn[0].length).toBeGreaterThan(0);
	});

	it('looks the same around the village however much of it shows', () => {
		const { drawn, view } = ground();
		// The stones and patches near the middle: small pieces, unlike the layers they are in
		const near = (done: Done[]) => done.filter(([name, x, , width]) => name === 'fillRect' && Math.abs(x as number) < 100 && (width as number) < 20)
			.map((piece) => piece.join(' ')).sort();
		view.fit({ left: 300, right: 300, down: 200 });
		const before = near(drawn[0]);
		expect(before.length).toBeGreaterThan(10);
		drawn[0].length = 0;
		view.fit({ left: 160, right: 700, down: 200 });
		expect(near(drawn[0])).toEqual(before);
	});
});
