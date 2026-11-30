import { read, write, remove, all } from './db.js';
import { validManifest, validatePack } from './validate.js';

const catalogURL = new URL('../resources/manifest.json', import.meta.url);
async function bytesFrom(stream, max, signal, progress = () => {}) {
  const reader = stream.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      signal?.throwIfAborted();
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > max) throw new Error('Resource exceeds its published size.');
      chunks.push(value);
      progress(total);
    }
    return new Blob(chunks);
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export async function unpack(blob, meta, signal) {
  const decoded = blob.stream().pipeThrough(new DecompressionStream('gzip'));
  const bytes = await bytesFrom(decoded, meta.installedBytes, signal);
  if (bytes.size !== meta.installedBytes) throw new Error('Resource size did not match its manifest.');
  return validatePack(JSON.parse(await bytes.text()), meta);
}

export const savedCatalog = () => read('catalog', 'current');
export async function refreshCatalog() {
  const response = await fetch(catalogURL, { cache: 'no-store' });
  if (!response.ok) throw new Error('The content catalog is unavailable.');
  const catalog = await response.json();
  if (!validManifest(catalog)) throw new Error('This content catalog is incompatible.');
  await write('catalog', 'current', catalog);
  return catalog;
}

export async function install(meta, signal, progress) {
  const response = await fetch(new URL(meta.path, catalogURL), { cache: 'no-store', signal });
  if (!response.ok || !response.body) throw new Error('Resource download failed. Try again when connected.');
  const blob = await bytesFrom(response.body, meta.bytes, signal, progress);
  if (blob.size !== meta.bytes) throw new Error('The download is incomplete.');
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()));
  if (Array.from(digest, n => n.toString(16).padStart(2, '0')).join('') !== meta.sha256) {
    throw new Error('Resource integrity check failed.');
  }
  const data = await unpack(blob, meta, signal);
  signal.throwIfAborted();
  await write('packs', meta.id, { meta, blob });
  return data;
}

export const installed = () => all('packs');
export const uninstall = id => remove('packs', id);
