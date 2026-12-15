import { promises as fs } from 'node:fs';
import path from 'node:path';
import { AppError } from '../errors';
import { expandHome } from '../paths';

export interface BackupArchive {
  label?: string;
  redacted: boolean;
  contents: Array<{ path: string; content: string }>;
}

export interface BackupArchiveOptions {
  allowedRoots: string[];
  allowedNames: string[];
}

function isAllowedPath(filePath: string, options: BackupArchiveOptions): boolean {
  const resolved = path.resolve(filePath);
  if (!options.allowedNames.includes(path.basename(resolved))) return false;
  for (const root of options.allowedRoots.map((entry) => path.resolve(entry))) {
    const parent = path.dirname(resolved);
    if (parent === root) return true;
    // Project config may also live in `<project>/.opencode/<file>`.
    if (parent === path.join(root, '.opencode')) return true;
  }
  return false;
}

/** Read a backup export without touching configuration. Paths are validated against allowed roots. */
export async function readBackupArchive(filePath: string, options: BackupArchiveOptions): Promise<BackupArchive> {
  let raw: string;
  try {
    raw = await fs.readFile(expandHome(filePath), 'utf8');
  } catch (error) {
    throw new AppError('CONFIG_NOT_FOUND', `Cannot read backup archive: ${String(error)}`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new AppError('CONFIG_VALIDATION_ERROR', `Backup archive is not valid JSON: ${String(error)}`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new AppError('CONFIG_VALIDATION_ERROR', 'Backup archive must be a JSON object.');
  }

  const record = parsed as Record<string, unknown>;
  const rawContents = Array.isArray(record.contents) ? record.contents : Array.isArray(record.files) ? record.files : undefined;
  if (!rawContents) throw new AppError('CONFIG_VALIDATION_ERROR', 'Backup archive has no contents array.');

  const contents: Array<{ path: string; content: string }> = [];
  for (const entry of rawContents) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new AppError('CONFIG_VALIDATION_ERROR', 'Backup archive contains an invalid file entry.');
    }
    const item = entry as Record<string, unknown>;
    if (typeof item.path !== 'string' || typeof item.content !== 'string') {
      throw new AppError('CONFIG_VALIDATION_ERROR', 'Each backup file needs string path and content.');
    }
    if (!isAllowedPath(item.path, options)) {
      throw new AppError('CONFIG_VALIDATION_ERROR', `Backup archive path is not allowed: ${item.path}`);
    }
    contents.push({ path: path.resolve(item.path), content: item.content });
  }
  if (contents.length === 0) throw new AppError('CONFIG_VALIDATION_ERROR', 'Backup archive is empty.');

  const entryMeta = record.entry && typeof record.entry === 'object' ? (record.entry as Record<string, unknown>) : {};
  return {
    ...(typeof entryMeta.label === 'string' ? { label: entryMeta.label } : {}),
    redacted: Boolean(entryMeta.redacted),
    contents,
  };
}
