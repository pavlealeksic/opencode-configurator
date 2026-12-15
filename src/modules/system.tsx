import path from 'node:path';
import { Box, Text, useInput } from 'ink';
import React, { useEffect, useState } from 'react';
import { previewChange } from '../app/actions';
import { displayPath } from '../app/edits';
import { redactConfigText } from '../core/security/secrets';
import { diffFileSets } from '../core/config/compare';
import { readBackupArchive } from '../core/config/backup-archive';
import { exportProfileFile, writeExport } from '../app/export';
import { SECTIONS } from '../app/nav';
import type { ScreenProps } from '../ui/types';
import type { BackupEntry } from '../core/config/backup';
import { runDiagnostics, type DiagnosticReport } from '../core/diagnostics/checks';
import {
  applyProfile,
  createProfile,
  deleteProfile,
  importProfile,
  listProfiles,
  previewProfile,
  type Profile,
} from '../core/profiles/profiles';
import type { AppSettings } from '../core/settings/store';
import { Browser } from '../ui/browser';
import { Field, KeyHints, List, Panel, SectionTitle, type ListItem } from '../ui/components';

export function ProfilesScreen(props: ScreenProps): React.ReactElement {
  const { env, services, ui, active, theme, width, height, intent, clearIntent } = props;
  const [profiles, setProfiles] = useState<Profile[]>([]);

  useEffect(() => {
    let alive = true;
    void listProfiles(services.paths.profiles).then((next) => {
      if (alive) setProfiles(next);
    });
    return () => {
      alive = false;
    };
  }, [env.loadedAt, services.paths.profiles]);

  const create = (): void => {
    ui.form({
      title: 'Create profile',
      note: 'Snapshots the discovered configuration files as they are now.',
      fields: [
        { name: 'name', label: 'Name', required: true, placeholder: 'Multi-agent' },
        { name: 'description', label: 'Description', placeholder: 'Optional' },
      ],
      onSubmit: (values) => {
        const files = [...env.documents.values()].filter((doc) => doc.file.exists).map((doc) => ({ path: doc.file.path, content: doc.raw }));
        if (files.length === 0) return 'No configuration files to snapshot.';
        void createProfile(services.paths.profiles, { name: values.name, description: values.description, files })
          .then(() => listProfiles(services.paths.profiles))
          .then((next) => {
            setProfiles(next);
            ui.toast(`Created profile ${values.name}`, 'success');
          })
          .catch((error: unknown) => ui.toast(String(error), 'error'));
      },
    });
  };

  const remove = (profile: Profile | undefined): void => {
    if (!profile) return;
    ui.confirm({
      title: 'Delete profile',
      danger: true,
      message: `Delete the stored profile "${profile.name}"? This does not touch OpenCode configuration.`,
      confirmLabel: 'delete',
      onConfirm: async () => {
        await deleteProfile(services.paths.profiles, profile.id);
        setProfiles(await listProfiles(services.paths.profiles));
        ui.toast('Profile deleted', 'success');
      },
    });
  };

  const apply = (profile: Profile | undefined): void => {
    if (!profile) return;
    void (async () => {
      try {
        const previews = await previewProfile(services.engine, profile);
        ui.profileDiff({
          title: `Apply profile · ${profile.name}`,
          previews: previews.map((preview) => ({ file: preview.file, diff: preview.diff })),
          note: profile.redacted
            ? 'This profile was exported with secrets redacted; values must be re-entered. Every file is backed up and a failure rolls all files back.'
            : 'Every file is backed up and verified. A failure rolls back all files.',
          apply: async () => {
            const result = await applyProfile(services.engine, profile);
            if (!result.ok) throw new Error(result.error ?? 'Profile application failed');
            ui.toast(`Applied ${result.changed} file(s)`, 'success');
            await ui.refresh();
          },
        });
      } catch (error) {
        ui.toast(String(error), 'error');
      }
    })();
  };

  const compare = (profile: Profile | undefined): void => {
    if (!profile) return;
    const others = profiles.filter((entry) => entry.id !== profile.id);
    if (others.length === 0) {
      ui.toast('Create another profile to compare.', 'warning');
      return;
    }
    ui.form({
      title: `Compare ${profile.name} with`,
      fields: [
        {
          name: 'other',
          label: 'Other profile ID',
          kind: 'select',
          options: others.map((entry) => entry.id),
          required: true,
          help: 'Compares the selected profile (left) with this profile (right). Read-only.',
        },
      ],
      onSubmit: (values) => {
        const other = others.find((entry) => entry.id === values.other);
        if (!other) return 'Choose a profile.';
        const previews = diffFileSets(profile.files, other.files, `${profile.name} → ${other.name}`);
        if (previews.length === 0) {
          ui.message({ title: 'Compare profiles', lines: ['The profiles are identical.'] });
          return;
        }
        ui.profileDiff({
          title: `Compare · ${profile.name} → ${other.name}`,
          previews,
          readOnly: true,
        });
      },
    });
  };

  const exportOne = (profile: Profile | undefined): void => {
    if (!profile) return;
    void (async () => {
      try {
        const destination = await exportProfileFile(services, profile.id);
        ui.toast(`Exported to ${displayPath(destination)}`, 'success');
      } catch (error) {
        ui.toast(String(error), 'error');
      }
    })();
  };

  const importOne = (): void => {
    ui.form({
      title: 'Import profile',
      fields: [{ name: 'path', label: 'File path', required: true, placeholder: '~/profile.json' }],
      onSubmit: (values) => {
        void importProfile(services.paths.profiles, values.path ?? '')
          .then(() => listProfiles(services.paths.profiles))
          .then((next) => {
            setProfiles(next);
            ui.toast('Profile imported', 'success');
          })
          .catch((error: unknown) => ui.toast(String(error), 'error'));
      },
    });
  };

  useEffect(() => {
    if (intent?.action === 'create') {
      clearIntent();
      create();
    }
  }, [intent]);

  return (
    <Browser
      title="Profiles"
      items={profiles}
      itemId={(profile) => profile.id}
      itemLabel={(profile) => profile.name}
      itemRight={(profile) => (profile.redacted ? 'redacted' : `${profile.files.length} files`)}
      itemStatus={(profile) => (profile.redacted ? 'warn' : 'ok')}
      renderDetail={(profile) => (
        <Box flexDirection="column">
          <Field label="ID" value={profile.id} theme={theme} />
          <Field label="Created" value={profile.created.slice(0, 19).replace('T', ' ')} theme={theme} />
          <Field label="Files" value={String(profile.files.length)} theme={theme} />
          <Field label="Secrets" value={profile.redacted ? 'redacted on export' : 'stored locally'} theme={theme} />
          <Box marginTop={1} flexDirection="column">
            <Text color={theme.dim}>Description</Text>
            <Text wrap="wrap">{profile.description ?? '—'}</Text>
            <Box marginTop={1}><Text color={theme.dim}>Files</Text></Box>
            {profile.files.slice(0, Math.max(2, height - 16)).map((file) => (
              <Text key={file.path} color={theme.text} wrap="truncate">
                {displayPath(file.path)}
              </Text>
            ))}
          </Box>
          <Text color={theme.dim} wrap="wrap">
            Applying a profile previews a per-file summary, backs up every file, verifies the result, and rolls back on failure.
          </Text>
        </Box>
      )}
      actions={[
        { key: 'a', label: 'create', run: create },
        { key: 'v', label: 'apply', run: apply },
        { key: 'c', label: 'compare', run: compare },
        { key: 'd', label: 'delete', run: remove },
        { key: 'x', label: 'export', run: exportOne },
        { key: 'i', label: 'import', run: importOne },
      ]}
      emptyTitle="No profiles"
      emptyHint="Press a to snapshot the current configuration."
      active={active}
      theme={theme}
      width={width}
      height={height}
    />
  );
}

export function BackupsScreen(props: ScreenProps): React.ReactElement {
  const { env, services, ui, active, theme, width, height } = props;

  const create = (): void => {
    const files = [...env.documents.values()].filter((doc) => doc.file.exists).map((doc) => ({ path: doc.file.path, content: doc.raw }));
    if (files.length === 0) {
      ui.toast('No files to back up.', 'warning');
      return;
    }
    void services.backups
      .create(files, 'manual')
      .then(() => {
        ui.toast('Manual backup created', 'success');
        return ui.refresh();
      })
      .catch((error: unknown) => ui.toast(String(error), 'error'));
  };

  const restore = (entry: BackupEntry | undefined): void => {
    if (!entry) return;
    ui.confirm({
      title: 'Restore backup',
      danger: true,
      message: `Restore ${entry.files.length} file(s) from ${entry.ts.slice(0, 19).replace('T', ' ')}? The current state is backed up first.${entry.label?.includes('(redacted)') ? ' This archive was exported with secrets redacted; values must be re-entered.' : ''}`,
      confirmLabel: 'restore',
      onConfirm: async () => {
        const result = await services.engine.restoreBackup(entry.id);
        if (!result.ok) throw new Error(result.message);
        ui.toast('Backup restored', 'success');
        await ui.refresh();
      },
    });
  };

  const history = (): void => {
    ui.message({
      title: 'Configuration history',
      lines:
        env.history.length === 0
          ? ['No changes recorded yet.']
          : env.history.slice(0, 30).map(
              (entry) => `${entry.ts.slice(0, 19).replace('T', ' ')} · ${entry.result} · ${entry.path} · ${path.basename(entry.file)}`,
            ),
    });
  };

  const exportOne = (entry: BackupEntry | undefined): void => {
    if (!entry) return;
    void (async () => {
      try {
        const contents = (await services.backups.readContents(entry.id)).map((file) => ({
          path: file.path,
          content: redactConfigText(file.content),
        }));
        const target = await writeExport(
          services,
          `backup-${entry.id}.json`,
          JSON.stringify({ entry: { ...entry, redacted: true }, contents }, null, 2) + '\n',
        );
        ui.toast(`Exported (secrets redacted) to ${displayPath(target)}`, 'success');
      } catch (error) {
        ui.toast(String(error), 'error');
      }
    })();
  };

  const compare = (entry: BackupEntry | undefined): void => {
    if (!entry) return;
    const options = ['Current configuration', ...env.backups.filter((other) => other.id !== entry.id).map((other) => other.id)];
    ui.form({
      title: 'Compare backup',
      fields: [{ name: 'against', label: 'Against', kind: 'select', options, required: true }],
      onSubmit: (values) => {
        void (async () => {
          try {
            const left = await services.backups.readContents(entry.id);
            let right: Array<{ path: string; content: string }>;
            let summary: string;
            if (values.against === 'Current configuration') {
              right = [...env.documents.values()].filter((doc) => doc.file.exists).map((doc) => ({ path: doc.file.path, content: doc.raw }));
              summary = 'backup → current';
            } else {
              right = await services.backups.readContents(values.against ?? '');
              summary = 'backup → backup';
            }
            const previews = diffFileSets(left, right, summary);
            if (previews.length === 0) {
              ui.message({ title: 'Backup comparison', lines: ['No differences.'] });
              return;
            }
            ui.profileDiff({ title: `Compare · ${entry.ts.slice(0, 16).replace('T', ' ')}`, previews, readOnly: true });
          } catch (error) {
            ui.toast(String(error), 'error');
          }
        })();
      },
    });
  };

  const importArchive = (): void => {
    ui.form({
      title: 'Import backup archive',
      note: 'Paths must be config files under the OpenCode config or project directory. Nothing is applied until you restore it.',
      fields: [{ name: 'path', label: 'Archive file', required: true, placeholder: '~/backup.json' }],
      onSubmit: (values) => {
        void (async () => {
          try {
            const archive = await readBackupArchive(values.path ?? '', {
              allowedRoots: [env.discovery.configDir, env.cwd],
              allowedNames: ['opencode.json', 'opencode.jsonc', 'cli.json', 'tui.json'],
            });
            const label = `imported${archive.label ? `: ${archive.label}` : ''}${archive.redacted ? ' (redacted)' : ''}`;
            const entry = await services.backups.create(archive.contents, 'manual', label);
            await services.backups.prune(services.settings.maxBackups, services.settings.backupRetentionDays);
            ui.toast(`Imported backup ${entry.id.slice(0, 20)}`, 'success');
            await ui.refresh();
          } catch (error) {
            ui.toast(String(error), 'error');
          }
        })();
      },
    });
  };

  return (
    <Browser
      title="Backups"
      items={env.backups}
      itemId={(entry) => entry.id}
      itemLabel={(entry) => `${entry.reason}${entry.label ? ` · ${entry.label}` : ''}`}
      itemRight={(entry) => entry.ts.slice(0, 16).replace('T', ' ')}
      itemStatus={(entry) => 'ok'}
      renderDetail={(entry) => (
        <Box flexDirection="column">
          <Field label="ID" value={entry.id} theme={theme} />
          <Field label="Reason" value={entry.reason} theme={theme} />
          <Field label="Label" value={entry.label} theme={theme} />
          <Field label="Created" value={entry.ts.slice(0, 19).replace('T', ' ')} theme={theme} />
          <Field label="Files" value={String(entry.files.length)} theme={theme} />
          {entry.files.slice(0, Math.max(2, height - 14)).map((file) => (
            <Text key={file.originalPath} color={theme.text} wrap="truncate">
              • {displayPath(file.originalPath)}
            </Text>
          ))}
          <Box marginTop={1}>
            <Text color={theme.dim} wrap="wrap">
              Restoring writes the exact stored bytes and creates a safety backup of the current state first.
            </Text>
          </Box>
        </Box>
      )}
      actions={[
        { key: 'n', label: 'new backup', run: create },
        { key: 'v', label: 'restore', run: restore },
        { key: 'c', label: 'compare', run: compare },
        { key: 'h', label: 'history', run: history },
        { key: 'x', label: 'export', run: exportOne },
        { key: 'i', label: 'import archive', run: importArchive },
      ]}
      emptyTitle="No backups yet"
      emptyHint="A backup is created automatically before every change. Press n for a manual one."
      active={active}
      theme={theme}
      width={width}
      height={height}
    />
  );
}

export function DiagnosticsScreen(props: ScreenProps): React.ReactElement {
  const { env, services, ui, active, theme, width, height } = props;
  const [report, setReport] = useState<DiagnosticReport>(() => runDiagnostics(env));

  useEffect(() => {
    setReport(runDiagnostics(env));
  }, [env.loadedAt]);

  const rerun = (): void => {
    const next = runDiagnostics(env);
    setReport(next);
    ui.toast(`Diagnostics: ${next.health} (${next.issues.length} issues)`, next.health === 'error' ? 'error' : 'info');
  };

  const exportReport = (): void => {
    void (async () => {
      try {
        const target = await writeExport(services, 'diagnostics.json', JSON.stringify(report, null, 2) + '\n');
        ui.toast(`Exported to ${displayPath(target)}`, 'success');
      } catch (error) {
        ui.toast(String(error), 'error');
      }
    })();
  };

  return (
    <Browser
      title={`Diagnostics · ${report.health}`}
      items={report.issues}
      itemId={(issue) => issue.id}
      itemLabel={(issue) => issue.title}
      itemRight={(issue) => issue.severity}
      itemStatus={(issue) => (issue.severity === 'error' ? 'err' : issue.severity === 'warning' ? 'warn' : 'unknown')}
      renderDetail={(issue) => (
        <Box flexDirection="column">
          <Field label="Severity" value={issue.severity} theme={theme} />
          <Field label="Component" value={issue.component} theme={theme} />
          <Field label="File" value={issue.file ? displayPath(issue.file) : '—'} theme={theme} />
          <Field label="Auto-fix" value={issue.autoApplicable ? 'available' : 'not automatic'} theme={theme} />
          <Box marginTop={1} flexDirection="column">
            <Text color={theme.dim}>Detail</Text>
            <Text wrap="wrap">{issue.detail}</Text>
            <Box marginTop={1}><Text color={theme.dim}>Why it matters</Text></Box>
            <Text wrap="wrap">{issue.why}</Text>
            <Box marginTop={1}><Text color={theme.dim}>Suggestion</Text></Box>
            <Text wrap="wrap">{issue.suggestion ?? 'Inspect the configuration and runtime state.'}</Text>
          </Box>
        </Box>
      )}
      actions={[
        { key: 'f', label: 're-run', run: rerun },
        { key: 'x', label: 'export', run: exportReport },
        {
          key: 'r',
          label: 'repair',
          run: (issue) => {
            if (!issue) return;
            if (!issue.repair) {
              ui.toast('No automatic repair is available for this issue.', 'warning');
              return;
            }
            if (issue.repair.kind === 'raw') {
              ui.rawEditor(issue.repair.file);
              return;
            }
            void previewChange(services, ui, issue.repair.change, issue.repair.label);
          },
        },
        {
          key: 's',
          label: 'summary',
          run: () =>
            ui.message({
              title: 'Diagnostics summary',
              lines: [
                `Health: ${report.health}`,
                `Files: ${report.stats.files} (${report.stats.malformed} malformed)`,
                `Providers: ${report.stats.providers} · Agents: ${report.stats.agents} · MCP: ${report.stats.mcp}`,
                `Plugins: ${report.stats.plugins} · Skills: ${report.stats.skills}`,
                `Issues: ${report.issues.filter((issue) => issue.severity === 'error').length} error, ${report.issues.filter((issue) => issue.severity === 'warning').length} warning`,
              ],
            }),
        },
      ]}
      emptyTitle="No issues found"
      emptyHint="The discovered configuration parses and no problems were detected."
      active={active}
      theme={theme}
      width={width}
      height={height}
    />
  );
}

interface SettingRow {
  key: keyof AppSettings;
  label: string;
  value: string;
  description: string;
  kind: 'text' | 'number' | 'boolean' | 'select';
  options?: string[];
}

export function SettingsScreen(props: ScreenProps): React.ReactElement {
  const { env, services, ui, active, theme, width, height } = props;
  const [index, setIndex] = useState(0);
  const [version, setVersion] = useState(0);

  const rows: SettingRow[] = [
    {
      key: 'opencodePath',
      label: 'OpenCode path',
      value: services.settings.opencodePath ?? '',
      description: 'Override the executable used for detection.',
      kind: 'text',
    },
    {
      key: 'theme',
      label: 'UI theme',
      value: services.settings.theme,
      description: 'Colors for the Configurator (respects NO_COLOR).',
      kind: 'select',
      options: ['dark', 'light', 'plain'],
    },
    {
      key: 'defaultSection',
      label: 'Start section',
      value: services.settings.defaultSection,
      description: 'Section shown on launch.',
      kind: 'select',
      options: SECTIONS.map((section) => section.id),
    },
    {
      key: 'usageProjectOnly',
      label: 'Usage current project only',
      value: String(services.settings.usageProjectOnly),
      description: 'Filter OpenCode usage statistics to the current project.',
      kind: 'boolean',
    },
    {
      key: 'usageDays',
      label: 'Usage range',
      value: String(services.settings.usageDays),
      description: '0 = all time; otherwise days shown in Usage.',
      kind: 'number',
    },
    {
      key: 'usageCollection',
      label: 'Usage collection',
      value: String(services.settings.usageCollection),
      description: 'Read local usage statistics from OpenCode. Never uploaded.',
      kind: 'boolean',
    },
    {
      key: 'confirmDestructive',
      label: 'Confirm destructive',
      value: String(services.settings.confirmDestructive),
      description: 'Ask before deletes and profile restores.',
      kind: 'boolean',
    },
    {
      key: 'backupRetentionDays',
      label: 'Backup retention',
      value: String(services.settings.backupRetentionDays),
      description: 'Days to keep unnamed backups.',
      kind: 'number',
    },
    {
      key: 'maxBackups',
      label: 'Max backups',
      value: String(services.settings.maxBackups),
      description: 'Maximum unnamed backups to keep.',
      kind: 'number',
    },
    {
      key: 'refreshSeconds',
      label: 'Auto refresh',
      value: String(services.settings.refreshSeconds),
      description: '0 disables automatic refresh.',
      kind: 'number',
    },
    {
      key: 'advanced',
      label: 'Advanced mode',
      value: String(services.settings.advanced),
      description: 'Reveals additional diagnostics. Never bypasses safety.',
      kind: 'boolean',
    },
  ];

  const items: ListItem[] = rows.map((row) => ({
    id: row.key,
    label: row.label,
    right: row.kind === 'boolean' ? (row.value === 'true' ? 'yes' : 'no') : row.value || '—',
  }));

  const save = (row: SettingRow, raw: string): string | void => {
    let parsed: string | number | boolean = raw;
    if (row.kind === 'number') {
      const number = Number(raw);
      if (!Number.isFinite(number) || number < 0) return 'Enter a non-negative number.';
      parsed = number;
    }
    if (row.kind === 'boolean') parsed = raw === 'true';
    if (row.key === 'opencodePath' && raw.trim() === '') parsed = '';
    const next = { ...services.settings, [row.key]: parsed } as AppSettings;
    if (row.key === 'opencodePath' && parsed === '') delete (next as { opencodePath?: string }).opencodePath;
    Object.assign(services.settings, next);
    void services
      .saveSettings(next)
      .then(() => {
        setVersion((current) => current + 1);
        void services.backups.prune(next.maxBackups, next.backupRetentionDays);
        ui.toast('Setting saved', 'success');
        return ui.refresh();
      })
      .catch((error: unknown) => ui.toast(String(error), 'error'));
  };

  const edit = (): void => {
    const row = rows[index];
    if (!row) return;
    ui.form({
      title: `Edit · ${row.label}`,
      fields: [
        {
          name: 'value',
          label: row.label,
          value: row.value,
          kind: row.kind === 'boolean' ? 'boolean' : row.kind === 'select' ? 'select' : 'text',
          ...(row.options ? { options: row.options } : {}),
          required: row.kind !== 'text',
          help: row.description,
        },
      ],
      onSubmit: (values) => {
        const result = save(row, values.value ?? '');
        return result;
      },
    });
  };

  useInput(
    (input, key) => {
      if (key.upArrow) setIndex((current) => Math.max(0, current - 1));
      if (key.downArrow) setIndex((current) => Math.min(rows.length - 1, current + 1));
      if (input === 'e' || key.return) edit();
    },
    { isActive: active },
  );

  return (
    <Box flexDirection="row" height={height} key={version}>
      <Box flexGrow={1} marginRight={1}>
        <Panel title="Settings" theme={theme} focused={active} height={height}>
          <Box flexDirection="column">
            <List items={items} index={index} height={Math.max(4, height - 9)} theme={theme} />
            <KeyHints theme={theme} hints={[['↑/↓', 'move'], ['e', 'edit'], ['r', 'refresh']]} />
          </Box>
        </Panel>
      </Box>
      <Box width={Math.max(34, Math.floor(width * 0.38))}>
        <Panel title="Details" theme={theme} height={height}>
          <Box flexDirection="column">
            <Field label="Key" value={rows[index]?.key} theme={theme} />
            <Field label="Value" value={rows[index]?.value || '—'} theme={theme} />
            <Box marginTop={1} flexDirection="column">
              <Text color={theme.dim} wrap="wrap">
                {rows[index]?.description}
              </Text>
            </Box>
            <Box marginTop={1} flexDirection="column">
              <SectionTitle theme={theme}>Paths</SectionTitle>
              <Text color={theme.dim} wrap="truncate">Data: {displayPath(services.paths.home)}</Text>
              <Text color={theme.dim} wrap="truncate">Backups: {displayPath(services.paths.backups)}</Text>
              <Text color={theme.dim} wrap="truncate">History: {displayPath(services.paths.history)}</Text>
              <Text color={theme.dim} wrap="truncate">Config: {displayPath(env.discovery.configDir)}</Text>
            </Box>
            <Box marginTop={1} flexDirection="column">
              <SectionTitle theme={theme}>Safety</SectionTitle>
              <Text color={theme.dim} wrap="wrap">
                Settings here only affect the Configurator. OpenCode configuration is edited through the normal preview and backup flow.
              </Text>
            </Box>
          </Box>
        </Panel>
      </Box>
    </Box>
  );
}
