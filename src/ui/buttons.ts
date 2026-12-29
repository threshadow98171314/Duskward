// Buttons that show a picture: full screen, pause and the menu at the corner of the
// window, and the one that closes a panel. The pictures are drawn in pixels, as the
// rest of the game is, in the colour of the words around them; each button also says
// in words what it does, for a mouse resting on it and for a screen reader.

import { onPress } from './dom.ts';

const SVG = 'http://www.w3.org/2000/svg';
const SIZE = 12;

// Each picture, as the outline of its pixels
const ICONS = {
	pause: 'M2 1h3v10H2zM7 1h3v10H7z',
	play: 'M3 0h2v12H3zM5 1h2v10H5zM7 3h2v6H7zM9 5h2v2H9z',
	menu: 'M1 2h10v2H1zM1 5h10v2H1zM1 8h10v2H1z',
	enlarge: 'M1 1h4v2H3v2H1zM7 1h4v4H9V3H7zM1 7h2v2h2v2H1zM9 7h2v4H7V9h2z',
	shrink: 'M3 1h2v4H1V3h2zM7 1h2v2h2v2H7zM1 7h4v4H3V9H1zM7 7h4v2H9v2H7z',
	close: 'M1 1h2v1h1v1h1v1h2V3h1V2h1V1h2v2h-1v1H9v1H8v2h1v1h1v1h1v2H9v-1H8V9H7V8H5v1H4v1H3v1H1V9h1V8h1V7h1V5H3V4H2V3H1z',
} as const;

export type IconName = keyof typeof ICONS;

export function pixelIcon(name: IconName): SVGElement {
	const icon = document.createElementNS(SVG, 'svg');
	icon.setAttribute('class', 'pixelIcon');
	icon.setAttribute('viewBox', '0 0 ' + SIZE + ' ' + SIZE);
	icon.setAttribute('shape-rendering', 'crispEdges');
	icon.setAttribute('aria-hidden', 'true');
	const pixels = document.createElementNS(SVG, 'path');
	pixels.setAttribute('d', ICONS[name]);
	icon.append(pixels);
	return icon;
}

export class IconButton {
	readonly element: HTMLButtonElement;

	constructor(className: string, icon: IconName, label: string, onClick: () => void) {
		this.element = document.createElement('button');
		this.element.type = 'button';
		this.element.className = 'iconButton ' + className;
		this.set(icon, label);
		onPress(this.element, () => {
			onClick();
			return false;
		}, ['click']);
	}

	// Changes what the button shows and says, once pressing it does something else
	set(icon: IconName, label: string): void {
		this.element.replaceChildren(pixelIcon(icon));
		this.element.title = label;
		this.element.setAttribute('aria-label', label);
	}
}
