import { Box, Text, useApp, useInput, useWindowSize } from 'ink';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { loadEnvironment, type Environment } from './environment';
import { previewText } from './actions';
import { EventStream, isSessionMutation } from '../core/opencode/event-stream';
import { appendActivity, describeActivity } from '../core/opencode/activity';
import { buildWizardOptions } from './wizard';
import { SECTIONS } from './nav';
import { runDiagnostics } from '../core/diagnostics/checks';
import { commandEntries } from '../core/config/selectors';
import type { Services } from './services';
import { DashboardScreen } from '../modules/dashboard';
import { ProvidersScreen } from '../modules/providers';
import { ModelsScreen } from '../modules/models';
import { AgentsScreen } from '../modules/agents';
import { McpScreen, PluginsScreen, SkillsScreen } from '../modules/infrastructure';
import { CommandsScreen, KeybindingsScreen, PermissionsScreen, ThemesScreen } from '../modules/config';
import { SmartInterruptScreen, SubagentsScreen, UsageScreen } from '../modules/runtime';
import { BackupsScreen, DiagnosticsScreen, ProfilesScreen, SettingsScreen } from '../modules/system';
import { HealthDot, KeyHints, List, Panel, Spinner } from '../ui/components';
import { OverlayHost } from '../ui/overlays';
import type { LiveState, MessageKind, Overlay, ScreenIntent, UiApi } from '../ui/types';
import { makeTheme } from '../ui/theme';

export const APP_VERSION = '0.3.0';

interface Toast {
  message: string;
  kind: MessageKind;
}

function Screen(props: {
  id: string;
  env: Environment;
  services: Services;
  ui: UiApi;
  active: boolean;
  width: number;
  height: number;
  theme: ReturnType<typeof makeTheme>;
  live: LiveState;
  intent?: ScreenIntent;
  clearIntent: () => void;
}): React.ReactElement {
  const common = {
    env: props.env,
    services: props.services,
    ui: props.ui,
    active: props.active,
    width: props.width,
    height: props.height,
    theme: props.theme,
    live: props.live,
    intent: props.intent,
    clearIntent: props.clearIntent,
  };
  switch (props.id) {
    case 'providers':
      return <ProvidersScreen {...common} />;
    case 'models':
      return <ModelsScreen {...common} />;
    case 'agents':
      return <AgentsScreen {...common} />;
    case 'subagents':
      return <SubagentsScreen {...common} />;
    case 'mcp':
      return <McpScreen {...common} />;
    case 'plugins':
      return <PluginsScreen {...common} />;
    case 'skills':
      return <SkillsScreen {...common} />;
    case 'commands':
      return <CommandsScreen {...common} />;
    case 'permissions':
      return <PermissionsScreen {...common} />;
    case 'keybindings':
      return <KeybindingsScreen {...common} />;
    case 'themes':
      return <ThemesScreen {...common} />;
    case 'smart-interrupt':
      return <SmartInterruptScreen {...common} />;
    case 'profiles':
      return <ProfilesScreen {...common} />;
    case 'backups':
      return <BackupsScreen {...common} />;
    case 'usage':
      return <UsageScreen {...common} />;
    case 'diagnostics':
      return <DiagnosticsScreen {...common} />;
    case 'settings':
      return <SettingsScreen {...common} />;
    default:
      return <DashboardScreen {...common} />;
  }
}

export function App(props: { services: Services }): React.ReactElement {
  const { services } = props;
  const { exit } = useApp();
  const { columns, rows } = useWindowSize();
  const [env, setEnv] = useState<Environment | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | undefined>();
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [focus, setFocus] = useState<'nav' | 'content'>('nav');
  const [navIndex, setNavIndex] = useState(() => {
    const index = SECTIONS.findIndex((section) => section.id === services.settings.defaultSection);
    return index >= 0 ? index : 0;
  });
  const [armed, setArmed] = useState(false);
  const [live, setLive] = useState<LiveState>({ status: 'off', events: 0, activities: [] });
  const [intent, setIntent] = useState<ScreenIntent | undefined>();
  const intentSeq = useRef(0);
  const liveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const armTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const theme = makeTheme(
    services.settings.theme,
    Boolean(process.env.NO_COLOR) || process.env.TERM === 'dumb',
    services.settings.customTheme,
  );

  const reload = useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const next = await loadEnvironment(services);
      setEnv(next);
      setError(undefined);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setLoading(false);
    }
  }, [services]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    if (!services.settings.refreshSeconds || services.settings.refreshSeconds <= 0) return;
    const timer = setInterval(() => void reload(), services.settings.refreshSeconds * 1000);
    return () => clearInterval(timer);
  }, [services.settings.refreshSeconds, reload]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const runtimeEvents = env?.capabilities.capabilities['runtime.events'];
  useEffect(() => {
    const executable = env?.installation.executable;
    if (!executable || runtimeEvents !== 'supported') {
      setLive({ status: 'off', events: 0, activities: [] });
      return;
    }
    const stream = new EventStream({
      executable,
      cwd: env.cwd,
      onEvent: (event) => {
        const activity = describeActivity(event);
        setLive((previous) => ({
          status: 'connected',
          events: previous.events + 1,
          lastEventAt: new Date().toISOString(),
          lastType: event.type,
          activities: activity ? appendActivity(previous.activities, activity) : previous.activities,
        }));
        if (isSessionMutation(event.type)) {
          if (liveTimer.current) clearTimeout(liveTimer.current);
          liveTimer.current = setTimeout(() => void reload(), 800);
        }
      },
      onStatus: (status) => setLive((previous) => ({ ...previous, status })),
    });
    stream.start();
    return () => {
      if (liveTimer.current) clearTimeout(liveTimer.current);
      stream.stop();
    };
  }, [env?.installation.executable, env?.cwd, runtimeEvents, reload]);

  const showToast = useCallback((message: string, kind: MessageKind = 'info') => setToast({ message, kind }), []);
  const close = useCallback(() => setOverlay(null), []);

  const navigate = useCallback((section: string) => {
    const index = SECTIONS.findIndex((entry) => entry.id === section);
    if (index >= 0) {
      setNavIndex(index);
      setFocus('content');
      setOverlay(null);
    }
  }, []);

  const clearIntent = useCallback(() => setIntent(undefined), []);

  const trigger = useCallback((section: string, action: string): void => {
    const index = SECTIONS.findIndex((entry) => entry.id === section);
    if (index < 0) return;
    setNavIndex(index);
    setFocus('content');
    setOverlay(null);
    intentSeq.current += 1;
    setIntent({ id: intentSeq.current, section, action });
  }, []);

  const openWizard = useCallback((): void => {
    const current = env;
    if (!current) {
      showToast('Environment is still loading.', 'warning');
      return;
    }
    setOverlay({ kind: 'wizard', options: buildWizardOptions(current, services, navigate) });
  }, [env, services, navigate, showToast]);

  const openRawFor = useCallback(
    (filePath: string): void => {
      const current = env;
      const doc = current?.documents.get(filePath);
      if (!doc) {
        showToast('That configuration file is not loaded; refresh and try again.', 'warning');
        return;
      }
      setOverlay({
        kind: 'raw',
        options: {
          file: filePath,
          text: doc.text,
          onSubmit: (text) => {
            setOverlay(null);
            void previewText(services, ui, filePath, text, 'Raw configuration edit');
          },
        },
      });
    },
    [env, services, showToast],
  );

  const ui: UiApi = {
    form: (options) => setOverlay({ kind: 'form', options }),
    confirm: (options) => setOverlay({ kind: 'confirm', options }),
    diff: (options) => setOverlay({ kind: 'diff', options }),
    message: (options) => setOverlay({ kind: 'message', options }),
    profileDiff: (options) => setOverlay({ kind: 'profile-diff', options }),
    wizard: (options) => setOverlay({ kind: 'wizard', options }),
    rawEditor: openRawFor,
    palette: (actions) => setOverlay({ kind: 'palette', actions }),
    search: (results) => setOverlay({ kind: 'search', results }),
    toast: showToast,
    close,
    refresh: reload,
    navigate,
  };

  const requestExit = useCallback((): void => {
    setOverlay(null);
    exit();
  }, [exit]);

  const openRawEditor = useCallback((): void => {
    const current = env;
    if (!current) {
      showToast('Environment is still loading.', 'warning');
      return;
    }
    const files = current.discovery.files.filter((file) => file.exists);
    if (files.length === 0) {
      showToast('No configuration files to edit.', 'warning');
      return;
    }
    ui.form({
      title: 'Raw configuration editor',
      note: 'Choose a file. Your edit is validated, diffed and backed up before it is written.',
      fields: [
        {
          name: 'file',
          label: 'File',
          kind: 'select',
          options: files.map((file) => file.path),
          required: true,
        },
      ],
      onSubmit: (values) => {
        const target = values.file;
        if (!target) return 'Choose a file.';
        const doc = current.documents.get(target);
        if (!doc) return 'That file is not loaded; refresh and try again.';
        setTimeout(() => openRawFor(target), 10);
      },
    });
  }, [env, openRawFor, showToast]);

  const createBackup = useCallback(async (): Promise<void> => {
    const current = env;
    if (!current) return;
    const files = [...current.documents.values()].filter((doc) => doc.file.exists).map((doc) => ({ path: doc.file.path, content: doc.raw }));
    if (files.length === 0) {
      showToast('No configuration files to back up.', 'warning');
      return;
    }
    await services.backups.create(files, 'manual');
    await services.backups.prune(services.settings.maxBackups, services.settings.backupRetentionDays);
    showToast('Manual backup created.', 'success');
    await reload();
  }, [env, services.backups, showToast, reload]);

  useInput(
    (input, key) => {
      if (input === 'q') {
        requestExit();
        return;
      }
      if (key.ctrl && input === 'c') {
        if (armed) {
          requestExit();
          return;
        }
        setArmed(true);
        showToast('Press Ctrl+C again to exit.', 'warning');
        if (armTimer.current) clearTimeout(armTimer.current);
        armTimer.current = setTimeout(() => setArmed(false), 2000);
        return;
      }
      if (input === '?') {
        setOverlay({ kind: 'help' });
        return;
      }
      if (input === ':') {
        setOverlay({
          kind: 'palette',
          actions: [
            ...SECTIONS.map((section) => ({
              label: `Go to ${section.label}`,
              hint: section.id,
              run: () => navigate(section.id),
            })),
            { label: 'Open setup wizard', hint: 'wizard', run: openWizard },
            { label: 'Add provider', hint: 'providers', run: () => trigger('providers', 'add') },
            { label: 'Add model', hint: 'models', run: () => trigger('models', 'addModel') },
            { label: 'Create agent', hint: 'agents', run: () => trigger('agents', 'create') },
            { label: 'Add MCP server', hint: 'mcp', run: () => trigger('mcp', 'add') },
            { label: 'Create profile', hint: 'profiles', run: () => trigger('profiles', 'create') },
            { label: 'Create backup', hint: 'backup', run: () => void createBackup() },
            { label: 'Restore configuration', hint: 'backups', run: () => navigate('backups') },
            { label: 'Open raw configuration editor', hint: 'raw', run: openRawEditor },
            { label: 'Run diagnostics', hint: 'diagnostics', run: () => navigate('diagnostics') },
            { label: 'Refresh environment', hint: 'r', run: () => void reload() },
            { label: 'Quit', hint: 'q', run: requestExit },
          ],
        });
        return;
      }
      if (input === '/') {
        const current = env;
        const results = SECTIONS.map((section) => ({ label: section.label, section: section.id, detail: 'section' }));
        if (current) {
          for (const provider of current.providers) results.push({ label: provider.id, section: 'providers', detail: 'provider' });
          for (const model of current.models.slice(0, 40)) results.push({ label: model, section: 'models', detail: 'model' });
          for (const agent of current.agents) results.push({ label: agent.id, section: 'agents', detail: 'agent' });
          for (const server of current.mcp) results.push({ label: server.name, section: 'mcp', detail: 'mcp server' });
          for (const plugin of current.plugins) results.push({ label: plugin.id, section: 'plugins', detail: 'plugin' });
          for (const skill of current.skills) results.push({ label: skill.name, section: 'skills', detail: 'skill' });
          for (const command of commandEntries(current.effective)) results.push({ label: `/${command.name}`, section: 'commands', detail: 'command' });
          for (const session of current.sessions) results.push({ label: session.title, section: 'subagents', detail: 'session' });
        }
        setOverlay({ kind: 'search', results });
        return;
      }
      if (input === 'r') {
        void reload();
        return;
      }
      if (key.tab) {
        setFocus((current) => (current === 'nav' ? 'content' : 'nav'));
        return;
      }
      if (focus === 'nav') {
        if (key.upArrow) setNavIndex((current) => Math.max(0, current - 1));
        if (key.downArrow) setNavIndex((current) => Math.min(SECTIONS.length - 1, current + 1));
        if (key.return) setFocus('content');
      }
    },
    { isActive: !overlay },
  );

  const navWidth = columns >= 100 ? 22 : 12;
  const headerHeight = 1;
  const footerHeight = 1;
  const mainHeight = Math.max(10, rows - headerHeight - footerHeight - 1);
  const contentWidth = Math.max(40, columns - navWidth - 2);
  const report = env ? runDiagnostics(env) : null;
  const navItems = SECTIONS.map((section) => ({
    id: section.id,
    label: columns >= 100 ? section.label : section.short,
  }));

  return (
    <Box flexDirection="column" height={rows} width={columns}>
      <Box flexDirection="row" justifyContent="space-between" paddingX={1}>
        <Text bold color={theme.accent}>
          OpenCode Configurator <Text color={theme.dim}>v{APP_VERSION}</Text>
        </Text>
        <Text>
          {!env ? <Text color={theme.dim}>detecting… </Text> : env.installation.available ? <Text color={theme.dim}>OpenCode v{env.installation.version} </Text> : <Text color={theme.warning}>OpenCode not detected </Text>}
          {report ? <HealthDot health={report.health} theme={theme} /> : <Text color={theme.dim}>loading</Text>}
        </Text>
      </Box>

      <Box flexDirection="row" flexGrow={1}>
        <Box width={navWidth} marginRight={1}>
          <Panel title="Sections" theme={theme} height={mainHeight} focused={focus === 'nav'}>
            <Box flexDirection="column" height={mainHeight - 3}>
              <List items={navItems} index={navIndex} height={mainHeight - 4} theme={theme} />
              <Text color={theme.dim}>{focus === 'nav' ? 'enter to open · tab' : 'tab to navigate'}</Text>
            </Box>
          </Panel>
        </Box>

        <Box flexGrow={1} flexDirection="column">
          {overlay ? (
            <OverlayHost overlay={overlay} theme={theme} width={contentWidth} height={mainHeight} onClose={close} onNavigate={navigate} />
          ) : loading && !env ? (
            <Panel title="Loading" theme={theme} height={mainHeight}>
              <Spinner label="Reading configuration and probing OpenCode…" theme={theme} />
            </Panel>
          ) : error ? (
            <Panel title="Error" theme={theme} height={mainHeight}>
              <Box flexDirection="column">
                <Text color={theme.error}>{error}</Text>
                <Text color={theme.dim}>Press r to retry, or check the OpenCode executable path in Settings.</Text>
              </Box>
            </Panel>
          ) : env ? (
            <Screen
              id={SECTIONS[navIndex]?.id ?? 'dashboard'}
              env={env}
              services={services}
              ui={ui}
              active={focus === 'content'}
              width={contentWidth}
              height={mainHeight}
              theme={theme}
              live={live}
              intent={intent && intent.section === (SECTIONS[navIndex]?.id ?? 'dashboard') ? intent : undefined}
              clearIntent={clearIntent}
            />
          ) : null}
        </Box>
      </Box>

      <Box paddingX={1} height={footerHeight} justifyContent="space-between">
        {toast ? (
          <Text wrap="truncate" color={toast.kind === 'error' ? theme.error : toast.kind === 'warning' ? theme.warning : toast.kind === 'success' ? theme.success : theme.accent}>
            {toast.kind === 'error' ? '✗ ' : toast.kind === 'success' ? '✓ ' : '· '}
            {toast.message}
          </Text>
        ) : (
          <KeyHints
            theme={theme}
            hints={[
              ['↑/↓', focus === 'nav' ? 'sections' : 'items'],
              ['tab', 'focus'],
              ['/', 'search'],
              [':', 'palette'],
              ['?', 'help'],
              ['q', 'quit'],
            ]}
          />
        )}
        <Text color={theme.dim}>
          {live.status === 'connected' ? 'live ●  ' : live.status === 'reconnecting' ? 'live ○  ' : ''}
          {loading ? 'refreshing…' : env ? `${env.discovery.files.filter((file) => file.exists).length} config files` : ''}
        </Text>
      </Box>
    </Box>
  );
}
