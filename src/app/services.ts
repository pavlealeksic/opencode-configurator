import path from 'node:path';
import { appPaths, configuratorHome } from '../core/paths';
import { ConfigEngine } from '../core/config/engine';
import { BackupStore } from '../core/config/backup';
import { HistoryStore } from '../core/config/history';
import { loadSettings, saveSettings, type AppSettings } from '../core/settings/store';

export interface Services {
  paths: ReturnType<typeof appPaths>;
  settings: AppSettings;
  backups: BackupStore;
  history: HistoryStore;
  engine: ConfigEngine;
  saveSettings(next: AppSettings): Promise<void>;
}

export async function createServices(overrides: Partial<AppSettings> = {}): Promise<Services> {
  const home = configuratorHome();
  const paths = appPaths(home);
  const settings = { ...(await loadSettings(paths.settings)), ...overrides };
  const backups = new BackupStore(paths.backups);
  const history = new HistoryStore(paths.history);
  await backups.init();
  const engine = new ConfigEngine({
    backups,
    history,
    prune: { maxEntries: settings.maxBackups, retentionDays: settings.backupRetentionDays },
  });
  return {
    paths,
    settings,
    backups,
    history,
    engine,
    async saveSettings(next: AppSettings) {
      await saveSettings(paths.settings, next);
    },
  };
}

export function profilePath(services: Services, id: string): string {
  return path.join(services.paths.profiles, `${id}.json`);
}
