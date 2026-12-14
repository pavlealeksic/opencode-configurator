import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackupStore } from '../../src/core/config/backup';

let root: string;
let store: BackupStore;

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'occ-backup-'));
  store = new BackupStore(path.join(root, 'backups'));
  await store.init();
});

afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

describe('backup store', () => {
  it('creates, lists and reads exact content', async () => {
    const entry = await store.create([{ path: path.join(root, 'a.json'), content: '{"a":1}\n' }], 'manual', 'named');
    expect(entry.files).toHaveLength(1);
    expect(await store.list()).toHaveLength(1);
    const contents = await store.readContents(entry.id);
    expect(contents[0]?.content).toBe('{"a":1}\n');
  });

  it('deduplicates identical content by hash', async () => {
    await store.create([{ path: path.join(root, 'a.json'), content: 'same' }], 'manual');
    await store.create([{ path: path.join(root, 'b.json'), content: 'same' }], 'manual');
    const objects = await fs.readdir(path.join(store.root, 'objects'));
    expect(objects).toHaveLength(1);
  });

  it('prunes over the limit and garbage-collects unreferenced objects', async () => {
    await store.create([{ path: path.join(root, 'a.json'), content: 'first' }], 'auto');
    await store.create([{ path: path.join(root, 'b.json'), content: 'second' }], 'auto');
    await store.create([{ path: path.join(root, 'c.json'), content: 'third' }], 'auto');

    const removed = await store.prune(1, 90);
    expect(removed).toBe(2);
    expect(await store.list()).toHaveLength(1);
    const objects = await fs.readdir(path.join(store.root, 'objects'));
    expect(objects).toHaveLength(1);
  });

  it('keeps named snapshots beyond the limit', async () => {
    await store.create([{ path: path.join(root, 'a.json'), content: 'first' }], 'manual', 'keep-me');
    await store.create([{ path: path.join(root, 'b.json'), content: 'second' }], 'auto');
    await store.create([{ path: path.join(root, 'c.json'), content: 'third' }], 'auto');
    await store.prune(1, 90);
    const entries = await store.list();
    expect(entries).toHaveLength(2);
    expect(entries.some((entry) => entry.label === 'keep-me')).toBe(true);
  });
});
