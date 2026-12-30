import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { fileOf, fillWorker, filesToKeep, versionStylesheets } from './src/platform/offline.ts';

// Debug-only elements in index.html carry a nodeploy attribute and stay out of builds
function stripDebugElements(): Plugin {
	return {
		name: 'duskward:strip-nodeploy',
		apply: 'build',
		transformIndexHtml(html) {
			return html.replace(/^[ \t]*<[^>\n]*\bnodeploy\b[^\n]*\n/gm, '');
		},
	};
}

// Every file in a folder and the folders in it, as paths from the folder
function filesIn(folder: string): string[] {
	return readdirSync(folder).flatMap((name) => {
		const path = join(folder, name);
		return statSync(path).isDirectory() ? filesIn(path).map((file) => join(name, file)) : [name];
	});
}

// The game plays without the network once it has been opened: the build writes out
// the service worker (src/platform/sw.js) with the files it keeps, and a version
// that changes whenever any of them does. The page links its stylesheets by what is
// in them first, so that no worker of an earlier version hands it old ones
// (src/platform/offline.ts).
function offlineWorker(): Plugin {
	let root = '';
	let outDir = '';
	return {
		name: 'duskward:offline',
		apply: 'build',
		configResolved(config) {
			root = config.root;
			outDir = resolve(config.root, config.build.outDir);
		},
		closeBundle() {
			const page = join(outDir, 'index.html');
			const { html, versioned } = versionStylesheets(readFileSync(page, 'utf8'), (file) => existsSync(join(outDir, file)) ?
				createHash('sha256').update(readFileSync(join(outDir, file))).digest('hex').slice(0, 10) : null);
			writeFileSync(page, html);
			const files = filesToKeep(filesIn(outDir).map((file) => relative(outDir, join(outDir, file))), versioned);
			const hash = createHash('sha256');
			for (const file of files) {
				hash.update(file);
				hash.update(readFileSync(join(outDir, fileOf(file))));
			}
			const source = readFileSync(join(root, 'src', 'platform', 'sw.js'), 'utf8');
			writeFileSync(join(outDir, 'sw.js'), fillWorker(source, hash.digest('hex').slice(0, 12), files));
		},
	};
}

export default defineConfig({
	// Relative URLs, so the build works from any path (GitHub Pages serves it under /Duskward/)
	base: './',
	plugins: [stripDebugElements(), offlineWorker()],
	server: {
		// Saves live in localStorage, which is per origin: keep the port the old dev server used
		port: 8140,
		strictPort: true,
	},
	preview: {
		port: 8141,
		strictPort: true,
	},
	test: {
		environment: 'jsdom',
		include: ['tests/**/*.test.ts'],
		// Otherwise a style sheet is empty to a test that reads it
		css: { include: [/\.css\?raw$/] },
		// The first test to load the game transforms every module
		testTimeout: 30_000,
	},
});
