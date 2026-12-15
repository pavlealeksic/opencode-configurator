import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackupStore } from '../../src/core/config/backup';
import { ConfigEngine } from '../../src/core/config/engine';
import { HistoryStore } from '../../src/core/config/history';
import { applyEdit, loadDocument, parseText } from '../../src/core/config/parser';
import type { ConfigFile } from '../../src/core/config/types';

let root: string;
let file: string;
let engine: ConfigEngine;
let backups: BackupStore;
let history: HistoryStore;

const jsonc = `{
  // keep this comment
  "model": "a/b",
  "customUnknown": { "keep": true },
  "agents": {
    "build": { "model": "c/d" }
  }
}
`;

function configFile(filePath: string): ConfigFile {
  return {
    path: filePath,
    scope: 'user',
    format: filePath.endsWith('.jsonc') ? 'jsonc' : 'json',
    exists: true,
    writable: true,
    origin: 'document',
    label: path.basename(filePath),
  };
}

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'occ-engine-'));
  file = path.join(root, 'opencode.jsonc');
  await fs.writeFile(file, jsonc);
  backups = new BackupStore(path.join(root, 'backups'));
  history = new HistoryStore(path.join(root, 'history.jsonl'));
  engine = new ConfigEngine({ backups, history });
  engine.setFiles([configFile(file)]);
  await backups.init();
});

afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

describe('parser', () => {
  it('detects duplicate keys without rejecting the file', () => {
    const parsed = parseText('{"a": 1, "a": 2}');
    expect(parsed.issues).toHaveLength(0);
    expect(parsed.duplicates).toHaveLength(1);
    expect(parsed.duplicates[0]?.message).toContain('Duplicate key');
  });

  it('reports malformed input with a location', () => {
    const parsed = parseText('{\n  "a": ,\n}');
    expect(parsed.issues.length).toBeGreaterThan(0);
    expect(parsed.issues[0]?.line).toBe(2);
  });

  it('preserves comments and unknown keys in a targeted edit', () => {
    const loaded = { indent: { insertSpaces: true, tabSize: 2 }, eol: '\n' as const };
    const result = applyEdit(jsonc, ['agents', 'build', 'model'], 'e/f', 'set', loaded.indent, loaded.eol);
    expect(result.text).toContain('// keep this comment');
    expect(result.text).toContain('"customUnknown"');
    expect(result.text).toContain('"model": "e/f"');
    expect(result.text).toContain('"model": "a/b"');
  });

  it('preserves a BOM and CRLF line endings', async () => {
    const bomFile = path.join(root, 'bom.jsonc');
    await fs.writeFile(bomFile, '\uFEFF{\r\n  "a": 1\r\n}\r\n');
    const doc = await loadDocument(configFile(bomFile));
    expect(doc.bom).toBe(true);
    expect(doc.eol).toBe('\r\n');
  });
});

describe('engine apply', () => {
  it('applies a minimal edit, backs up and records history', async () => {
    const before = await fs.readFile(file, 'utf8');
    const change = {
      file,
      path: ['agents', 'build', 'model'],
      value: 'e/f',
      op: 'set' as const,
      reason: 'test',
    };
    const preview = await engine.preview(change);
    expect(preview.added).toBe(1);
    expect(preview.removed).toBe(1);

    const result = await engine.apply(change, { token: preview.token });
    expect(result.ok).toBe(true);

    const after = await fs.readFile(file, 'utf8');
    expect(after).toContain('"model": "e/f"');
    expect(after).toContain('// keep this comment');
    expect(after).toContain('"customUnknown"');
    expect(after).not.toBe(before);

    const entries = await backups.list();
    expect(entries).toHaveLength(1);
    expect(entries[0]?.files[0]?.originalPath).toBe(file);

    const log = await history.list();
    expect(log[0]?.result).toBe('applied');
    expect(log[0]?.path).toBe('agents.build.model');
  });

  it('refuses to clobber a file changed after preview', async () => {
    const change = {
      file,
      path: ['model'],
      value: 'x/y',
      op: 'set' as const,
      reason: 'drift',
    };
    const preview = await engine.preview(change);
    await fs.writeFile(file, jsonc.replace('a/b', 'changed/elsewhere'));

    const result = await engine.apply(change, { token: preview.token });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('CONFIG_DRIFT_ERROR');
    expect(await fs.readFile(file, 'utf8')).toContain('changed/elsewhere');
  });

  it('treats an unchanged value as a no-op', async () => {
    const change = { file, path: ['model'], value: 'a/b', op: 'set' as const, reason: 'same' };
    const preview = await engine.preview(change);
    const result = await engine.apply(change, { token: preview.token });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.historyId).toBe('no-op');
      expect(result.backupId).toBeNull();
    }
  });

  it('restores a backup byte-for-byte', async () => {
    const original = await fs.readFile(file, 'utf8');
    const change = { file, path: ['model'], value: 'z/z', op: 'set' as const, reason: 'restore test' };
    const preview = await engine.preview(change);
    const applied = await engine.apply(change, { token: preview.token });
    expect(applied.ok).toBe(true);
    const backupId = applied.ok ? applied.backupId : null;
    expect(backupId).toBeTruthy();

    const restored = await engine.restoreBackup(backupId as string);
    expect(restored.ok).toBe(true);
    expect(await fs.readFile(file, 'utf8')).toBe(original);
  });

  it('preserves a BOM and CRLF line endings through an edit', async () => {
    const bomFile = path.join(root, 'bom-edit.jsonc');
    await fs.writeFile(bomFile, '\uFEFF{\r\n  "a": 1\r\n}\r\n');
    engine.setFiles([configFile(bomFile)]);
    const change = { file: bomFile, path: ['b'], value: 2, op: 'set' as const, reason: 'crlf' };
    const preview = await engine.preview(change);
    const result = await engine.apply(change, { token: preview.token });
    expect(result.ok).toBe(true);
    const raw = await fs.readFile(bomFile, 'utf8');
    expect(raw.charCodeAt(0)).toBe(0xfeff);
    expect(raw).toContain('\r\n  "b": 2');
    expect(/[^\r]\n/.test(raw)).toBe(false);
  });

  it('deletes a key without stripping surrounding comments or leaving invalid commas', async () => {
    const delFile = path.join(root, 'delete.jsonc');
    await fs.writeFile(delFile, '{\n  // lead\n  "removeMe": 1,\n  // keep\n  "keep": true\n}\n');
    engine.setFiles([configFile(delFile)]);
    const first = { file: delFile, path: ['removeMe'], op: 'delete' as const, reason: 'delete first' };
    const firstPreview = await engine.preview(first);
    expect((await engine.apply(first, { token: firstPreview.token })).ok).toBe(true);
    let raw = await fs.readFile(delFile, 'utf8');
    expect(raw).not.toContain('removeMe');
    expect(raw).toContain('// keep');
    expect(raw).toContain('// lead');
    expect(JSON.parse(raw.replace(/\/\/.*$/gm, ''))).toEqual({ keep: true });

    const second = { file: delFile, path: ['keep'], op: 'delete' as const, reason: 'delete last' };
    const secondPreview = await engine.preview(second);
    expect((await engine.apply(second, { token: secondPreview.token })).ok).toBe(true);
    raw = await fs.readFile(delFile, 'utf8');
    expect(raw).not.toContain('"keep"');
    expect(() => JSON.parse(raw.replace(/\/\/.*$/gm, ''))).not.toThrow();
  });

  it('does not write when the file does not parse', async () => {
    await fs.writeFile(file, '{ "broken": ');
    const change = { file, path: ['model'], value: 'a/b', op: 'set' as const, reason: 'broken' };
    await expect(engine.preview(change)).rejects.toMatchObject({ code: 'CONFIG_PARSE_ERROR' });
    expect(await fs.readFile(file, 'utf8')).toBe('{ "broken": ');
  });
});

describe('engine raw text', () => {
  it('rejects invalid raw text before writing', async () => {
    const preview = await engine.previewText(file, '{"model": "a/b"}');
    expect(preview.added).toBeGreaterThan(0);

    await expect(engine.previewText(file, '{ nope')).rejects.toMatchObject({
      code: 'CONFIG_VALIDATION_ERROR',
    });
    expect(await fs.readFile(file, 'utf8')).toBe(jsonc);
  });
});
