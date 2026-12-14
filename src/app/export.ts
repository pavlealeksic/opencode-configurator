import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { Services } from './services';
import { exportProfile } from '../core/profiles/profiles';

/** Write a user-requested export outside the OpenCode config tree. */
export async function exportsDir(services: Services): Promise<string> {
  const dir = path.join(services.paths.home, 'exports');
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  return dir;
}

export async function writeExport(services: Services, filename: string, content: string): Promise<string> {
  const dir = await exportsDir(services);
  const safe = filename.replace(/[^a-zA-Z0-9._-]+/g, '-');
  const target = path.join(dir, safe);
  await fs.writeFile(target, content, { mode: 0o600 });
  return target;
}

/** Export a stored profile through the redacting exporter. */
export async function exportProfileFile(services: Services, profileId: string): Promise<string> {
  const dir = await exportsDir(services);
  const target = path.join(dir, `profile-${profileId}.json`);
  await exportProfile(services.paths.profiles, profileId, target);
  return target;
}
