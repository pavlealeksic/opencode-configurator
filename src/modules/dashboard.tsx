import { Box, Text, useInput } from 'ink';
import React from 'react';
import { runDiagnostics } from '../core/diagnostics/checks';
import { defaultModel } from '../core/config/selectors';
import type { ScreenProps } from '../ui/types';
import { Badge, Field, HealthDot, KeyHints, Panel, SectionTitle } from '../ui/components';
import { displayPath } from '../app/edits';

export function DashboardScreen(props: ScreenProps): React.ReactElement {
  const { env, ui, theme, active, height, width } = props;
  const report = runDiagnostics(env);
  const defaults = defaultModel(env.effective);
  const runningSessions = env.sessions.filter((session) => session.status === 'running' || session.status === 'retry').length;
  const totalSessions = env.sessions.length;
  const configuredFiles = env.discovery.files.filter((file) => file.exists);

  useInput(
    (input) => {
      if (input === 'd') ui.navigate('diagnostics');
      if (input === 'w') {
        ui.message({
          title: 'Setup review',
          lines: [
            `OpenCode: ${env.installation.available ? `v${env.installation.version}` : 'not detected'}`,
            `Config directory: ${displayPath(env.discovery.configDir)}`,
            `Project: ${displayPath(env.discovery.projectDir)}`,
            '',
            'Discovered files:',
            ...env.discovery.files.map((file) => `  ${file.exists ? '•' : '○'} ${displayPath(file.path)} (${file.scope})`),
            '',
            'Nothing was modified. All edits are previewed and backed up.',
          ],
        });
      }
      if (input === 'b') {
        void ui.refresh();
      }
    },
    { isActive: active },
  );

  const healthLabel = report.health;

  const envHeight = Math.min(9, Math.max(5, Math.floor(height * 0.4)));
  const bottomHeight = Math.max(6, height - envHeight - 2);
  const recentHeight = bottomHeight >= 14 ? 5 : 0;
  const inventoryHeight = bottomHeight - recentHeight - (recentHeight > 0 ? 1 : 0);

  return (
    <Box flexDirection="column" height={height}>
      <Panel title="Environment" theme={theme} height={envHeight}>
        <Box flexDirection="column">
          <Field label="OpenCode" theme={theme} value={env.installation.available ? `v${env.installation.version}  (${env.installation.executable})` : 'not detected'} />
          <Field label="Config dir" theme={theme} value={displayPath(env.discovery.configDir)} />
          <Field label="Project" theme={theme} value={displayPath(env.discovery.projectDir)} />
          <Field label="Default model" theme={theme} value={defaults ?? 'not set'} />
          <Field label="Default agent" theme={theme} value={typeof env.effective.default_agent === 'string' ? env.effective.default_agent : 'not set'} />
          <Field label="Health" theme={theme} value={<HealthDot health={healthLabel} theme={theme} />} />
        </Box>
      </Panel>

      <Box flexDirection="row" height={bottomHeight} marginTop={1}>
        <Box flexGrow={1} marginRight={1} flexDirection="column">
          <Panel title="Inventory" theme={theme} height={inventoryHeight}>
            <Box flexDirection="column">
              <Field label="Providers" theme={theme} value={`${env.providers.length} (${env.providers.filter((provider) => provider.configured).length} in config)`} />
              <Field label="Models" theme={theme} value={String(env.models.length || 'unavailable')} />
              <Field label="Agents" theme={theme} value={`${env.agents.length} (${env.agents.filter((agent) => agent.custom).length} custom)`} />
              <Field label="MCP servers" theme={theme} value={`${env.mcp.length} (${env.mcp.filter((server) => server.status?.connected).length} connected)`} />
              <Field label="Plugins" theme={theme} value={String(env.plugins.length)} />
              <Field label="Skills" theme={theme} value={String(env.skills.length)} />
              <Field label="Sessions" theme={theme} value={env.capabilities.capabilities['runtime.sessions'] === 'supported' ? `${runningSessions} running / ${totalSessions}` : 'unverified'} />
            </Box>
          </Panel>
          {recentHeight > 0 ? (
            <Box marginTop={1} height={recentHeight}>
            <Panel title="Recent changes" theme={theme} height={recentHeight}>
              <Box flexDirection="column">
                {env.history.length === 0 ? (
                  <Text color={theme.dim}>No changes recorded yet.</Text>
                ) : (
                  env.history.slice(0, Math.max(1, recentHeight - 3)).map((entry) => (
                    <Text key={entry.id} color={theme.dim} wrap="truncate">
                      {entry.ts.slice(5, 16).replace('T', ' ')} · {entry.result} · {entry.path}
                    </Text>
                  ))
                )}
              </Box>
            </Panel>
            </Box>
          ) : null}
        </Box>
        <Box width={Math.max(30, Math.floor(width * 0.38))} flexDirection="column">
          <Panel title="Configuration files" theme={theme} height={bottomHeight}>
            <Box flexDirection="column">
              {configuredFiles.slice(0, Math.max(2, bottomHeight - 4)).map((file) => (
                <Text key={file.path} wrap="truncate" color={file.writable ? theme.text : theme.warning}>
                  {file.writable ? '•' : '!'} {displayPath(file.path)}
                </Text>
              ))}
              {configuredFiles.length === 0 ? <Text color={theme.warning}>No files found</Text> : null}
              <Text color={theme.dim}>
                {env.discovery.files.length - configuredFiles.length} candidate file(s) not created
              </Text>
            </Box>
          </Panel>
        </Box>
      </Box>

      <Box marginTop={0}>
        <KeyHints
          theme={theme}
          hints={[
            ['↑/↓', 'sections'],
            ['tab', 'content'],
            ['d', 'diagnostics'],
            ['w', 'setup review'],
            ['?', 'help'],
          ]}
        />
      </Box>
    </Box>
  );
}
