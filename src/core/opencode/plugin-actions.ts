import { redactText } from '../security/secrets';
import { run } from './exec';

export interface PluginActionResult {
  ok: boolean;
  output: string;
}

function stripAnsi(text: string): string {
  return text.replace(/\x1B\[[0-9;?]*[A-Za-z]/g, '');
}

async function invoke(executable: string, cwd: string, args: string[], timeoutMs: number): Promise<PluginActionResult> {
  const result = await run(executable, args, { cwd, timeoutMs });
  const combined = stripAnsi([result.stdout, result.stderr, result.error].filter(Boolean).join('\n')).trim();
  return {
    ok: result.code === 0,
    output: redactText(combined) || (result.code === 0 ? 'Done.' : `Exited with code ${result.code ?? 'unknown'}.`),
  };
}

function validateSpec(spec: string): string {
  const value = spec.trim();
  if (!value) throw new Error('A package specifier is required.');
  if (value.startsWith('-') || /\s/.test(value)) throw new Error('Invalid package specifier.');
  return value;
}

/** Runs the verified `opencode plugin add` command. Requires explicit user confirmation. */
export async function pluginAdd(executable: string, cwd: string, spec: string): Promise<PluginActionResult> {
  return invoke(executable, cwd, ['plugin', 'add', validateSpec(spec)], 180000);
}

/** Runs the verified `opencode plugin remove` command. */
export async function pluginRemove(executable: string, cwd: string, spec: string): Promise<PluginActionResult> {
  return invoke(executable, cwd, ['plugin', 'remove', validateSpec(spec)], 120000);
}

export async function pluginCheck(executable: string, cwd: string, target?: string): Promise<PluginActionResult> {
  return invoke(executable, cwd, ['plugin', 'check', ...(target ? [validateSpec(target)] : [])], 120000);
}

export async function pluginUpdate(executable: string, cwd: string, target?: string): Promise<PluginActionResult> {
  return invoke(executable, cwd, ['plugin', 'update', ...(target ? [validateSpec(target)] : [])], 180000);
}
