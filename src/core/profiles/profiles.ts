import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { parse as parseJsonc } from 'jsonc-parser';
import type { ConfigEngine } from '../config/engine';
import type { ConfigDiff } from '../config/types';
import { redact, redactText } from '../security/secrets';
import { expandHome } from '../paths';

export interface ProfileFile {
  path: string;
  content: string;
}

export interface Profile {
  version: 1;
  id: string;
  name: string;
  description?: string;
  created: string;
  redacted: boolean;
  files: ProfileFile[];
}

export interface ProfilePreview {
  file: string;
  diff: ConfigDiff;
}

export interface ProfileApplyResult {
  ok: boolean;
  changed: number;
  files: string[];
  error?: string;
  rolledBack: boolean;
}

function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return slug || 'profile';
}

async function ensureDir(dir: string): Promise<void> {
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
}

export async function listProfiles(dir: string): Promise<Profile[]> {
  let entries: string[] = [];
  try {
    entries = await fs.readdir(dir);
  } catch {
    return [];
  }
  const profiles: Profile[] = [];
  for (const entry of entries) {
    if (!entry.endsWith('.json')) continue;
    try {
      const raw = await fs.readFile(path.join(dir, entry), 'utf8');
      const parsed = JSON.parse(raw) as Profile;
      if (parsed.version === 1 && typeof parsed.id === 'string' && Array.isArray(parsed.files)) profiles.push(parsed);
    } catch {
      // Skip torn or foreign files.
    }
  }
  return profiles.sort((a, b) => b.created.localeCompare(a.created));
}

export async function createProfile(
  dir: string,
  input: { name: string; description?: string; files: ProfileFile[]; redacted?: boolean },
): Promise<Profile> {
  await ensureDir(dir);
  const base = slugify(input.name);
  let id = base;
  let counter = 1;
  while (true) {
    try {
      await fs.access(path.join(dir, `${id}.json`));
      counter += 1;
      id = `${base}-${counter}`;
    } catch {
      break;
    }
  }

  const profile: Profile = {
    version: 1,
    id,
    name: input.name,
    ...(input.description ? { description: input.description } : {}),
    created: new Date().toISOString(),
    redacted: Boolean(input.redacted),
    files: input.files,
  };
  const target = path.join(dir, `${id}.json`);
  const tmp = `${target}.${process.pid}.${randomUUID().slice(0, 6)}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(profile, null, 2) + '\n', { mode: 0o600 });
  await fs.rename(tmp, target);
  return profile;
}

export async function deleteProfile(dir: string, id: string): Promise<void> {
  await fs.rm(path.join(dir, `${id}.json`), { force: true });
}

export async function exportProfile(dir: string, id: string, destination: string): Promise<Profile> {
  const profile = (await listProfiles(dir)).find((entry) => entry.id === id);
  if (!profile) throw new Error(`Profile ${id} not found`);
  const redacted: Profile = {
    ...profile,
    redacted: true,
    files: profile.files.map((file) => {
      const value: unknown = parseJsonc(file.content, undefined, { allowTrailingComma: true, allowEmptyContent: true });
      if (value === undefined) {
        // Not parseable: still scrub secret-shaped text so an export cannot leak it verbatim.
        return { path: file.path, content: redactText(file.content) };
      }
      return { path: file.path, content: JSON.stringify(redact(value), null, 2) + '\n' };
    }),
  };
  await fs.writeFile(destination, JSON.stringify(redacted, null, 2) + '\n', { mode: 0o600 });
  return redacted;
}

export async function importProfile(dir: string, sourcePath: string): Promise<Profile> {
  const raw = await fs.readFile(expandHome(sourcePath), 'utf8');
  const parsed = JSON.parse(raw) as Profile;
  if (parsed.version !== 1 || !Array.isArray(parsed.files)) throw new Error('Not a valid profile file');
  return createProfile(dir, {
    name: parsed.name || path.basename(sourcePath, '.json'),
    ...(parsed.description ? { description: parsed.description } : {}),
    files: parsed.files,
    redacted: Boolean(parsed.redacted),
  });
}

export async function previewProfile(engine: ConfigEngine, profile: Profile): Promise<ProfilePreview[]> {
  const previews: ProfilePreview[] = [];
  for (const file of profile.files) {
    previews.push({ file: file.path, diff: await engine.previewText(file.path, file.content) });
  }
  return previews;
}

export async function applyProfile(engine: ConfigEngine, profile: Profile): Promise<ProfileApplyResult> {
  const previews = await previewProfile(engine, profile);
  const applied: Array<{ path: string; backupId: string | null }> = [];

  for (const [index, file] of profile.files.entries()) {
    const preview = previews[index];
    if (!preview) continue;
    const result = await engine.applyText(file.path, file.content, { token: preview.diff.token });
    if (!result.ok) {
      for (const entry of applied.reverse()) {
        if (entry.backupId) await engine.restoreBackup(entry.backupId).catch(() => undefined);
      }
      return {
        ok: false,
        changed: applied.length,
        files: applied.map((entry) => entry.path),
        error: result.message,
        rolledBack: true,
      };
    }
    applied.push({ path: file.path, backupId: result.backupId });
  }

  return { ok: true, changed: applied.length, files: applied.map((entry) => entry.path), rolledBack: false };
}
