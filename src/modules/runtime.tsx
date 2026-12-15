import { Box, Text, useInput } from 'ink';
import React, { useState } from 'react';
import { displayPath } from '../app/edits';
import type { SessionView } from '../app/environment';
import { assistantText } from '../core/opencode/api';
import { buildSessionTree, type TreeRow } from '../core/opencode/session-tree';
import { Browser } from '../ui/browser';
import { EmptyState, Field, KeyHints, Panel, SectionTitle } from '../ui/components';
import type { ScreenProps } from '../ui/types';

function statusWord(support: 'supported' | 'unsupported' | 'unknown'): string {
  return support === 'supported' ? 'supported' : support === 'unsupported' ? 'unsupported' : 'unverified';
}

function formatDuration(ms: number | undefined): string {
  if (!ms || ms < 0) return '—';
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${seconds % 60}s`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${minutes % 60}m`;
}

function formatTime(ms: number | undefined): string {
  if (!ms) return '—';
  return new Date(ms).toLocaleString();
}

function formatCost(value: number | undefined): string {
  if (value === undefined) return 'unknown';
  return `$${value.toFixed(6)}`;
}

function statusColorKey(status: SessionView['status']): 'ok' | 'warn' | 'err' | 'unknown' {
  if (status === 'running' || status === 'completed') return 'ok';
  if (status === 'retry') return 'warn';
  if (status === 'failed' || status === 'interrupted') return 'err';
  return 'unknown';
}

export function SubagentsScreen(props: ScreenProps): React.ReactElement {
  const { env, ui, active, theme, width, height, live } = props;
  const rows = buildSessionTree(env.sessions);
  const running = env.sessions.filter(
    (session) =>
      (session.status === 'running' || session.status === 'retry') &&
      (!session.directory || session.directory === env.cwd),
  );
  const api = env.api;

  const requireApi = (): typeof api => {
    if (!api) ui.toast('The OpenCode runtime API is unavailable.', 'warning');
    return api;
  };

  const interrupt = (row: TreeRow<SessionView> | undefined): void => {
    if (!row) return;
    if (!requireApi()) return;
    if (row.session.status !== 'running' && row.session.status !== 'retry') {
      ui.toast('OpenCode reports no active execution for this session.', 'warning');
      return;
    }
    ui.confirm({
      title: 'Interrupt session',
      danger: true,
      message: `Interrupt "${row.session.title}"? The active task stops; the session stays open.`,
      confirmLabel: 'interrupt',
      onConfirm: async () => {
        const interrupted = await api!.interrupt(row.session.id);
        ui.toast(interrupted ? 'Interrupt acknowledged by OpenCode.' : 'Nothing was interrupted.', interrupted ? 'success' : 'warning');
        await ui.refresh();
      },
    });
  };

  const interruptAll = (): void => {
    if (!requireApi()) return;
    if (running.length === 0) {
      ui.toast('No running sessions.', 'warning');
      return;
    }
    ui.confirm({
      title: 'Interrupt all running sessions',
      danger: true,
      message: `Interrupt ${running.length} running session(s) in this project? Each interrupt is sent separately.`,
      confirmLabel: 'interrupt all',
      onConfirm: async () => {
        let count = 0;
        for (const session of running) {
          try {
            if (await api!.interrupt(session.id)) count += 1;
          } catch {
            // Keep going; the summary reports what succeeded.
          }
        }
        ui.toast(`Interrupted ${count} of ${running.length} session(s).`, count > 0 ? 'success' : 'warning');
        await ui.refresh();
      },
    });
  };

  const switchModel = (row: TreeRow<SessionView> | undefined): void => {
    if (!row || !requireApi()) return;
    if (env.models.length === 0) {
      ui.toast('No models reported by OpenCode.', 'warning');
      return;
    }
    ui.form({
      title: `Switch model · ${row.session.title}`,
      note: 'Applies from the next model call. The session stays open.',
      fields: [{ name: 'model', label: 'Model', kind: 'select', options: env.models, value: row.session.model ?? env.models[0], required: true }],
      onSubmit: (values) => {
        const [providerID, ...rest] = (values.model ?? '').split('/');
        const id = rest.join('/');
        if (!providerID || !id) return 'Choose a provider/model id.';
        void (async () => {
          try {
            await api!.switchModel(row.session.id, { providerID, id, variant: 'default' });
            ui.toast(`Model switched to ${values.model}`, 'success');
            await ui.refresh();
          } catch (error) {
            ui.toast(String(error), 'error');
          }
        })();
      },
    });
  };

  const switchAgent = (row: TreeRow<SessionView> | undefined): void => {
    if (!row || !requireApi()) return;
    ui.form({
      title: `Switch agent · ${row.session.title}`,
      fields: [
        {
          name: 'agent',
          label: 'Agent',
          kind: 'select',
          options: env.agents.map((agent) => agent.id),
          value: row.session.agent,
          required: true,
        },
      ],
      onSubmit: (values) => {
        if (!values.agent) return 'Choose an agent.';
        void (async () => {
          try {
            await api!.switchAgent(row.session.id, values.agent);
            ui.toast(`Agent switched to ${values.agent}`, 'success');
            await ui.refresh();
          } catch (error) {
            ui.toast(String(error), 'error');
          }
        })();
      },
    });
  };

  const output = (row: TreeRow<SessionView> | undefined): void => {
    if (!row || !requireApi()) return;
    void (async () => {
      try {
        const messages = await api!.listMessages(row.session.id, 20);
        const text = assistantText(messages);
        ui.message({
          title: `Latest output · ${row.session.title}`,
          lines: text
            ? [...text.split('\n').slice(-(Math.max(8, height - 8))), '', '(last 20 messages)']
            : ['No assistant text in the last 20 messages.'],
        });
      } catch (error) {
        ui.toast(String(error), 'error');
      }
    })();
  };

  const toolLog = (row: TreeRow<SessionView> | undefined): void => {
    if (!row) return;
    const entries = live.activities.filter((entry) => entry.sessionID === row.session.id);
    ui.message({
      title: `Tool activity · ${row.session.title}`,
      lines:
        entries.length === 0
          ? ['No tool events received while this view was open.', 'Events are live-only; refresh does not reconstruct history.']
          : entries.slice(-(Math.max(8, height - 8))).map((entry) => {
              const phase = entry.type.replace('session.tool.', '');
              return `${entry.ts.slice(11, 19)} · ${phase} · ${entry.label}${entry.detail ? ` · ${entry.detail}` : ''}`;
            }),
    });
  };

  const capabilities = (): void => {
    ui.message({
      title: 'Runtime capabilities',
      lines: [
        `Sessions: ${statusWord(env.capabilities.capabilities['runtime.sessions'])}`,
        `Live events: ${statusWord(env.capabilities.capabilities['runtime.events'])} (${live.status})`,
        `Hierarchy: ${statusWord(env.capabilities.capabilities['runtime.agent.hierarchy'])}`,
        `Interrupt: ${statusWord(env.capabilities.capabilities['runtime.agent.interrupt'])}`,
        `Retry: ${statusWord(env.capabilities.capabilities['runtime.agent.retry'])}`,
        `Tool activity: ${statusWord(env.capabilities.capabilities['runtime.tool.activity'])}`,
        '',
        ...env.capabilities.notes,
      ],
    });
  };

  return (
    <Browser
      title={`Sessions & subagents (${rows.length})${live.status === 'connected' ? ' · live' : live.status === 'reconnecting' ? ' · reconnecting' : ''}`}
      items={rows}
      itemId={(row) => row.session.id}
      itemLabel={(row) => `${row.depth > 0 ? `${'  '.repeat(row.depth - 1)}└─ ` : '● '}${row.session.title}`}
      itemRight={(row) => `${row.session.status}${row.session.agent ? ` · ${row.session.agent}` : ''}`}
      itemStatus={(row) => statusColorKey(row.session.status)}
      renderDetail={(row) => (
        <Box flexDirection="column">
          <Field label="Session" value={row.session.id} theme={theme} />
          <Field label="Title" value={row.session.title} theme={theme} />
          <Field label="Agent" value={row.session.agent ?? 'unknown'} theme={theme} />
          <Field label="Model" value={row.session.model ?? 'unknown'} theme={theme} />
          <Field label="Status" value={row.session.status} theme={theme} />
          <Field label="Outcome" value={row.session.outcome ?? '—'} theme={theme} />
          <Field label="Parent" value={row.session.parentID ?? 'none'} theme={theme} />
          <Field label="Children" value={String(env.sessions.filter((session) => session.parentID === row.session.id).length)} theme={theme} />
          <Field label="Duration" value={formatDuration(row.session.durationMs)} theme={theme} />
          <Field label="Tokens" value={row.session.tokens ? `${row.session.tokens.input} in / ${row.session.tokens.output} out` : '—'} theme={theme} />
          <Field label="Cost" value={formatCost(row.session.cost)} theme={theme} />
          <Field label="Started" value={formatTime(row.session.created)} theme={theme} />
          <Field label="Updated" value={formatTime(row.session.updated)} theme={theme} />
          <Field label="Directory" value={row.session.directory ? displayPath(row.session.directory) : '—'} theme={theme} />
          <Box marginTop={1} flexDirection="column">
            <SectionTitle theme={theme}>Live</SectionTitle>
            <Text color={live.status === 'connected' ? theme.success : live.status === 'reconnecting' ? theme.warning : theme.dim}>
              {live.status}
              {live.lastType ? ` · last: ${live.lastType}` : ''}
              {live.lastEventAt ? ` · ${live.lastEventAt.slice(11, 19)}` : ''}
            </Text>
            <Text color={theme.dim} wrap="wrap">
              Status comes from OpenCode's active-session map and outcome. Silence is never treated as completion.
            </Text>
          </Box>
          <Box marginTop={1} flexDirection="column">
            <SectionTitle theme={theme}>Recent tool activity</SectionTitle>
            {live.activities.filter((entry) => entry.sessionID === row.session.id).length === 0 ? (
              <Text color={theme.dim}>No tool events received yet.</Text>
            ) : (
              live.activities
                .filter((entry) => entry.sessionID === row.session.id)
                .slice(-5)
                .map((entry) => (
                  <Text key={entry.id} color={theme.text} wrap="truncate">
                    {entry.ts.slice(11, 19)} · {entry.type.replace('session.tool.', '')} · {entry.label}
                    {entry.detail ? ` · ${entry.detail}` : ''}
                  </Text>
                ))
            )}
          </Box>
        </Box>
      )}
      actions={[
        { key: 'i', label: 'interrupt', run: interrupt },
        { key: 'x', label: 'interrupt all', run: interruptAll },
        { key: 'm', label: 'model', run: switchModel },
        { key: 'g', label: 'agent', run: switchAgent },
        { key: 'o', label: 'output', run: output },
        { key: 'l', label: 'tool log', run: toolLog },
        { key: 't', label: 'capabilities', run: capabilities },
      ]}
      emptyTitle="No sessions reported"
      emptyHint={env.installation.available ? 'Start an OpenCode session, then refresh.' : 'OpenCode is unavailable.'}
      active={active}
      theme={theme}
      width={width}
      height={height}
    />
  );
}

interface UsageFilters {
  provider: string;
  model: string;
  agent: string;
  session: string;
}

export function UsageScreen(props: ScreenProps): React.ReactElement {
  const { env, services, ui, active, theme, width, height } = props;
  const usage = env.usage;
  const [filters, setFilters] = useState<UsageFilters>({ provider: 'all', model: 'all', agent: 'all', session: 'all' });

  const applyDays = (days: number): void => {
    services.settings.usageDays = days;
    void services
      .saveSettings(services.settings)
      .then(() => ui.refresh())
      .catch((error: unknown) => ui.toast(String(error), 'error'));
  };

  const pick = (key: keyof UsageFilters, title: string, options: string[]): void => {
    const unique = ['all', ...Array.from(new Set(options.filter(Boolean))).sort()];
    ui.form({
      title,
      fields: [
        {
          name: 'value',
          label: 'Filter',
          kind: 'select',
          options: unique,
          value: filters[key],
          help: key === 'session' ? 'Session IDs are listed; "all" clears this filter.' : 'Choose "all" to clear.',
        },
      ],
      onSubmit: (values) => {
        setFilters((previous) => ({ ...previous, [key]: values.value || 'all' }));
      },
    });
  };

  useInput(
    (input) => {
      if (input === 't') {
        ui.navigate('settings');
        return;
      }
      if (input === 'p') {
        services.settings.usageProjectOnly = !services.settings.usageProjectOnly;
        void services
          .saveSettings(services.settings)
          .then(() => ui.refresh())
          .catch((error: unknown) => ui.toast(String(error), 'error'));
        return;
      }
      if (input === 'c') {
        setFilters({ provider: 'all', model: 'all', agent: 'all', session: 'all' });
        return;
      }
      if (input === 'f') {
        ui.form({
          title: 'Usage range',
          fields: [
            {
              name: 'days',
              label: 'Range',
              kind: 'select',
              options: ['All time', 'Today', '7 days', '30 days', '365 days'],
              value:
                services.settings.usageDays === 0
                  ? 'All time'
                  : services.settings.usageDays === 1
                    ? 'Today'
                    : `${services.settings.usageDays} days`,
            },
          ],
          onSubmit: (values) => {
            const map: Record<string, number> = { 'All time': 0, Today: 1, '7 days': 7, '30 days': 30, '365 days': 365 };
            applyDays(map[values.days ?? 'All time'] ?? 0);
          },
        });
        return;
      }
      if (input === 'm') {
        pick('model', 'Filter by model', [...env.sessions.map((session) => session.model ?? ''), ...env.models]);
        return;
      }
      if (input === 'g') {
        pick('provider', 'Filter by provider', [
          ...env.providers.map((provider) => provider.id),
          ...env.sessions.map((session) => session.model?.split('/')[0] ?? ''),
        ]);
        return;
      }
      if (input === 'a') {
        pick('agent', 'Filter by agent', [...env.agents.map((agent) => agent.id), ...env.sessions.map((session) => session.agent ?? '')]);
        return;
      }
      if (input === 's') {
        pick('session', 'Filter by session', env.sessions.map((session) => session.id));
      }
    },
    { isActive: active },
  );

  const format = (value: number | undefined): string => (value === undefined ? 'unknown' : value.toLocaleString());
  const cutoff = services.settings.usageDays > 0 ? Date.now() - services.settings.usageDays * 86400000 : 0;
  const filtered = env.sessions.filter((session) => {
    if (services.settings.usageProjectOnly && session.directory !== env.cwd) return false;
    if (filters.provider !== 'all' && !(session.model ?? '').startsWith(`${filters.provider}/`)) return false;
    if (filters.model !== 'all' && session.model !== filters.model) return false;
    if (filters.agent !== 'all' && session.agent !== filters.agent) return false;
    if (filters.session !== 'all' && session.id !== filters.session) return false;
    if (cutoff && session.created < cutoff) return false;
    return true;
  });
  const sums = { input: 0, output: 0, reasoning: 0, cacheRead: 0, cacheWrite: 0 };
  let costSum = 0;
  let costKnown = false;
  for (const session of filtered) {
    if (session.tokens) {
      sums.input += session.tokens.input;
      sums.output += session.tokens.output;
      sums.reasoning += session.tokens.reasoning;
      sums.cacheRead += session.tokens.cache.read;
      sums.cacheWrite += session.tokens.cache.write;
    }
    if (typeof session.cost === 'number') {
      costSum += session.cost;
      costKnown = true;
    }
  }
  const activeFilters = [
    filters.provider !== 'all' ? `provider=${filters.provider}` : '',
    filters.model !== 'all' ? `model=${filters.model}` : '',
    filters.agent !== 'all' ? `agent=${filters.agent}` : '',
    filters.session !== 'all' ? `session=${filters.session}` : '',
    services.settings.usageProjectOnly ? 'project=current' : '',
    services.settings.usageDays > 0 ? `range=${services.settings.usageDays}d` : '',
  ].filter(Boolean);

  if (!usage) {
    return (
      <Panel title="Usage" theme={theme} width={Math.min(width, 90)} height={height} focused={active}>
        <EmptyState
          title="No usage data available"
          hint={
            env.capabilities.capabilities['runtime.usage'] === 'supported'
              ? 'Usage collection may be disabled in Settings, or OpenCode has no recorded usage yet.'
              : 'Usage reporting is not verified for this OpenCode version.'
          }
          theme={theme}
        />
      </Panel>
    );
  }

  const from = usage.range ? new Date(usage.range.from).toLocaleDateString() : 'unknown';
  const to = usage.range ? new Date(usage.range.to).toLocaleDateString() : 'unknown';
  const models = usage.models ?? [];

  return (
    <Panel title="Usage" theme={theme} width={Math.min(width, 120)} height={height} focused={active}>
      <Box flexDirection="column">
        <Field label="Window" value={`${from} → ${to}`} theme={theme} />
        <Field label="Sessions" value={format(usage.sessions)} theme={theme} />
        <Field label="Subagents" value={format(usage.subagents)} theme={theme} />
        <Field label="Prompts / steps" value={`${format(usage.prompts)} / ${format(usage.steps)}`} theme={theme} />
        <Field label="Active days" value={`${format(usage.activeDays)} · streak ${format(usage.streak)}`} theme={theme} />
        <Field label="Input tokens" value={format(usage.tokens.input)} theme={theme} />
        <Field label="Output tokens" value={format(usage.tokens.output)} theme={theme} />
        <Field label="Reasoning" value={format(usage.tokens.reasoning)} theme={theme} />
        <Field label="Cache read/write" value={`${format(usage.tokens.cacheRead)} / ${format(usage.tokens.cacheWrite)}`} theme={theme} />
        <Field
          label="Cost"
          value={usage.cost === undefined ? 'unknown' : `${usage.cost} · ${usage.costSource} (not a bill)`}
          theme={theme}
        />
        {usage.tools ? (
          <Field
            label="Tool calls"
            value={`${format(usage.tools.calls)} total · ${format(usage.tools.succeeded)} ok · ${format(usage.tools.failed)} failed · ${format(usage.tools.unfinished)} unfinished`}
            theme={theme}
          />
        ) : null}

        <Box marginTop={1} flexDirection="column">
          <SectionTitle theme={theme}>Filtered sessions</SectionTitle>
          <Text color={theme.dim} wrap="truncate">
            {activeFilters.length > 0 ? activeFilters.join(' · ') : 'no filters (all reported sessions)'}
          </Text>
          <Text wrap="truncate">
            {filtered.length} session(s) · {format(sums.input)} in / {format(sums.output)} out · reasoning {format(sums.reasoning)} · cache{' '}
            {format(sums.cacheRead)}/{format(sums.cacheWrite)}
          </Text>
          <Text wrap="truncate">
            Session-derived cost: {costKnown ? `$${costSum.toFixed(6)} (reported sum)` : 'unknown'} · figures come from session metadata
          </Text>
        </Box>

        <Box marginTop={1} flexDirection="column">
          <SectionTitle theme={theme}>Models (OpenCode stats)</SectionTitle>
          {models.length === 0 ? <Text color={theme.dim}>No per-model usage reported.</Text> : null}
          {models.slice(0, Math.max(1, height - 24)).map((entry) => (
            <Text key={entry.model} wrap="truncate">
              {entry.model} · {entry.steps} steps · {format(entry.tokens.input)} in / {format(entry.tokens.output)} out ·{' '}
              {entry.cost === undefined ? 'cost unknown' : `$${entry.cost.toFixed(6)}`}
            </Text>
          ))}
        </Box>

        <Box marginTop={1} flexDirection="column">
          <Text color={theme.dim} wrap="wrap">
            OpenCode aggregates the upper stats. Session-derived figures use session metadata and are labelled separately; cost is never a
            bill. No usage data leaves this machine.
          </Text>
        </Box>
        <KeyHints
          theme={theme}
          hints={[
            ['f', 'range'],
            ['p', 'project'],
            ['m', 'model'],
            ['g', 'provider'],
            ['a', 'agent'],
            ['s', 'session'],
            ['c', 'clear'],
            ['t', 'settings'],
            ['r', 'refresh'],
          ]}
        />
      </Box>
    </Panel>
  );
}

export function SmartInterruptScreen(props: ScreenProps): React.ReactElement {
  const { env, ui, active, theme, width, height } = props;
  const intercept = env.capabilities.capabilities['input.intercept'];
  const plugin = env.plugins.find((entry) => /double-ctrl-c|smart-interrupt/i.test(entry.source));
  const cliPlugins = Array.isArray(env.cli.plugins) ? env.cli.plugins.filter((entry): entry is string => typeof entry === 'string') : [];
  const exitBinding = env.cli.keybinds && typeof env.cli.keybinds === 'object'
    ? (env.cli.keybinds as Record<string, unknown>)['app.exit']
    : undefined;

  useInput(
    (input) => {
      if (input === 'k') ui.navigate('keybindings');
      if (input === 'p') ui.navigate('plugins');
    },
    { isActive: active },
  );

  return (
    <Panel title="Smart Interrupt" theme={theme} width={Math.min(width, 100)} height={height} focused={active}>
      <Box flexDirection="column">
        <Field label="Input interception" value={statusWord(intercept)} theme={theme} />
        <Field label="Detected plugin" value={plugin ? plugin.source : 'none'} theme={theme} />
        <Field label="CLI plugin entries" value={cliPlugins.length > 0 ? cliPlugins.join(', ') : 'none'} theme={theme} />
        <Field label="app.exit binding" value={typeof exitBinding === 'string' ? exitBinding : 'default'} theme={theme} />

        <Box marginTop={1} flexDirection="column">
          <SectionTitle theme={theme}>What is real</SectionTitle>
          <Text wrap="wrap">
            The Configurator implements a double Ctrl+C exit: the first press arms a two-second window, the second exits. A single press
            never discards work.
          </Text>
          <Text wrap="wrap" color={theme.warning}>
            OpenCode input interception is {statusWord(intercept)}. The Configurator does not claim it can intercept Ctrl+C inside
            OpenCode's own TUI.
          </Text>
        </Box>

        <Box marginTop={1} flexDirection="column">
          <SectionTitle theme={theme}>Session interrupts</SectionTitle>
          <Text wrap="wrap">
            Per-session interruption is verified and available in the Sessions screen. That is different from intercepting the TUI's
            keyboard input.
          </Text>
        </Box>

        <Box marginTop={1} flexDirection="column">
          <SectionTitle theme={theme}>How to configure it</SectionTitle>
          <Text wrap="wrap">
            {cliPlugins.some((entry) => /double-ctrl-c/i.test(entry))
              ? 'The double-ctrl-c TUI plugin is configured in cli.json.'
              : 'Add the plugin to cli.json plugins to enable the behavior in OpenCode, or configure app.exit below.'}
          </Text>
        </Box>

        <Box marginTop={1}>
          <KeyHints theme={theme} hints={[['k', 'keybindings'], ['p', 'plugins']]} />
        </Box>
      </Box>
    </Panel>
  );
}
