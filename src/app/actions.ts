import path from 'node:path';
import { AppError, errorMessage } from '../core/errors';
import type { ConfigChange, ConfigDiff } from '../core/config/types';
import type { Services } from './services';
import type { UiApi } from '../ui/types';

function failureMessage(error: unknown): string {
  if (error instanceof AppError) {
    return error.suggestion ? `${error.message} ${error.suggestion}` : error.message;
  }
  return errorMessage(error);
}

export async function previewChange(
  services: Services,
  ui: UiApi,
  change: ConfigChange,
  title: string,
): Promise<void> {
  try {
    const diff = await services.engine.preview(change);
    ui.diff({
      title,
      file: change.file,
      diff,
      note: change.op === 'delete' ? 'This removes a configuration entry.' : undefined,
      apply: async () => {
        const result = await services.engine.apply(change, { token: diff.token });
        if (!result.ok) {
          throw new AppError('CONFIG_WRITE_ERROR', result.message, { suggestion: result.suggestion });
        }
        ui.toast(`Applied to ${path.basename(change.file)}`, 'success');
        await ui.refresh();
      },
    });
  } catch (error) {
    ui.toast(failureMessage(error), 'error');
  }
}

export async function previewText(
  services: Services,
  ui: UiApi,
  filePath: string,
  nextText: string,
  title: string,
  note?: string,
): Promise<void> {
  try {
    const diff = await services.engine.previewText(filePath, nextText);
    ui.diff({
      title,
      file: filePath,
      diff,
      ...(note ? { note } : {}),
      apply: async () => {
        const result = await services.engine.applyText(filePath, nextText, { token: diff.token });
        if (!result.ok) throw new AppError('CONFIG_WRITE_ERROR', result.message, { suggestion: result.suggestion });
        ui.toast(`Saved ${path.basename(filePath)}`, 'success');
        await ui.refresh();
      },
    });
  } catch (error) {
    ui.toast(failureMessage(error), 'error');
  }
}

export function summarizeDiff(diff: ConfigDiff): string {
  return `${diff.summary} (+${diff.added}/-${diff.removed})`;
}
