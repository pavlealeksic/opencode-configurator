import { Box, Text, useInput } from 'ink';
import React from 'react';
import { displayPath } from '../app/edits';
import type { ScreenProps } from '../ui/types';
import { Browser } from '../ui/browser';
import { EmptyState, Field, KeyHints, Panel, SectionTitle } from '../ui/components';

function statusWord(support: 'supported' | 'unsupported' | 'unknown'): string {
  return support === 'supported' ? 'supported' : support === 'unsupported' ? 'unsupported' : 'unverified';
}

export function SubagentsScreen(props: ScreenProps): React.ReactElement {
  const { env, ui, active, theme, width, height } = props;
  const sessionsSupported = env.capabilities.capabilities['runtime.sessions'] === 'supported';
  const hierarchy = env.capabilities.capabilities['runtime.agent.hierarchy'];

  return (
    <Browser
      title="Sessions"
      items={env.sessions}
      itemId={(session) => session.id}
      itemLabel={(session) => session.title}
      itemRight={(session) => session.updated ?? ''}
      itemStatus={() => (sessionsSupported ? 'ok' : 'unknown')}
      renderDetail={(session) => (
        <Box flexDirection="column">
          <Field label="Session" value={session.id} theme={theme} />
          <Field label="Title" value={session.title} theme={theme} />
          <Field label="Updated" value={session.updated} theme={theme} />
          <Field label="Hierarchy" value={statusWord(hierarchy)} theme={theme} />
          <Field label="Live events" value={statusWord(env.capabilities.capabilities['runtime.events'])} theme={theme} />
          <Box marginTop={1} flexDirection="column">
            <Text color={theme.warning} wrap="wrap">
              {hierarchy === 'supported'
                ? 'Parent/child relationships are available from the runtime.'
                : 'Agent hierarchy and live status are not verified for this OpenCode version. No relationships are inferred from names or timing.'}
            </Text>
            <Text color={theme.dim} wrap="wrap">
              {sessionsSupported
                ? 'To interact with this session in OpenCode, run: opencode -s ' + session.id
                : 'Sessions are unavailable because OpenCode was not detected.'}
            </Text>
          </Box>
        </Box>
      )}
      actions={[
        {
          key: 'i',
          label: 'capabilities',
          run: () => {
            ui.message({
              title: 'Runtime capabilities',
              lines: [
                `Sessions: ${statusWord(env.capabilities.capabilities['runtime.sessions'])}`,
                `Events: ${statusWord(env.capabilities.capabilities['runtime.events'])}`,
                `Hierarchy: ${statusWord(hierarchy)}`,
                `Interrupt: ${statusWord(env.capabilities.capabilities['runtime.agent.interrupt'])}`,
                `Tool activity: ${statusWord(env.capabilities.capabilities['runtime.tool.activity'])}`,
                '',
                ...env.capabilities.notes,
              ],
            });
          },
        },
      ]}
      emptyTitle="No sessions reported"
      emptyHint={sessionsSupported ? 'Start an OpenCode session, then refresh.' : 'OpenCode is unavailable.'}
      active={active}
      theme={theme}
      width={width}
      height={height}
    />
  );
}

export function UsageScreen(props: ScreenProps): React.ReactElement {
  const { env, theme, active, width, height } = props;
  const usage = env.usage;

  useInput(() => undefined, { isActive: active });

  if (!usage) {
    return (
      <Panel title="Usage" theme={theme} width={Math.min(width, 90)} focused={active}>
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

  const format = (value: number | undefined): string => (value === undefined ? 'unknown' : value.toLocaleString());
  const from = usage.range ? new Date(usage.range.from).toLocaleDateString() : 'unknown';
  const to = usage.range ? new Date(usage.range.to).toLocaleDateString() : 'unknown';

  return (
    <Panel title="Usage" theme={theme} width={Math.min(width, 110)} height={height} focused={active}>
      <Box flexDirection="column">
        <Field label="Window" value={`${from} → ${to}`} theme={theme} />
        <Field label="Sessions" value={format(usage.sessions)} theme={theme} />
        <Field label="Prompts" value={format(usage.prompts)} theme={theme} />
        <Field label="Steps" value={format(usage.steps)} theme={theme} />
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
          <SectionTitle theme={theme}>Provenance</SectionTitle>
          <Text color={theme.dim} wrap="wrap">
            Figures are aggregated locally by OpenCode. Cost is reported by OpenCode, not calculated by the Configurator, and is not a
            billing statement. No usage data leaves this machine.
          </Text>
        </Box>
        <Box marginTop={1}>
          <KeyHints theme={theme} hints={[['r', 'refresh'], ['s', 'settings']]} />
        </Box>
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
            The Configurator itself implements a double Ctrl+C exit: the first press arms a two-second window, the second exits. A single
            press never discards work.
          </Text>
          <Text wrap="wrap" color={theme.warning}>
            OpenCode input interception is {statusWord(intercept)} for this version. The Configurator does not claim it can interrupt
            running OpenCode tasks until that capability is verified.
          </Text>
        </Box>

        <Box marginTop={1} flexDirection="column">
          <SectionTitle theme={theme}>How to configure it</SectionTitle>
          <Text wrap="wrap">
            {cliPlugins.some((entry) => /double-ctrl-c/i.test(entry))
              ? 'The double-ctrl-c TUI plugin is configured in cli.json.'
              : 'Add the plugin to cli.json plugins to enable the behavior in OpenCode, or configure app.exit below.'}
          </Text>
          <Text color={theme.dim} wrap="wrap">
            Keybindings and plugin entries are edited with their normal preview + backup flow.
          </Text>
        </Box>

        <Box marginTop={1}>
          <KeyHints theme={theme} hints={[['k', 'keybindings'], ['p', 'plugins']]} />
        </Box>
      </Box>
    </Panel>
  );
}
