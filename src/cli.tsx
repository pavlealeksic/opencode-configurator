import React from 'react';
import { render } from 'ink';
import { App, APP_VERSION } from './app/app';
import { loadEnvironment } from './app/environment';
import { createServices } from './app/services';
import { runDiagnostics } from './core/diagnostics/checks';

const HELP = `OpenCode Configurator — configure, customize, control.

Usage:
  opencode-configurator [options]

Options:
  -h, --help        Show this help
  -v, --version     Show the version
      --doctor      Run diagnostics headlessly and print JSON
      --backup      Create a manual backup of discovered config files and exit
      --no-color    Disable color output
`;

function version(): string {
  return APP_VERSION;
}

export async function main(argv: string[]): Promise<void> {
  const args = argv.slice(2);
  if (args.includes('-h') || args.includes('--help')) {
    process.stdout.write(HELP);
    return;
  }
  if (args.includes('-v') || args.includes('--version')) {
    process.stdout.write(`${version()}\n`);
    return;
  }
  if (args.includes('--no-color')) process.env.NO_COLOR = '1';

  const services = await createServices();

  if (args.includes('--doctor')) {
    const env = await loadEnvironment(services);
    const report = runDiagnostics(env);
    process.stdout.write(
      JSON.stringify(
        {
          version: version(),
          opencode: {
            available: env.installation.available,
            version: env.installation.version,
            executable: env.installation.executable,
          },
          config: {
            directory: env.discovery.configDir,
            project: env.discovery.projectDir,
            files: env.discovery.files.map((file) => ({
              path: file.path,
              scope: file.scope,
              exists: file.exists,
              writable: file.writable,
            })),
          },
          health: report.health,
          stats: report.stats,
          issues: report.issues,
        },
        null,
        2,
      ) + '\n',
    );
    process.exitCode = report.health === 'error' ? 1 : 0;
    return;
  }

  if (args.includes('--backup')) {
    const env = await loadEnvironment(services);
    const files = [...env.documents.values()].filter((doc) => doc.file.exists).map((doc) => ({ path: doc.file.path, content: doc.raw }));
    if (files.length === 0) {
      process.stderr.write('No configuration files to back up.\n');
      process.exitCode = 1;
      return;
    }
    const entry = await services.backups.create(files, 'manual');
    await services.backups.prune(services.settings.maxBackups, services.settings.backupRetentionDays);
    process.stdout.write(`Backup ${entry.id} created with ${entry.files.length} file(s).\n`);
    return;
  }

  if (!process.stdout.isTTY) {
    process.stderr.write('The interactive UI needs a TTY. Use --doctor or --backup for headless use.\n');
    process.exitCode = 2;
    return;
  }

  const app = render(<App services={services} />, { exitOnCtrlC: false });
  await app.waitUntilExit();
}
