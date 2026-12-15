import { promises as fs } from 'node:fs';
import path from 'node:path';

export const THEME_TOKENS = ['accent', 'success', 'warning', 'error', 'dim', 'text', 'border', 'selected'] as const;
export type ThemeToken = (typeof THEME_TOKENS)[number];
export type ThemeOverrides = Partial<Record<ThemeToken, string>>;

export interface AppSettings {
  opencodePath?: string;
  backupRetentionDays: number;
  maxBackups: number;
  confirmDestructive: boolean;
  advanced: boolean;
  usageCollection: boolean;
  /** 0 = all time; otherwise number of days. */
  usageDays: number;
  usageProjectOnly: boolean;
  customTheme?: ThemeOverrides;
  refreshSeconds: number;
  theme: 'dark' | 'light' | 'plain';
  defaultSection: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  backupRetentionDays: 90,
  maxBackups: 50,
  confirmDestructive: true,
  advanced: false,
  usageCollection: true,
  usageDays: 0,
  usageProjectOnly: false,
  refreshSeconds: 0,
  theme: 'dark',
  defaultSection: 'dashboard',
};

export async function loadSettings(file: string): Promise<AppSettings> {
  try {
    const raw = await fs.readFile(file, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(file: string, settings: AppSettings): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(settings, null, 2) + '\n', { mode: 0o600 });
  await fs.rename(tmp, file);
}
