import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { redact } from '../security/secrets';
import type { ChangeOp } from './types';

export interface HistoryEntry {
  id: string;
  ts: string;
  file: string;
  path: string;
  op: ChangeOp | 'restore';
  oldValue: unknown;
  newValue: unknown;
  result: 'applied' | 'failed' | 'rolled_back' | 'restored';
  backupId?: string;
}

export interface HistoryInput {
  file: string;
  path: string;
  op: HistoryEntry['op'];
  oldValue?: unknown;
  newValue?: unknown;
  result: HistoryEntry['result'];
  backupId?: string;
}

export class HistoryStore {
  constructor(private readonly file: string) {}

  async append(input: HistoryInput): Promise<HistoryEntry> {
    const entry: HistoryEntry = {
      id: randomUUID(),
      ts: new Date().toISOString(),
      file: input.file,
      path: input.path,
      op: input.op,
      // Secrets never reach readable history.
      oldValue: redact(input.oldValue),
      newValue: redact(input.newValue),
      result: input.result,
      ...(input.backupId ? { backupId: input.backupId } : {}),
    };

    await fs.mkdir(path.dirname(this.file), { recursive: true, mode: 0o700 });
    await fs.appendFile(this.file, JSON.stringify(entry) + '\n', { mode: 0o600 });
    return entry;
  }

  async list(limit = 200): Promise<HistoryEntry[]> {
    try {
      const raw = await fs.readFile(this.file, 'utf8');
      const entries: HistoryEntry[] = [];
      for (const line of raw.split('\n')) {
        if (!line.trim()) continue;
        try {
          entries.push(JSON.parse(line) as HistoryEntry);
        } catch {
          // A torn line must not hide the rest of the history.
        }
      }
      return entries.slice(-limit).reverse();
    } catch {
      return [];
    }
  }
}
