import type { Environment } from './environment';
import type { Services } from './services';
import type { WizardOptions, WizardStep } from '../ui/types';
import { runDiagnostics } from '../core/diagnostics/checks';
import { createProfile } from '../core/profiles/profiles';
import { displayPath } from './edits';

export function buildWizardOptions(env: Environment, services: Services, navigate: (section: string) => void): WizardOptions {
  const report = runDiagnostics(env);
  const existing = env.discovery.files.filter((file) => file.exists);
  const candidates = env.discovery.files.filter((file) => !file.exists);
  const running = env.sessions.filter((session) => session.status === 'running' || session.status === 'retry').length;

  const detect: WizardStep = {
    title: 'Detect installation',
    lines: [
      `OpenCode: ${env.installation.available ? `v${env.installation.version} (${env.installation.executable})` : 'not detected'}`,
      `Config directory: ${displayPath(env.discovery.configDir)}`,
      `Project: ${displayPath(env.discovery.projectDir)}`,
      `Runtime API: ${env.api ? 'available' : 'unavailable'}`,
      `Tested compatibility: ${env.capabilities.tested ? 'verified for this version' : `untested (verified on ${env.capabilities.testedVersion})`}`,
    ],
  };

  const files: WizardStep = {
    title: 'Review configuration files',
    lines: [
      `${existing.length} existing, ${candidates.length} not created.`,
      '',
      'Existing files:',
      ...(existing.length > 0 ? existing.slice(0, 12).map((file) => `  • ${displayPath(file.path)} [${file.scope}${file.writable ? '' : ', read-only'}]`) : ['  none']),
      ...(candidates.length > 0 ? ['', 'Candidates (not created):', ...candidates.slice(0, 6).map((file) => `  ○ ${displayPath(file.path)}`)] : []),
    ],
  };

  const inventory: WizardStep = {
    title: 'Review environment',
    lines: [
      `Providers: ${env.providers.length} (${env.providers.filter((provider) => provider.configured).length} in config)`,
      `Models: ${env.models.length || 'unavailable'}`,
      `Agents: ${env.agents.length} (${env.agents.filter((agent) => agent.custom).length} custom)`,
      `MCP servers: ${env.mcp.length} (${env.mcp.filter((server) => server.status?.connected).length} connected)`,
      `Plugins: ${env.plugins.length} · Skills: ${env.skills.length}`,
      `Sessions: ${env.sessions.length} (${running} running)`,
      '',
      'Existing configuration is preserved; nothing is reset or migrated automatically.',
    ],
  };

  const healthLines = report.issues.slice(0, 8).map((issue) => `  ${issue.severity === 'error' ? '✗' : issue.severity === 'warning' ? '!' : '·'} ${issue.title}`);
  const health: WizardStep = {
    title: 'Health check',
    lines: [
      `Overall health: ${report.health}`,
      `${report.stats.files} file(s), ${report.stats.malformed} malformed`,
      '',
      ...(healthLines.length > 0 ? healthLines : ['No issues detected.']),
      ...(report.issues.length > healthLines.length ? [`  … ${report.issues.length - healthLines.length} more in Diagnostics`] : []),
    ],
  };

  const finish: WizardStep = {
    title: 'Choose next steps',
    lines: [
      'Nothing has been written during this wizard.',
      '',
      'b  Create a manual backup of the current configuration files',
      'p  Save a profile snapshot (stored locally, not applied)',
      'd  Open Diagnostics for details and repairs',
      '←/→ review previous steps · esc close',
      '',
      'All future edits still go through preview → backup → verify → history.',
    ],
  };

  return {
    title: 'Setup wizard',
    steps: [detect, files, inventory, health, finish],
    onBackup: async () => {
      const filesToBackup = [...env.documents.values()].filter((doc) => doc.file.exists).map((doc) => ({ path: doc.file.path, content: doc.raw }));
      if (filesToBackup.length === 0) return 'No configuration files to back up.';
      const entry = await services.backups.create(filesToBackup, 'manual');
      await services.backups.prune(services.settings.maxBackups, services.settings.backupRetentionDays);
      return `Backup ${entry.id.slice(0, 24)} created with ${filesToBackup.length} file(s).`;
    },
    onCreateProfile: async () => {
      const filesToStore = [...env.documents.values()].filter((doc) => doc.file.exists).map((doc) => ({ path: doc.file.path, content: doc.raw }));
      if (filesToStore.length === 0) return 'No configuration files to snapshot.';
      const name = `Setup ${new Date().toISOString().slice(0, 10)}`;
      const profile = await createProfile(services.paths.profiles, { name, description: 'Created by the setup wizard', files: filesToStore });
      return `Profile "${profile.name}" saved locally.`;
    },
    onDiagnostics: () => navigate('diagnostics'),
  };
}
