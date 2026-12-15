import { promises as fs } from 'node:fs';
import { parse as parseJsonc } from 'jsonc-parser';
import { AppError } from '../errors';
import { expandHome } from '../paths';

/** Read an agent definition JSON/JSONC file and validate its basic shape. */
export async function readAgentDefinition(filePath: string): Promise<Record<string, unknown>> {
  let raw: string;
  try {
    raw = await fs.readFile(expandHome(filePath), 'utf8');
  } catch (error) {
    throw new AppError('CONFIG_NOT_FOUND', `Agent file not found: ${String(error)}`);
  }
  const errors: Parameters<typeof parseJsonc>[1] = [];
  const parsed: unknown = parseJsonc(raw, errors, { allowTrailingComma: true });
  if (errors && errors.length > 0) throw new AppError('CONFIG_VALIDATION_ERROR', 'Agent file is not valid JSON/JSONC.');
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new AppError('CONFIG_VALIDATION_ERROR', 'Agent definition must be a JSON object.');
  }
  const record = parsed as Record<string, unknown>;
  if (record.mode !== undefined && typeof record.mode === 'string' && !['subagent', 'primary', 'all'].includes(record.mode)) {
    throw new AppError('CONFIG_VALIDATION_ERROR', 'Agent mode must be subagent, primary or all.');
  }
  for (const key of ['description', 'model', 'system', 'prompt'] as const) {
    if (record[key] !== undefined && typeof record[key] !== 'string') {
      throw new AppError('CONFIG_VALIDATION_ERROR', `Agent field "${key}" must be a string.`);
    }
  }
  return record;
}
