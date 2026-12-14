import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { AppError } from '../errors';
import { sha256 } from './parser';

export type BackupReason = 'auto' | 'manual' | 'profile' | 'restore';

export interface BackupFile {
  originalPath: string;
  objectHash: string;
  bytes: number;
}

export interface BackupEntry {
  id: string;
  ts: string;
  reason: BackupReason;
  label?: string;
  files: BackupFile[];
}

interface Manifest {
  version: 1;
  entries: BackupEntry[];
}

const EMPTY_MANIFEST: Manifest = { version: 1, entries: [] };

export class BackupStore {
  readonly root: string;
  private readonly objectsDir: string;
  private readonly manifestPath: string;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(root: string) {
    this.root = root;
    this.objectsDir = path.join(root, 'objects');
    this.manifestPath = path.join(root, 'manifest.json');
  }

  async init(): Promise<void> {
    await fs.mkdir(this.objectsDir, { recursive: true, mode: 0o700 });
    try {
      await fs.access(this.manifestPath);
    } catch {
      await this.writeManifest(EMPTY_MANIFEST);
    }
  }

  private exclusive<T>(work: () => Promise<T>): Promise<T> {
    const run = this.queue.then(work, work);
    this.queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private async readManifest(): Promise<Manifest> {
    try {
      const raw = await fs.readFile(this.manifestPath, 'utf8');
      const parsed = JSON.parse(raw) as Manifest;
      if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.entries)) return { ...EMPTY_MANIFEST };
      return parsed;
    } catch {
      return { ...EMPTY_MANIFEST };
    }
  }

  private async writeManifest(manifest: Manifest): Promise<void> {
    const tmp = `${this.manifestPath}.${process.pid}.${randomUUID()}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(manifest, null, 2) + '\n', { mode: 0o600 });
    await fs.rename(tmp, this.manifestPath);
  }

  async create(
    files: Array<{ path: string; content: string }>,
    reason: BackupReason,
    label?: string,
  ): Promise<BackupEntry> {
    await this.init();
    return this.exclusive(async () => {
      const stored: BackupFile[] = [];
      for (const file of files) {
        const objectHash = sha256(file.content);
        const objectPath = path.join(this.objectsDir, objectHash);
        try {
          await fs.access(objectPath);
        } catch {
          await fs.writeFile(objectPath, file.content, { mode: 0o600 });
        }
        stored.push({ originalPath: file.path, objectHash, bytes: Buffer.byteLength(file.content) });
      }

      const entry: BackupEntry = {
        id: `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}`,
        ts: new Date().toISOString(),
        reason,
        ...(label ? { label } : {}),
        files: stored,
      };

      const manifest = await this.readManifest();
      manifest.entries.unshift(entry);
      await this.writeManifest(manifest);
      return entry;
    });
  }

  async list(): Promise<BackupEntry[]> {
    const manifest = await this.readManifest();
    return manifest.entries;
  }

  async get(id: string): Promise<BackupEntry | undefined> {
    const manifest = await this.readManifest();
    return manifest.entries.find((entry) => entry.id === id);
  }

  async readContents(id: string): Promise<Array<{ path: string; content: string }>> {
    const entry = await this.get(id);
    if (!entry) throw new AppError('CONFIG_NOT_FOUND', `Backup ${id} was not found`);
    const out: Array<{ path: string; content: string }> = [];
    for (const file of entry.files) {
      const content = await fs.readFile(path.join(this.objectsDir, file.objectHash), 'utf8');
      out.push({ path: file.originalPath, content });
    }
    return out;
  }

  async prune(maxEntries = 50, retentionDays = 90): Promise<number> {
    return this.exclusive(async () => {
      const manifest = await this.readManifest();
      const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
      const kept: BackupEntry[] = [];
      let removed = 0;
      for (const [index, entry] of manifest.entries.entries()) {
        const old = Date.parse(entry.ts) < cutoff;
        const overLimit = index >= maxEntries;
        const named = Boolean(entry.label);
        if ((old || overLimit) && !named) {
          removed += 1;
          continue;
        }
        kept.push(entry);
      }
      if (removed > 0) {
        manifest.entries = kept;
        await this.writeManifest(manifest);
      }

      // Garbage-collect objects no longer referenced by any kept entry.
      const referenced = new Set(kept.flatMap((entry) => entry.files.map((file) => file.objectHash)));
      try {
        for (const object of await fs.readdir(this.objectsDir)) {
          if (!referenced.has(object)) await fs.rm(path.join(this.objectsDir, object), { force: true });
        }
      } catch {
        // GC is best-effort; a leftover object is harmless.
      }
      return removed;
    });
  }
}
