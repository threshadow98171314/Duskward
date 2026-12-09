// The service worker as the build writes it (see ./sw.js and vite.config.ts): which
// files it keeps when it is installed, and its version and files filled in.

const VERSION_LINE = "const VERSION = 'dev';";
const FILES_LINE = 'const FILES = [];';

// Every file of the build, as paths from its folder, except the sounds (kept once
// they have been heard) and the worker itself. A file the page links with its
// version (see versionStylesheets) is kept under the name the page asks for.
export function filesToKeep(files: string[], versioned: Record<string, string> = {}): string[] {
	return files
		.map((file) => file.replaceAll('\\', '/'))
		.filter((file) => !file.startsWith('audio/') && file !== 'sw.js')
		.map((file) => versioned[file] ?? file)
		.sort();
}

// The file of the build a name the page asks for is, without its version
export function fileOf(name: string): string {
	return name.split('?')[0];
}

// The stylesheets come from public/ as they are, under the same names in every
// version. As the page first opens after an update, the worker of the version
// before is still in charge, and it would hand the new page the stylesheets it
// kept under those names: the old ones, which know nothing of what the new
// version brings. So the page links each with a hash of what is in it
// (css/main.css?v=1a2b3c4d5e). One that has changed is then a file no earlier
// worker has kept, and comes from the network; one that has not is still kept.
// Only the site's own stylesheets whose hash is known are linked so; the page
// comes back with what each is linked as.
export function versionStylesheets(html: string, hashOf: (file: string) => string | null):
	{ html: string; versioned: Record<string, string> } {
	const versioned: Record<string, string> = {};
	const page = html.replace(/<link\b[^>]*>/gi, (tag) => {
		if (!/\brel=["']?stylesheet["'\s>/]/i.test(tag)) {
			return tag;
		}
		return tag.replace(/\bhref=(["'])(\.?\/)?([^"'?#:/][^"'?#:]*\.css)\1/i,
			(link, quote: string, from: string | undefined, file: string) => {
				const hash = hashOf(file);
				if (hash === null) {
					return link;
				}
				versioned[file] = file + '?v=' + hash;
				return 'href=' + quote + (from ?? '') + versioned[file] + quote;
			});
	});
	return { html: page, versioned };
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
