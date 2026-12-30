import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HOLD_MS, TIP_DELAY_MS, Tooltips } from '../src/ui/tooltip.ts';

function point(target: Element, type: string, x = 10, y = 10, pointerType = 'mouse') {
	target.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, pointerType }));
}

describe('tips under the mouse, or a finger', () => {
	let tips: Tooltips;
	let heart: HTMLElement, sword: HTMLElement, canvas: HTMLElement;
	const box = () => document.querySelector('.tooltip') as HTMLElement;
	const text = () => box().classList.contains('hidden') ? null : box().textContent;

	beforeEach(() => {
		vi.useFakeTimers();
		document.body.innerHTML = '<div id="game"><div class="hearts"><div class="heart"></div></div>' +
			'<div class="sword"></div><canvas class="board"></canvas></div>';
		heart = document.querySelector('.heart') as HTMLElement;
		sword = document.querySelector('.sword') as HTMLElement;
		canvas = document.querySelector('.board') as HTMLElement;
		tips = new Tooltips(document.getElementById('game') as HTMLElement);
		let health = 20;
		tips.add('.hearts', (hearts) => ({ key: hearts, tip: { title: 'Health ' + health++, lines: ['Eat grain'] } }));
		tips.add('.sword', () => null);
		// A canvas tells its parts apart by where the mouse is: left or right half
		tips.add('.board', (_, x) => ({ key: x < 50 ? 'left' : 'right', tip: { title: x < 50 ? 'Left' : 'Right' }, delay: 1000 }));
	});

	afterEach(() => {
		tips.remove();
		vi.useRealTimers();
	});

	it('comes up once the mouse rests on something, as it is then, and follows the mouse', () => {
		point(heart, 'pointermove', 100, 50);
		vi.advanceTimersByTime(TIP_DELAY_MS - 1);
		expect(text()).toBeNull();
		vi.advanceTimersByTime(1);
		expect(text()).toBe('Health 21Eat grain');
		expect(box().querySelector('.tipTitle')?.textContent).toBe('Health 21');
		expect([box().style.left, box().style.top]).toEqual(['116px', '66px']);
		point(heart, 'pointermove', 120, 60);
		expect(text()).toBe('Health 22Eat grain');
		expect(box().style.left).toBe('136px');
		expect(tips.showing()?.title).toBe('Health 23');
	});

	it('goes when the mouse moves off it, and waits again over something else', () => {
		point(canvas, 'pointermove', 10);
		vi.advanceTimersByTime(TIP_DELAY_MS);
		expect(text()).toBeNull();
		vi.advanceTimersByTime(1000 - TIP_DELAY_MS);
		expect(text()).toBe('Left');
		point(canvas, 'pointermove', 80);
		expect(text()).toBeNull();
		vi.advanceTimersByTime(1000);
		expect(text()).toBe('Right');
		// The first finder that matches decides, even when it finds nothing
		point(sword, 'pointermove');
		expect(text()).toBeNull();
		vi.advanceTimersByTime(2000);
		expect(text()).toBeNull();
		point(heart, 'pointermove');
		point(document.getElementById('game') as HTMLElement, 'pointerleave');
		vi.advanceTimersByTime(2000);
		expect(text()).toBeNull();
	});

	it('goes when pressed, and stays away until the mouse moves on to something else', () => {
		point(canvas, 'pointermove', 10);
		vi.advanceTimersByTime(1000);
		expect(text()).toBe('Left');
		point(canvas, 'pointerdown', 10);
		expect(text()).toBeNull();
		point(canvas, 'pointermove', 12);
		vi.advanceTimersByTime(2000);
		expect(text()).toBeNull();
		point(canvas, 'pointermove', 80);
		vi.advanceTimersByTime(1000);
		expect(text()).toBe('Right');
	});

	it('comes up for nothing once turned off, until turned on again', () => {
		point(heart, 'pointermove');
		vi.advanceTimersByTime(TIP_DELAY_MS);
		expect(text()).not.toBeNull();
		tips.setEnabled(false);
		expect(text()).toBeNull();
		point(canvas, 'pointermove', 10);
		vi.advanceTimersByTime(2000);
		expect(text()).toBeNull();
		tips.setEnabled(true);
		point(canvas, 'pointermove', 80);
		vi.advanceTimersByTime(1000);
		expect(text()).toBe('Right');
	});

	it('comes up under a finger held still, and then letting go does nothing else', () => {
		const pressed: string[] = [];
		heart.addEventListener('click', () => pressed.push('click'));
		const touch = (type: string, x = 100, y = 300) => point(heart, type, x, y, 'touch');
		// Only a tap
		touch('pointerdown');
		vi.advanceTimersByTime(HOLD_MS - 1);
		touch('pointerup');
		heart.click();
		vi.advanceTimersByTime(2000);
		expect([text(), pressed]).toEqual([null, ['click']]);

		Object.defineProperty(box(), 'offsetWidth', { value: 60 });
		Object.defineProperty(box(), 'offsetHeight', { value: 40 });
		touch('pointerdown');
		// A finger is never quite still
		touch('pointermove', 104, 303);
		vi.advanceTimersByTime(HOLD_MS);
		expect(text()).toContain('Health');
		// Over the finger, in the middle
		expect([box().style.left, box().style.top]).toEqual(['70px', '226px']);
		touch('pointerup');
		const menu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
		heart.dispatchEvent(menu);
		expect(menu.defaultPrevented).toBe(true);
		heart.click();
		expect(pressed).toEqual(['click']);
		// It stays to be read, then goes
		vi.advanceTimersByTime(1500);
		expect(text()).not.toBeNull();
		vi.advanceTimersByTime(1000);
		expect(text()).toBeNull();
		heart.click();
		expect(pressed).toEqual(['click', 'click']);
	});

	it('does not come up under a finger that moves on, or goes to do something else', () => {
		const touch = (type: string, x: number) => point(heart, type, x, 300, 'touch');
		touch('pointerdown', 100);
		touch('pointermove', 130);
		vi.advanceTimersByTime(2000);
		expect(text()).toBeNull();
		touch('pointerdown', 100);
		touch('pointercancel', 100);
		vi.advanceTimersByTime(2000);
		expect(text()).toBeNull();
		tips.setEnabled(false);
		touch('pointerdown', 100);
		vi.advanceTimersByTime(2000);
		expect(text()).toBeNull();
	});

	it('finds a part of the page made anew while the mouse rested on it', () => {
		point(heart, 'pointermove', 100, 50);
		heart.replaceWith(heart.cloneNode());
		const under = document.elementFromPoint;
		document.elementFromPoint = () => document.querySelector('.heart');
		vi.advanceTimersByTime(TIP_DELAY_MS);
		document.elementFromPoint = under;
		expect(text()).toContain('Health');
	});

	it('keeps inside the window, flipping to the other side of the mouse near an edge', () => {
		Object.defineProperty(box(), 'offsetWidth', { value: 200 });
		Object.defineProperty(box(), 'offsetHeight', { value: 50 });
		point(heart, 'pointermove', window.innerWidth - 50, window.innerHeight - 20);
		vi.advanceTimersByTime(TIP_DELAY_MS);
		expect(box().style.left).toBe(window.innerWidth - 50 - 16 - 200 + 'px');
		expect(box().style.top).toBe(window.innerHeight - 20 - 16 - 50 + 'px');
	});

	it('keeps clear of a phone’s notch, and of the bar at its foot', () => {
		const root = document.documentElement.style;
		[['left', 47], ['right', 47], ['top', 30], ['bottom', 21]].forEach(([side, taken]) => root.setProperty('--safe-' + side, taken + 'px'));
		Object.defineProperty(box(), 'offsetWidth', { value: 200 });
		Object.defineProperty(box(), 'offsetHeight', { value: 50 });
		const at = (x: number, y: number, pointerType: string) => {
			point(heart, pointerType === 'touch' ? 'pointerdown' : 'pointermove', x, y, pointerType);
			vi.advanceTimersByTime(Math.max(HOLD_MS, TIP_DELAY_MS));
			expect(text()).toContain('Health');
			point(heart, pointerType === 'touch' ? 'pointercancel' : 'pointerleave', x, y, pointerType);
			vi.advanceTimersByTime(3000);
			return [parseFloat(box().style.left), parseFloat(box().style.top)];
		};
		const { innerWidth: width, innerHeight: height } = window;
		// A mouse where there would be room, but for what the edges take up
		expect(at(width - 250, height - 80, 'mouse')).toEqual([width - 250 - 16 - 200, height - 80 - 16 - 50]);
		// A finger next to the notch, on either side; and near the top, where the tip goes under it
		expect(at(60, 300, 'touch')).toEqual([51, 300 - 34 - 50]);
		expect(at(width - 60, 300, 'touch')).toEqual([width - 47 - 4 - 200, 300 - 34 - 50]);
		expect(at(400, 110, 'touch')).toEqual([300, 110 + 34]);
		root.cssText = '';
	});
});
