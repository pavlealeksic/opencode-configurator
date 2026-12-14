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
import { capabilitiesFor, type CapabilityReport } from '../core/opencode/capabilities';
import { detectInstallation, type InstallationInfo } from '../core/opencode/installation';
import {
  probeAgents,
  probeConfigSources,
  probeMcp,
  probeModels,
  probePlugins,
  probeSessions,
  probeStats,
  type AgentInfo,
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
}

export interface McpView {
  name: string;
  config: McpServerConfig;
  enabled: boolean;
  file?: string;
  status?: McpStatus;
  statusKnown: boolean;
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
  sessions: SessionInfo[];
  usage: UsageSummary | null;
  history: HistoryEntry[];
  backups: BackupEntry[];
  capabilities: CapabilityReport;
  probeErrors: Array<{ name: string; message: string }>;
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

function providerViews(
  config: Record<string, unknown>,
  models: string[],
  defaultModelId: string | undefined,
): ProviderView[] {
  const byId = new Map<string, ProviderView>();
  for (const model of models) {
    const [providerId] = model.split('/');
    if (!providerId) continue;
    const existing = byId.get(providerId);
    if (existing) existing.models.push(model);
    else byId.set(providerId, { id: providerId, models: [model], env: [], configured: false, isDefault: false });
  }

  for (const provider of providerEntries(config)) {
    const env = Array.isArray(provider.config.env)
      ? provider.config.env.filter((entry): entry is string => typeof entry === 'string')
      : [];
    const existing = byId.get(provider.name);
    const declaredModels = provider.config.models && typeof provider.config.models === 'object'
      ? Object.keys(provider.config.models as Record<string, unknown>).map((model) => `${provider.name}/${model}`)
      : [];
    if (existing) {
      existing.configured = true;
      existing.env = env;
      if (typeof provider.config.name === 'string') existing.name = provider.config.name;
      for (const model of declaredModels) if (!existing.models.includes(model)) existing.models.push(model);
    } else {
      byId.set(provider.name, {
        id: provider.name,
        ...(typeof provider.config.name === 'string' ? { name: provider.config.name } : {}),
        models: declaredModels,
        env,
        configured: true,
        isDefault: false,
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

export async function loadEnvironment(services: Services, options: { cwd?: string } = {}): Promise<Environment> {
  const cwd = path.resolve(options.cwd ?? process.cwd());
  const installation = await detectInstallation(services.settings.opencodePath, { cwd });
  const context = { executable: installation.executable, cwd };

  const [sourcesProbe, agentsProbe, modelsProbe, mcpProbe, pluginsProbe, sessionsProbe, statsProbe] =
    await Promise.all([
      probeConfigSources(context),
      probeAgents(context),
      probeModels(context),
      probeMcp(context),
      probePlugins(context),
      probeSessions(context),
      services.settings.usageCollection
        ? probeStats(context)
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
  note('sessions', sessionsProbe.error);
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
    providers: providerViews(effective, modelsProbe.value, defaultModelId),
    models: modelsProbe.value,
    mcp,
    plugins,
    skills,
    sessions: sessionsProbe.value,
    usage: statsProbe.value,
    history,
    backups,
    capabilities: capabilitiesFor(installation.version),
    probeErrors,
  };
}
