import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';

const RETRIES = process.platform === 'win32' ? 6 : 1;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Write a file atomically: temp file in the same directory, fsync, then rename.
 * A crash leaves either the previous file or the complete new file, never a partial write.
 */
export async function atomicWriteFile(file: string, content: string, mode?: number): Promise<void> {
  const dir = path.dirname(file);
  await fs.mkdir(dir, { recursive: true });

  let fileMode = mode;
  if (fileMode === undefined) {
    try {
      fileMode = (await fs.stat(file)).mode & 0o777;
    } catch {
      fileMode = 0o644;
    }
  }

  const tmp = path.join(dir, `.${path.basename(file)}.${process.pid}.${randomUUID()}.tmp`);
  const handle = await fs.open(tmp, 'wx', fileMode);
  try {
    await handle.writeFile(content, 'utf8');
    await handle.sync();
  } finally {
    await handle.close();
  }

  let lastError: unknown;
  for (let attempt = 0; attempt < RETRIES; attempt += 1) {
    try {
      await fs.rename(tmp, file);
      lastError = undefined;
      break;
    } catch (error) {
      lastError = error;
      // Windows indexers/AV can briefly hold the destination open.
      await delay(40 * (attempt + 1));
    }
  }

  if (lastError) {
    await fs.rm(tmp, { force: true }).catch(() => undefined);
    throw lastError;
  }

  // Best-effort directory sync so the rename survives a crash on POSIX.
  if (process.platform !== 'win32') {
    try {
      const dirHandle = await fs.open(dir, 'r');
      try {
        await dirHandle.sync();
      } finally {
        await dirHandle.close();
      }
    } catch {
      // Directory fsync is not supported on every filesystem.
    }
  }
}
