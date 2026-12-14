import path from 'node:path';
import { AppError } from '../errors';
import { atomicWriteFile } from '../fs/atomic';
import { BackupStore } from './backup';
import { buildDiff, compactDiff } from './diff';
import { HistoryStore } from './history';
import {
  applyEdit,
  loadDocument,
  parseText,
  sha256,
  valueAt,
} from './parser';
import type {
  ApplyOptions,
  ApplyResult,
  ConfigChange,
  ConfigDiff,
  ConfigFile,
  LoadedDocument,
  Risk,
} from './types';

export interface EngineOptions {
  backups: BackupStore;
  history: HistoryStore;
  prune?: { maxEntries: number; retentionDays: number };
}

function deriveFile(filePath: string): ConfigFile {
  return {
    path: filePath,
    scope: 'user',
    format: filePath.endsWith('.jsonc') ? 'jsonc' : 'json',
    exists: true,
    writable: true,
    origin: 'candidate',
    label: path.basename(filePath),
  };
}

function tokenFor(doc: LoadedDocument, change: ConfigChange): string {
  return sha256(`${doc.hash}\u0000${JSON.stringify({ path: change.path, op: change.op, value: change.value })}`);
}

function riskFor(change: ConfigChange): Risk {
  if (change.risk) return change.risk;
  const joined = change.path.join('.');
  if (/permission|policy|tool/i.test(joined) || change.op === 'delete') return 'high';
  if (/mcp|plugin|provider|agent.*model/i.test(joined)) return 'medium';
  return 'low';
}

function summarize(change: ConfigChange): string {
  const target = change.path.join('.');
  if (change.op === 'delete') return `Remove ${target}`;
  return `Set ${target}`;
}

export class ConfigEngine {
  private files = new Map<string, ConfigFile>();

  constructor(private readonly options: EngineOptions) {}

  setFiles(files: ConfigFile[]): void {
    this.files = new Map(files.map((file) => [file.path, file]));
  }

  private pruneBackups(): void {
    const policy = this.options.prune;
    if (!policy) return;
    void this.options.backups.prune(policy.maxEntries, policy.retentionDays).catch(() => undefined);
  }

  fileFor(filePath: string): ConfigFile {
    return this.files.get(filePath) ?? deriveFile(filePath);
  }

  async read(filePath: string): Promise<LoadedDocument> {
    return loadDocument(this.fileFor(filePath));
  }

  async preview(change: ConfigChange): Promise<ConfigDiff> {
    const doc = await this.read(change.file);
    if (doc.issues.length > 0) {
      throw new AppError('CONFIG_PARSE_ERROR', `${change.file} does not parse; edit it with the raw editor first.`, {
        details: doc.issues,
      });
    }

    const { text: newText } = applyEdit(doc.text, change.path, change.value, change.op, doc.indent, doc.eol);
    const parsed = parseText(newText);
    if (parsed.issues.length > 0) {
      throw new AppError('CONFIG_VALIDATION_ERROR', 'The proposed change would produce invalid JSON.', {
        details: parsed.issues,
      });
    }

    const diff = buildDiff(doc.text, newText);
    return {
      file: change.file,
      rows: compactDiff(diff.rows),
      added: diff.added,
      removed: diff.removed,
      risk: riskFor(change),
      token: tokenFor(doc, change),
      newText,
      summary: summarize(change),
    };
  }

  async previewText(filePath: string, nextText: string): Promise<ConfigDiff> {
    const doc = await this.read(filePath);
    const parsed = parseText(nextText);
    if (parsed.issues.length > 0) {
      throw new AppError('CONFIG_VALIDATION_ERROR', 'The edited text is not valid JSON/JSONC.', {
        details: parsed.issues,
      });
    }
    const diff = buildDiff(doc.text, nextText);
    return {
      file: filePath,
      rows: compactDiff(diff.rows),
      added: diff.added,
      removed: diff.removed,
      risk: 'medium',
      token: sha256(`${doc.hash}\u0000raw\u0000${sha256(nextText)}`),
      newText: nextText,
      summary: 'Raw configuration edit',
    };
  }

  async apply(change: ConfigChange, options: ApplyOptions): Promise<ApplyResult> {
    const before = await this.read(change.file);
    const expected = tokenFor(before, change);
    if (expected !== options.token) {
      return {
        ok: false,
        code: 'CONFIG_DRIFT_ERROR',
        message: 'The file changed after the preview was generated.',
        rolledBack: false,
        file: change.file,
        suggestion: 'Review the new diff and apply again.',
      };
    }

    const diff = await this.preview(change);
    if (options.dryRun) {
      return { ok: true, file: change.file, backupId: null, historyId: 'dry-run', added: diff.added, removed: diff.removed };
    }
    if (diff.added === 0 && diff.removed === 0) {
      return { ok: true, file: change.file, backupId: null, historyId: 'no-op', added: 0, removed: 0 };
    }

    let backupId: string | null = null;
    if (options.createBackup !== false) {
      try {
        const entry = await this.options.backups.create([{ path: change.file, content: before.raw }], 'auto');
        backupId = entry.id;
        this.pruneBackups();
      } catch (error) {
        return {
          ok: false,
          code: 'CONFIG_BACKUP_ERROR',
          message: 'Could not create a backup, so the file was not modified.',
          rolledBack: false,
          file: change.file,
          suggestion: 'Check the backup location and permissions.',
          ...(error ? { details: String(error) } : {}),
        } as ApplyResult;
      }
    }

    const content = `${before.bom ? '\uFEFF' : ''}${diff.newText}`;
    try {
      await atomicWriteFile(change.file, content);
    } catch (error) {
      await this.options.history.append({
        file: change.file,
        path: change.path.join('.'),
        op: change.op,
        oldValue: valueAt(before.text, change.path),
        newValue: change.value,
        result: 'failed',
        ...(backupId ? { backupId } : {}),
      }).catch(() => undefined);
      return {
        ok: false,
        code: 'CONFIG_WRITE_ERROR',
        message: 'The file could not be written.',
        rolledBack: false,
        file: change.file,
        suggestion: 'Check file permissions and free disk space.',
        ...(error ? { details: String(error) } : {}),
      } as ApplyResult;
    }

    const after = await this.read(change.file);
    if (after.issues.length > 0 || after.hash === before.hash) {
      // Verify failed: restore the exact previous bytes.
      await atomicWriteFile(change.file, before.raw).catch(() => undefined);
      await this.options.history.append({
        file: change.file,
        path: change.path.join('.'),
        op: change.op,
        oldValue: valueAt(before.text, change.path),
        newValue: change.value,
        result: 'rolled_back',
        ...(backupId ? { backupId } : {}),
      }).catch(() => undefined);
      return {
        ok: false,
        code: 'CONFIG_VERIFY_ERROR',
        message: 'The written file did not verify; the previous content was restored.',
        rolledBack: true,
        file: change.file,
        suggestion: 'Run diagnostics and review the file manually.',
        ...(after.issues.length ? { details: after.issues } : {}),
      } as ApplyResult;
    }

    const entry = await this.options.history.append({
      file: change.file,
      path: change.path.join('.'),
      op: change.op,
      oldValue: valueAt(before.text, change.path),
      newValue: change.value,
      result: 'applied',
      ...(backupId ? { backupId } : {}),
    }).catch(() => null);

    return {
      ok: true,
      file: change.file,
      backupId,
      historyId: entry?.id ?? 'unrecorded',
      added: diff.added,
      removed: diff.removed,
    } satisfies ApplyResult;
  }

  async applyText(filePath: string, nextText: string, options: { token: string; createBackup?: boolean }): Promise<ApplyResult> {
    const before = await this.read(filePath);
    const expected = sha256(`${before.hash}\u0000raw\u0000${sha256(nextText)}`);
    if (expected !== options.token) {
      return {
        ok: false,
        code: 'CONFIG_DRIFT_ERROR',
        message: 'The file changed after the preview was generated.',
        rolledBack: false,
        file: filePath,
        suggestion: 'Re-open the editor and review the current content.',
      };
    }

    const parsed = parseText(nextText);
    if (parsed.issues.length > 0) {
      return {
        ok: false,
        code: 'CONFIG_VALIDATION_ERROR',
        message: 'The edited text is not valid JSON/JSONC.',
        rolledBack: false,
        file: filePath,
      };
    }

    let backupId: string | null = null;
    if (options.createBackup !== false) {
      try {
        backupId = (await this.options.backups.create([{ path: filePath, content: before.raw }], 'auto')).id;
        this.pruneBackups();
      } catch {
        return {
          ok: false,
          code: 'CONFIG_BACKUP_ERROR',
          message: 'Could not create a backup, so the file was not modified.',
          rolledBack: false,
          file: filePath,
        };
      }
    }

    const content = `${before.bom ? '\uFEFF' : ''}${nextText}`;
    try {
      await atomicWriteFile(filePath, content);
    } catch {
      return {
        ok: false,
        code: 'CONFIG_WRITE_ERROR',
        message: 'The file could not be written.',
        rolledBack: false,
        file: filePath,
      };
    }

    const after = await this.read(filePath);
    if (after.issues.length > 0) {
      await atomicWriteFile(filePath, before.raw).catch(() => undefined);
      await this.options.history.append({
        file: filePath,
        path: '(raw)',
        op: 'restore',
        oldValue: '(previous)',
        newValue: '(edited)',
        result: 'rolled_back',
        ...(backupId ? { backupId } : {}),
      });
      return {
        ok: false,
        code: 'CONFIG_VERIFY_ERROR',
        message: 'The edited file failed verification; the previous content was restored.',
        rolledBack: true,
        file: filePath,
      };
    }

    const history = await this.options.history.append({
      file: filePath,
      path: '(raw)',
      op: 'restore',
      oldValue: '(previous)',
      newValue: '(edited)',
      result: 'applied',
      ...(backupId ? { backupId } : {}),
    }).catch(() => null);

    return {
      ok: true,
      file: filePath,
      backupId,
      historyId: history?.id ?? 'unrecorded',
      added: 0,
      removed: 0,
    } satisfies ApplyResult;
  }

  async restoreBackup(id: string): Promise<ApplyResult> {
    const contents = await this.options.backups.readContents(id);
    const current = await Promise.all(
      contents.map(async (file) => ({
        path: file.path,
        content: (await this.read(file.path)).raw,
      })),
    );

    let safety = null as string | null;
    try {
      safety = (await this.options.backups.create(current, 'restore', `before-restore-${id}`)).id;
    } catch {
      return {
        ok: false,
        code: 'CONFIG_BACKUP_ERROR',
        message: 'Could not back up the current state, so the restore was cancelled.',
        rolledBack: false,
        file: contents[0]?.path ?? '',
      };
    }

    const written: Array<{ path: string; previous: string }> = [];
    try {
      for (const [index, file] of contents.entries()) {
        const previous = current[index]?.content ?? '';
        await atomicWriteFile(file.path, file.content);
        written.push({ path: file.path, previous });
      }

      for (const file of contents) {
        const after = await this.read(file.path);
        if (after.issues.length > 0) throw new Error(`restored file does not parse: ${file.path}`);
      }
    } catch (error) {
      for (const file of written.reverse()) {
        await atomicWriteFile(file.path, file.previous).catch(() => undefined);
      }
      await this.options.history.append({
        file: contents[0]?.path ?? '',
        path: '(restore)',
        op: 'restore',
        oldValue: '(current)',
        newValue: `backup ${id}`,
        result: 'rolled_back',
        ...(safety ? { backupId: safety } : {}),
      });
      return {
        ok: false,
        code: 'CONFIG_VERIFY_ERROR',
        message: 'The restore failed verification and was rolled back.',
        rolledBack: true,
        file: contents[0]?.path ?? '',
        ...(error ? { suggestion: String(error) } : {}),
      };
    }

    await this.options.history.append({
      file: contents[0]?.path ?? '',
      path: '(restore)',
      op: 'restore',
      oldValue: '(current)',
      newValue: `backup ${id}`,
      result: 'restored',
      ...(safety ? { backupId: safety } : {}),
    });

    return { ok: true, file: contents[0]?.path ?? '', backupId: safety, historyId: 'restore', added: 0, removed: 0 };
  }
}
