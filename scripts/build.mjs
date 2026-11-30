import { cp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { validManifest, validatePack } from '../src/validate.js';

const manifest = JSON.parse(await readFile('public/resources/manifest.json', 'utf8'));
if (!validManifest(manifest)) throw new Error('Invalid resource manifest');
for (const record of manifest.packs) {
  const bytes = await readFile('public/resources/' + record.path);
  const json = gunzipSync(bytes);
  if (bytes.length !== record.bytes || json.length !== record.installedBytes ||
      createHash('sha256').update(bytes).digest('hex') !== record.sha256) throw new Error(record.path + ': integrity mismatch');
  validatePack(JSON.parse(json), record);
}

await rm('dist', { recursive: true, force: true });
await cp('public', 'dist', { recursive: true });
await cp('src', 'dist/src', { recursive: true });
const collect = async directory => (await readdir(join('dist', directory), { withFileTypes: true }))
  .filter(file => !['resources', 'sw.js'].includes(file.name))
  .map(file => ({ name: directory + file.name, directory: file.isDirectory() }));

async function files(directory = '') {
  const result = [];
  for (const file of await collect(directory)) {
    if (file.directory) result.push(...await files(file.name + '/'));
    else result.push(file.name);
  }
  return result.sort();
}

const core = await files();
const hash = createHash('sha256');
let bytes = 0;
for (const file of [...core, 'sw.js']) {
  const buffer = await readFile(join('dist', file));
  hash.update(file).update(buffer);
  if (file !== 'sw.js') bytes += buffer.length;
}
const version = hash.digest('hex').slice(0, 12);
const template = await readFile('dist/sw.js', 'utf8');
await writeFile('dist/sw.js', template.replace('__BUILD__', version).replace('/* CORE */ []', JSON.stringify(core)));
console.log('Built ' + core.length + ' offline shell files (' + bytes + ' bytes), build ' + version + '.');
