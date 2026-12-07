// Copies the built Claude plugin, without its source, to plugins/operator/ in
// a checkout of Luscii/claude-marketplace. Maintainers only; run it through
// `yarn sync:marketplace <path>`, which builds first.
import { cp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const marketplace = process.argv[2];

if (!marketplace || !existsSync(join(marketplace, '.claude-plugin', 'marketplace.json'))) {
	console.error('Usage: yarn sync:marketplace <path to claude-marketplace checkout>');
	process.exit(1);
}

const target = join(marketplace, 'plugins', 'operator');

await rm(target, { recursive: true, force: true });
await cp('claude-plugin', target, {
	recursive: true,
	filter: (source) => !source.startsWith(join('claude-plugin', 'src')),
});

console.log(`Copied to ${target}. Bump the version in claude-plugin/.claude-plugin/plugin.json before syncing a change; then run the marketplace's validators.`);
