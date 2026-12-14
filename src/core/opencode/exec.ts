import { execFile } from 'node:child_process';

export interface RunResult {
  stdout: string;
  stderr: string;
  code: number | null;
  timedOut: boolean;
  error?: string;
}

export interface RunOptions {
  timeoutMs?: number;
  cwd?: string;
  maxBuffer?: number;
  env?: NodeJS.ProcessEnv;
}

/** Run a command without a shell, with a hard timeout. Never throws for non-zero exits. */
export function run(file: string, args: string[], options: RunOptions = {}): Promise<RunResult> {
  return new Promise((resolve) => {
    const child = execFile(
      file,
      args,
      {
        timeout: options.timeoutMs ?? 8000,
        cwd: options.cwd,
        maxBuffer: options.maxBuffer ?? 8 * 1024 * 1024,
        env: options.env ?? process.env,
        windowsHide: true,
      },
      (error, stdout, stderr) => {
        const code =
          error && typeof (error as NodeJS.ErrnoException).code === 'number'
            ? ((error as NodeJS.ErrnoException).code as unknown as number)
            : error
              ? null
              : 0;
        resolve({
          stdout: stdout ?? '',
          stderr: stderr ?? '',
          code,
          timedOut: Boolean(error && (error as { killed?: boolean }).killed),
          error: error ? error.message : undefined,
        });
      },
    );
    child.on('error', () => undefined);
  });
}
