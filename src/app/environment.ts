import path from 'node:path';
import type { BackupEntry } from '../core/config/backup';
import { discoverConfig, type DiscoveryResult } from '../core/config/discovery';
import type { HistoryEntry } from '../core/config/history';
import { loadDocument } from '../core/config/parser';
import {
  agentEntries,
  defaultModel,
  mcpIsEnabled,
  mcpServers,
  mergeSources,
  pluginEntries,
  providerEntries,
  deepMerge,
  type McpServerConfig,
} from '../core/config/selectors';
import type { ConfigFile, LoadedDocument, SourceEntry } from '../core/config/types';
import { OpenCodeApi, type ActiveSession, type RuntimeSession } from '../core/opencode/api';
import { capabilitiesFor, type CapabilityReport } from '../core/opencode/capabilities';
import { detectInstallation, type InstallationInfo } from '../core/opencode/installation';
import {
  probeAgents,
  probeAuth,
  probeConfigSources,
  probeMcp,
  probeModels,
  probePlugins,
  probeSessions,
  probeStats,
  type AgentInfo,
  type AuthEntry,
  type McpStatus,
  type PluginInfo,
  type SessionInfo,
  type UsageSummary,
} from '../core/opencode/probes';
import { discoverSkills } from '../core/skills/discover';
import type { Services } from './services';

export interface AgentView extends AgentInfo {
  custom: boolean;
}

export interface ProviderView {
  id: string;
  name?: string;
  models: string[];
  env: string[];
  configured: boolean;
  isDefault: boolean;
  auth?: AuthEntry;
}

export interface McpView {
  name: string;
  config: McpServerConfig;
  enabled: boolean;
  file?: string;
  status?: McpStatus;
  statusKnown: boolean;
}

export type SessionStatus = 'running' | 'retry' | 'idle' | 'completed' | 'failed' | 'interrupted' | 'unknown';

export interface SessionView {
  id: string;
  parentID?: string;
  title: string;
  agent?: string;
  model?: string;
  status: SessionStatus;
  outcome?: 'succeeded' | 'failed' | 'interrupted';
  created: number;
  updated: number;
  durationMs?: number;
  tokens?: RuntimeSession['tokens'];
  cost?: number;
  directory?: string;
}

export interface Environment {
  loadedAt: string;
  cwd: string;
  installation: InstallationInfo;
  discovery: DiscoveryResult;
  documents: Map<string, LoadedDocument>;
  effective: Record<string, unknown>;
  cli: Record<string, unknown>;
  agents: AgentView[];
  providers: ProviderView[];
  models: string[];
  mcp: McpView[];
  plugins: PluginInfo[];
  skills: Array<{ name: string; description?: string; path: string; source: 'user' | 'project' }>;
  sessions: SessionView[];
  active: Record<string, ActiveSession>;
  auth: AuthEntry[];
  usage: UsageSummary | null;
  history: HistoryEntry[];
  backups: BackupEntry[];
  capabilities: CapabilityReport;
  probeErrors: Array<{ name: string; message: string }>;
  api?: OpenCodeApi;
}

function modelRef(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (typeof record.providerID === 'string' && typeof record.model === 'string') {
      return `${record.providerID}/${record.model}`;
    }
  }
  return undefined;
}

function findFileForMcp(files: ConfigFile[], documents: Map<string, LoadedDocument>, name: string): string | undefined {
  for (const file of files) {
    const doc = documents.get(file.path);
    if (!doc) continue;
    if (mcpServers(doc.value as Record<string, unknown>).some((server) => server.name === name)) return file.path;
  }
  return undefined;
}

function normalizeAuthName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function providerViews(
  config: Record<string, unknown>,
  models: string[],
  defaultModelId: string | undefined,
  auth: AuthEntry[],
): ProviderView[] {
  const byId = new Map<string, ProviderView>();
  const authBy = new Map(auth.map((entry) => [normalizeAuthName(entry.name), entry]));

  for (const model of models) {
    const [providerId] = model.split('/');
    if (!providerId) continue;
    const existing = byId.get(providerId);
    if (existing) existing.models.push(model);
    else {
      byId.set(providerId, {
        id: providerId,
        models: [model],
        env: [],
        configured: false,
        isDefault: false,
        ...(authBy.get(normalizeAuthName(providerId)) ? { auth: authBy.get(normalizeAuthName(providerId)) } : {}),
      });
    }
  }

  for (const provider of providerEntries(config)) {
    const env = Array.isArray(provider.config.env)
      ? provider.config.env.filter((entry): entry is string => typeof entry === 'string')
      : [];
    const existing = byId.get(provider.name);
    const declaredModels = provider.config.models && typeof provider.config.models === 'object'
      ? Object.keys(provider.config.models as Record<string, unknown>).map((model) => `${provider.name}/${model}`)
      : [];
    const authEntry =
      authBy.get(normalizeAuthName(provider.name)) ??
      (typeof provider.config.name === 'string' ? authBy.get(normalizeAuthName(provider.config.name)) : undefined);
    if (existing) {
      existing.configured = true;
      existing.env = env;
      if (typeof provider.config.name === 'string') existing.name = provider.config.name;
      if (authEntry) existing.auth = authEntry;
      for (const model of declaredModels) if (!existing.models.includes(model)) existing.models.push(model);
    } else {
      byId.set(provider.name, {
        id: provider.name,
        ...(typeof provider.config.name === 'string' ? { name: provider.config.name } : {}),
        models: declaredModels,
        env,
        configured: true,
        isDefault: false,
        ...(authEntry ? { auth: authEntry } : {}),
      });
    }
  }

  if (defaultModelId) {
    const [providerId] = defaultModelId.split('/');
    const provider = providerId ? byId.get(providerId) : undefined;
    if (provider) provider.isDefault = true;
  }

  return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
}

/** Map the verified API shape to a display model. Silence never becomes "running". */
export function toSessionView(
  session: RuntimeSession,
  active: Record<string, ActiveSession>,
  now = Date.now(),
): SessionView {
  const activeEntry = active[session.id];
  let status: SessionStatus;
  if (activeEntry) status = activeEntry.type === 'retry' ? 'retry' : 'running';
  else if (session.outcome === 'failed') status = 'failed';
  else if (session.outcome === 'interrupted') status = 'interrupted';
  else if (session.outcome === 'succeeded') status = 'completed';
  else if (session.time) status = 'idle';
  else status = 'unknown';

  const end = session.time.idle ?? session.time.updated;
  const durationMs =
    status === 'running' || status === 'retry'
      ? Math.max(0, now - (session.time.busy ?? session.time.created))
      : Math.max(0, end - session.time.created);

  return {
    id: session.id,
    ...(session.parentID ? { parentID: session.parentID } : {}),
    title: session.title?.trim() || session.id,
    ...(session.agent ? { agent: session.agent } : {}),
    ...(session.model ? { model: `${session.model.providerID}/${session.model.id}` } : {}),
    status,
    ...(session.outcome ? { outcome: session.outcome } : {}),
    created: session.time.created,
    updated: session.time.updated,
    durationMs,
    ...(session.tokens ? { tokens: session.tokens } : {}),
    ...(typeof session.cost === 'number' ? { cost: session.cost } : {}),
    ...(session.location?.directory ? { directory: session.location.directory } : {}),
  };
}

function fallbackSession(session: SessionInfo): SessionView {
  return {
    id: session.id,
    title: session.title,
    status: 'unknown',
    created: 0,
    updated: 0,
  };
}

export async function loadEnvironment(services: Services, options: { cwd?: string } = {}): Promise<Environment> {
  const cwd = path.resolve(options.cwd ?? process.cwd());
  const installation = await detectInstallation(services.settings.opencodePath, { cwd });
  const context = { executable: installation.executable, cwd };
  const api =
    installation.available && installation.executable
      ? new OpenCodeApi(installation.executable, cwd)
      : undefined;

  const empty = { ok: false as const, value: [], error: 'OpenCode unavailable' };
  const sessionsProbe = api
    ? api
        .listSessions()
        .then((value) => ({ ok: true as const, value }))
        .catch((error: unknown) => ({ ok: false as const, value: [] as RuntimeSession[], error: String(error) }))
    : Promise.resolve(empty);
  const activeProbe = api
    ? api
        .activeSessions()
        .then((value) => ({ ok: true as const, value }))
        .catch((error: unknown) => ({ ok: false as const, value: {} as Record<string, ActiveSession>, error: String(error) }))
    : Promise.resolve({ ok: false as const, value: {} as Record<string, ActiveSession>, error: 'OpenCode unavailable' });

  const [sourcesProbe, agentsProbe, modelsProbe, mcpProbe, pluginsProbe, authProbe, sessionApiProbe, activeApiProbe, statsProbe] =
    await Promise.all([
      probeConfigSources(context),
      probeAgents(context),
      probeModels(context),
      probeMcp(context),
      probePlugins(context),
      probeAuth(context),
      sessionsProbe,
      activeProbe,
      services.settings.usageCollection
        ? probeStats(context, services.settings.usageDays, services.settings.usageProjectOnly)
        : Promise.resolve<import('../core/opencode/probes').ProbeResult<UsageSummary | null>>({ ok: true, value: null }),
    ]);

  const probeErrors: Array<{ name: string; message: string }> = [];
  const note = (name: string, message?: string): void => {
    if (message) probeErrors.push({ name, message });
  };
  note('configuration sources', sourcesProbe.error);
  note('agents', agentsProbe.error);
  note('models', modelsProbe.error);
  note('mcp', mcpProbe.error);
  note('plugins', pluginsProbe.error);
  note('auth', authProbe.error);
  note('sessions', sessionApiProbe.ok ? undefined : sessionApiProbe.error);
  note('active sessions', activeApiProbe.ok ? undefined : activeApiProbe.error);
  note('usage', statsProbe.error);

  const discovery = await discoverConfig({
    sources: sourcesProbe.value,
    configDir: installation.configDir,
    cwd,
  });

  services.engine.setFiles(discovery.files);

  const documents = new Map<string, LoadedDocument>();
  for (const file of discovery.files) {
    try {
      documents.set(file.path, await loadDocument(file));
    } catch (error) {
      probeErrors.push({ name: path.basename(file.path), message: String(error) });
    }
  }

  let effective: Record<string, unknown> = {};
  if (sourcesProbe.value.some((source: SourceEntry) => source.type === 'document' && source.info !== undefined)) {
    effective = mergeSources(sourcesProbe.value);
  } else {
    let accumulated: unknown = {};
    for (const file of discovery.files) {
      if (!/^opencode\.jsonc?$/i.test(path.basename(file.path))) continue;
      const doc = documents.get(file.path);
      if (!doc || !doc.value || typeof doc.value !== 'object' || Array.isArray(doc.value)) continue;
      accumulated = deepMerge(accumulated, doc.value);
    }
    effective = accumulated && typeof accumulated === 'object' && !Array.isArray(accumulated)
      ? (accumulated as Record<string, unknown>)
      : {};
  }

  const cliDoc = [...documents.values()].find((doc) => path.basename(doc.file.path) === 'cli.json');
  const cli = cliDoc && cliDoc.value && typeof cliDoc.value === 'object' ? (cliDoc.value as Record<string, unknown>) : {};

  const customAgents = new Map(agentEntries(effective).map((entry) => [entry.name, entry.config]));
  const agents: AgentView[] = agentsProbe.value.map((agent) => {
    const config = customAgents.get(agent.id);
    return {
      ...agent,
      ...(config ? { model: modelRef(config.model) } : {}),
      custom: Boolean(config),
    };
  });
  for (const [name, config] of customAgents) {
    if (agents.some((agent) => agent.id === name)) continue;
    agents.push({
      id: name,
      name,
      ...(typeof config.description === 'string' ? { description: config.description } : {}),
      ...(typeof config.mode === 'string' ? { mode: config.mode } : {}),
      ...(modelRef(config.model) ? { model: modelRef(config.model) } : {}),
      custom: true,
    });
  }

  let sessions: SessionView[];
  if (sessionApiProbe.ok) {
    sessions = sessionApiProbe.value.map((session) => toSessionView(session, activeApiProbe.value));
  } else {
    const fallback = await probeSessions(context);
    sessions = fallback.ok ? fallback.value.map(fallbackSession) : [];
    if (!fallback.ok) note('sessions (fallback)', fallback.error);
  }

  const defaultModelId = defaultModel(effective);
  const mcpStatus = new Map(mcpProbe.value.map((status) => [status.name, status]));
  const mcp: McpView[] = mcpServers(effective).map((server) => ({
    name: server.name,
    config: server.config,
    enabled: mcpIsEnabled(server.config),
    ...(findFileForMcp(discovery.files, documents, server.name)
      ? { file: findFileForMcp(discovery.files, documents, server.name) }
      : {}),
    ...(mcpStatus.has(server.name) ? { status: mcpStatus.get(server.name) } : {}),
    statusKnown: mcpStatus.has(server.name),
  }));

  const plugins = pluginsProbe.ok && pluginsProbe.value.length > 0
    ? pluginsProbe.value
    : pluginEntries(effective).map((source) => ({
        id: source,
        version: '',
        source,
        local: source.startsWith('.') || source.startsWith('/'),
      }));

  const skillRoots = [
    { path: path.join(discovery.configDir, 'skills'), source: 'user' as const },
    { path: path.join(cwd, '.opencode', 'skills'), source: 'project' as const },
  ];
  const skills = await discoverSkills(skillRoots);

  const [history, backups] = await Promise.all([services.history.list(100), services.backups.list()]);

  return {
    loadedAt: new Date().toISOString(),
    cwd,
    installation,
    discovery,
    documents,
    effective,
    cli,
    agents: agents.sort((a, b) => a.id.localeCompare(b.id)),
    providers: providerViews(effective, modelsProbe.value, defaultModelId, authProbe.value),
    models: modelsProbe.value,
    mcp,
    plugins,
    skills,
    sessions: sessions.sort((a, b) => a.created - b.created),
    active: activeApiProbe.value,
    auth: authProbe.value,
    usage: statsProbe.value,
    history,
    backups,
    capabilities: capabilitiesFor(installation.version),
    probeErrors,
    ...(api ? { api } : {}),
  };
}
