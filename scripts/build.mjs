import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { zipSync } from 'fflate';

const directory = new URL('../dist/freehand/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('../manifest.json', import.meta.url), 'utf8'));
await mkdir(directory, { recursive: true });
await build({
  entryPoints: ['src/plugin.mjs'],
  outfile: 'dist/freehand/' + manifest.entry,
  format: 'esm',
  platform: 'node',
  target: 'node22',
  bundle: true,
  legalComments: 'eof',
});
for (const name of ['manifest.json', 'icon.svg']) {
  await copyFile(new URL('../' + name, import.meta.url), new URL(name, directory));
}
for (const [name, filename] of [['@agentclientprotocol/sdk', 'LICENSE-acp.txt'], ['zod', 'LICENSE-zod.txt']]) {
  await copyFile(new URL('../node_modules/' + name + '/LICENSE', import.meta.url), new URL(filename, directory));
}
const settings = new URL('../dist/freehand-settings/', import.meta.url);
const settingsManifest = JSON.parse(await readFile(new URL('../ui/manifest.json', import.meta.url), 'utf8'));
await mkdir(settings, { recursive: true });
await build({entryPoints:['src/settings-backend.mjs'], outfile:'dist/freehand-settings/backend.mjs',
  bundle:true, platform:'node', format:'esm', target:'node22'});
const archive = {};
for (const file of ['manifest.json', settingsManifest.icon, ...settingsManifest.screenshots, 'style.css', 'page.mjs', 'backend.mjs']) {
  const output = new URL(file, settings);
  if (file !== 'backend.mjs') await copyFile(new URL('../ui/' + file, import.meta.url), output);
  archive[file] = new Uint8Array(await readFile(output));
}
await writeFile(new URL('../dist/freehand-settings.zip', import.meta.url), zipSync(archive, { mtime: new Date(2020, 0, 1) }));

if (process.argv.includes('--release')) {
  const files = ['manifest.json', manifest.entry, 'icon.svg', 'LICENSE-acp.txt', 'LICENSE-zod.txt'];
  execFileSync('tar', ['-czf', 'dist/freehand-harness.tar.gz', '-C', 'dist', ...files.map(file => 'freehand/' + file)]);
}
