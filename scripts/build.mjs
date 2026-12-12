import { build } from 'esbuild';
import { copyFile, mkdir } from 'node:fs/promises';

const directory = new URL('../dist/freehand/', import.meta.url);
await mkdir(directory, { recursive: true });
await build({
  entryPoints: ['src/plugin.mjs'],
  outfile: 'dist/freehand/plugin.mjs',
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
