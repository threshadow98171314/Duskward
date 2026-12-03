// The service worker as the build writes it (see ./sw.js and vite.config.ts): which
// files it keeps when it is installed, and its version and files filled in.

const VERSION_LINE = "const VERSION = 'dev';";
const FILES_LINE = 'const FILES = [];';

// Every file of the build, as paths from its folder, except the sounds (kept once
// they have been heard) and the worker itself
export function filesToKeep(files: string[]): string[] {
	return files
		.map((file) => file.replaceAll('\\', '/'))
		.filter((file) => !file.startsWith('audio/') && file !== 'sw.js')
		.sort();
}

// The worker with this build's version and files
export function fillWorker(source: string, version: string, files: string[]): string {
	return fill(fill(source, VERSION_LINE, 'const VERSION = ' + JSON.stringify(version) + ';'),
		FILES_LINE, 'const FILES = ' + JSON.stringify(files) + ';');
}

function fill(source: string, line: string, filled: string): string {
	if (source.split(line).length !== 2) {
		throw new Error('The service worker should have the line ' + line + ' once');
	}
	return source.replace(line, () => filled);
}
