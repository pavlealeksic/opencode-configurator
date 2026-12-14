# OpenCode Configurator — Product Requirements Document

**Product:** OpenCode Configurator
**npm package (proposed):** `opencode-configurator`
**Repository (proposed):** `opencode-configurator`
**Category:** Developer tooling / OpenCode ecosystem
**Status:** Product specification
**Primary interface:** Terminal UI (TUI)
**Target platforms:** macOS, Linux, Windows
**Runtime target:** OpenCode V2-compatible environments

---

## Table of contents

1. [Product overview](#1-product-overview)
2. [Product goals](#2-product-goals)
3. [Target users](#3-target-users)
4. [Product architecture and interface](#4-product-architecture-and-interface)
5. [Configuration management engine](#5-configuration-management-engine)
6. [Configuration wizard](#6-configuration-wizard)
7. [Provider manager](#7-provider-manager)
8. [Model manager](#8-model-manager)
9. [Agent manager](#9-agent-manager)
10. [Subagent dashboard](#10-subagent-dashboard)
11. [Smart Interrupt](#11-smart-interrupt)
12. [MCP server manager](#12-mcp-server-manager)
13. [Plugin manager](#13-plugin-manager)
14. [Skills manager](#14-skills-manager)
15. [Commands manager](#15-commands-manager)
16. [Permissions manager](#16-permissions-manager)
17. [Keybindings manager](#17-keybindings-manager)
18. [Theme manager](#18-theme-manager)
19. [Configuration profiles](#19-configuration-profiles)
20. [Usage and analytics](#20-usage-and-analytics)
21. [Diagnostics and configuration health](#21-diagnostics-and-configuration-health)
22. [Settings](#22-settings)
23. [Technical architecture](#23-technical-architecture)
24. [User experience requirements](#24-user-experience-requirements)
25. [Security and privacy](#25-security-and-privacy)
26. [Compatibility](#26-compatibility)
27. [Packaging and distribution](#27-packaging-and-distribution)
28. [Testing strategy](#28-testing-strategy)
29. [Development roadmap](#29-development-roadmap)
30. [MVP definition](#30-mvp-definition)
31. [Acceptance criteria](#31-acceptance-criteria)
32. [Instructions to the implementation agent](#32-instructions-to-the-implementation-agent)
33. [Long-term vision](#33-long-term-vision)

> Companion documents: requirements here define **what** is built. **How** it is built is
> specified in [ARCHITECTURE.md](./ARCHITECTURE.md), [CONFIGURATION-ENGINE.md](./CONFIGURATION-ENGINE.md),
> [OPENCODE-INTEGRATION.md](./OPENCODE-INTEGRATION.md) and [MODULES.md](./MODULES.md).
> Cross-cutting policies live in [SECURITY.md](./SECURITY.md), [TESTING.md](./TESTING.md) and
> [COMPATIBILITY.md](./COMPATIBILITY.md). All unproven assumptions are tracked in
> [README.md#open-questions-registry](./README.md#open-questions-registry).

---

## 1. Product overview

### 1.1 Vision

OpenCode Configurator is a comprehensive configuration and management application for
OpenCode. Its purpose is to make OpenCode easier to configure, customize, monitor and
operate without requiring users to manually edit configuration files or remember complex
configuration structures.

The product combines a polished terminal interface with a modular management engine. Users
should be able to manage practically every aspect of their OpenCode environment from one
place:

- Providers and authentication
- Models and model assignments
- Agents and subagents
- MCP servers
- Plugins
- Skills
- Commands
- Permissions
- Keybindings
- Themes
- Configuration profiles
- Runtime monitoring
- Subagent activity
- Usage analytics
- Workflow enhancements
- Diagnostics and configuration validation

It should serve both beginners configuring OpenCode for the first time and experienced
developers maintaining complex, multi-agent environments.

### 1.2 Positioning

**Tagline:** Configure. Customize. Control.

OpenCode Configurator is the control center for OpenCode. It does **not** replace OpenCode,
its native TUI, or its configuration system. It provides a more accessible and comprehensive
way to manage the environment around OpenCode.

### 1.3 Core principles

1. **Configuration-first** — the entire environment is configurable visually.
2. **Safety-first** — never destroy or silently overwrite existing configuration.
3. **Modular** — every major feature is independently maintainable.
4. **Discoverable** — no configuration syntax knowledge required.
5. **Transparent** — show exactly what will change before applying it.
6. **Native integration** — use supported OpenCode APIs and configuration mechanisms.
7. **Extensible** — support new OpenCode features and future modules.
8. **Configurable** — sensible defaults, advanced customization available.
9. **Non-invasive** — existing installations keep working without migration.

---

## 2. Product goals

### 2.1 Primary goals

| ID | Goal |
|---|---|
| PROD-01 | Provide a complete TUI-based configuration manager. |
| PROD-02 | Make provider and model management straightforward. |
| PROD-03 | Allow visual creation and management of agents. |
| PROD-04 | Provide an interface for managing MCP servers, plugins and skills. |
| PROD-05 | Provide real-time visibility into active sessions and subagents. |
| PROD-06 | Introduce configurable keyboard and workflow enhancements. |
| PROD-07 | Provide configuration validation, diagnostics and recovery. |
| PROD-08 | Support configuration profiles and backups. |
| PROD-09 | Package the application for straightforward installation and updates. |

### 2.2 Secondary goals

- Reduce the learning curve for OpenCode.
- Help users understand how their environment is configured.
- Make complex multi-agent setups easier to maintain.
- Make troubleshooting easier.
- Establish a foundation for optional future integrations and extensions.

### 2.3 Non-goals

The initial product will **not**:

- Replace OpenCode's model execution engine.
- Implement a separate LLM inference engine.
- Replace the OpenCode permission system.
- Circumvent provider authentication or subscription restrictions.
- Modify projects automatically without user approval.
- Require migration to a new configuration format.
- Claim support for features the installed OpenCode version does not expose.
- Depend on a cloud account or hosted backend.

---

## 3. Target users

### 3.1 Beginner users
Want to install OpenCode and configure providers, models, MCP servers and agents without
hand-editing JSON.

### 3.2 Experienced developers
Maintain multiple agents, plugins, MCP servers, custom commands and project configurations.

### 3.3 Multi-agent developers
Run several agents and subagents concurrently and need visibility into activity, output and
execution status.

### 3.4 Power users
Want full control over configuration, keybindings, model routing, profiles, diagnostics and
advanced settings.

---

## 4. Product architecture and interface

### 4.1 Application structure

The application is modular, with the TUI as the primary interface. Logical modules:

- TUI application
- Configuration engine
- OpenCode integration layer
- Provider and model registry
- Agent management service
- MCP management service
- Plugin and skill management service
- Runtime monitoring service
- Keyboard interaction service
- Usage analytics service
- Backup and migration service
- Diagnostics engine

These are logical boundaries, not necessarily separate processes.

### 4.2 Main navigation

Persistent navigation with these sections:

1. Dashboard
2. Providers
3. Models
4. Agents
5. Subagents
6. MCP Servers
7. Plugins
8. Skills
9. Commands
10. Permissions
11. Keybindings
12. Themes
13. Profiles
14. Usage
15. Diagnostics
16. Settings

Keyboard navigation, search, contextual actions and a consistent detail-panel layout.

### 4.3 Interface requirements

| ID | Requirement |
|---|---|
| UX-01 | Consistent spacing and typography. |
| UX-02 | Clear visual hierarchy. |
| UX-03 | Responsive layout across terminal dimensions. |
| UX-04 | Keyboard-first navigation. |
| UX-05 | Searchable lists. |
| UX-06 | Contextual help. |
| UX-07 | Confirmation dialogs for destructive actions. |
| UX-08 | Clear success and error messages. |
| UX-09 | Loading and progress states. |
| UX-10 | Empty states with useful instructions. |
| UX-11 | Consistent visual status indicators. |
| UX-12 | Light and dark theme support where the UI framework allows. |
| UX-13 | Usable in small terminal windows (minimum supported size is a Phase 0 decision). |

The TUI must feel like a polished terminal application, not a collection of configuration
forms.

### 4.4 Dashboard

Derived from actual configuration and runtime data — never static assumptions.

Displays:

- Detected OpenCode version
- Active configuration files
- Active provider and default model, where available
- Configured providers
- Number of configured agents
- Number of configured MCP servers
- Number of plugins and skills
- Active sessions and agents, where runtime access permits
- Configuration health status
- Recent configuration changes
- Backup status

When a value cannot be determined, show **Unknown** with an explanation — never a guess.

---

## 5. Configuration management engine

The foundation of the product. Every module uses this engine. Detailed design in
[CONFIGURATION-ENGINE.md](./CONFIGURATION-ENGINE.md).

### 5.1 Discovery

| ID | Requirement |
|---|---|
| CFG-01 | Discover supported configuration locations and scopes. |
| CFG-02 | Account for user-level, project-level and supported local overrides. |
| CFG-03 | Support JSON and JSONC. |
| CFG-04 | Support other files used by the installed OpenCode version. |
| CFG-05 | Resolve environment-variable references. |
| CFG-06 | Model inheritance and precedence correctly. |
| CFG-07 | Never assume all settings live in one JSON file. |

Exact locations and precedence must be verified against the supported OpenCode version
(Q-02).

### 5.2 Parsing

| ID | Requirement |
|---|---|
| CFG-08 | Parse JSON and JSONC where supported. |
| CFG-09 | Preserve existing formatting where practical. |
| CFG-10 | Preserve comments in JSONC. |
| CFG-11 | Preserve unknown properties. |
| CFG-12 | Support nested structures. |
| CFG-13 | Detect malformed configuration. |
| CFG-14 | Report file and location for parse errors. |
| CFG-15 | A round-trip edit must not rewrite unrelated configuration. |

### 5.3 Editing

| ID | Requirement |
|---|---|
| CFG-16 | All changes pass through one centralized editing service. |
| CFG-17 | Every change follows the 9-step pipeline: read → scope → parse → validate → preview → backup → minimal apply → verify → report. |
| CFG-18 | A failed change preserves or restores the original configuration. |

The nine steps are normative; see [CONFIGURATION-ENGINE.md §4](./CONFIGURATION-ENGINE.md#4-the-edit-pipeline).

### 5.4 Raw configuration editor

| ID | Requirement |
|---|---|
| CFG-19 | Inspect and edit underlying configuration. |
| CFG-20 | Syntax highlighting where the framework supports it. |
| CFG-21 | JSON/JSONC validation. |
| CFG-22 | Search and line numbers. |
| CFG-23 | Diff preview. |
| CFG-24 | Save-and-validate and restore-from-backup. |
| CFG-25 | Visual and raw editors share one underlying model. |

### 5.5 Configuration history

Each entry records: timestamp, file, changed section, previous value, new value, operation
type, result.

| ID | Requirement |
|---|---|
| CFG-26 | Track changes made through the Configurator. |
| CFG-27 | Never store secrets in readable history. |

### 5.6 Backup and restore

| ID | Requirement |
|---|---|
| CFG-28 | Automatic backup before modifying a file. |
| CFG-29 | Manual and named snapshots. |
| CFG-30 | Restore individual files or a complete profile. |
| CFG-31 | Compare snapshots. |
| CFG-32 | Export and import backups. |
| CFG-33 | Local storage by default. |
| CFG-34 | Configurable retention and storage location. |

---

## 6. Configuration wizard

### 6.1 Workflow

**Step 1 — Detect installation:** find the executable, detect version, locate config dirs,
detect existing configuration, identify conflicting files.

**Step 2 — Setup mode:** new installation · import existing · review existing · advanced.

**Step 3 — Providers:** select, configure auth, validate connectivity where supported.

**Step 4 — Models:** default model, aliases, agent assignments.

**Step 5 — Agents:** built-in or custom, instructions and permissions.

**Step 6 — Integrations:** MCP servers, plugins, skills.

**Step 7 — Workflow:** keybinding preset, theme, Smart Interrupt.

**Step 8 — Review:** summary, all proposed changes, edit before applying.

**Step 9 — Apply:** backups, apply, validate, report.

### 6.2 Existing installation import

| ID | Requirement |
|---|---|
| WIZ-01 | Never assume a clean installation. |
| WIZ-02 | Detect and preserve existing providers, model assignments, MCP servers, plugins, skills, agents and custom settings. |
| WIZ-03 | Preserve existing project-specific configuration. |
| WIZ-04 | Allow importing and managing the current configuration without resetting it. |

---

## 7. Provider manager

### 7.1 List

Provider name, auth status, configured models, default model, connection status where
testable, configuration scope.

### 7.2 Actions

| ID | Requirement |
|---|---|
| PROV-01 | Add, edit and remove providers. |
| PROV-02 | Enable/disable where supported. |
| PROV-03 | Configure endpoints, authentication and environment-variable references. |
| PROV-04 | Test connectivity. |
| PROV-05 | Surface configuration errors. |

### 7.3 Authentication

Support only officially exposed mechanisms (API keys, OAuth, provider-specific auth, custom
endpoints).

| ID | Requirement |
|---|---|
| PROV-06 | Never store credentials in plaintext in the Configurator's database or logs. |
| PROV-07 | Prefer env vars, OS credential store, or OpenCode's own auth mechanisms. |
| PROV-08 | Never extract or duplicate credentials from OpenCode auth files. |

### 7.4 Diagnostics

Show auth failures, invalid endpoints, connection failures, unsupported model references and
provider config errors.

| ID | Requirement |
|---|---|
| PROV-09 | No real model-generation request for a connectivity test unless explicitly requested. |

---

## 8. Model manager

### 8.1 Overview

Searchable list showing provider, model identifier, display name, context window,
modalities, capabilities, variants, default assignments, config status — **only where reliable
metadata exists**.

### 8.2 Configuration

| ID | Requirement |
|---|---|
| MOD-01 | Add, edit, remove models. |
| MOD-02 | Create aliases. |
| MOD-03 | Assign a default model. |
| MOD-04 | Configure variants and supported parameters. |
| MOD-05 | Assign models to agents. |
| MOD-06 | Configure fallbacks where supported. |

### 8.3 Assignments

A visual matrix of agent → model. Values are user data, never hardcoded defaults.

### 8.4 OpenRouter support

| ID | Requirement |
|---|---|
| MOD-07 | Configure OpenRouter authentication and model identifiers. |
| MOD-08 | Search/import model metadata from a supported source when available. |
| MOD-09 | Display pricing and capabilities when provider-reported. |
| MOD-10 | Warn about unavailable models. |
| MOD-11 | No hardcoded static model catalog. |

---

## 9. Agent manager

### 9.1 Overview

Name, description, model, mode/type, permissions, temperature and supported parameters,
instructions, scope, enabled status.

### 9.2 Creation

| ID | Requirement |
|---|---|
| AGT-01 | Visual agent creation wizard. |
| AGT-02 | Fields: name, description, instructions, model, mode, tool permissions, file access, additional supported settings. |
| AGT-03 | Fields generated from the actual supported schema. |

### 9.3 Editing

| ID | Requirement |
|---|---|
| AGT-04 | Edit, duplicate, delete. |
| AGT-05 | Export and import agents. |
| AGT-06 | Compare two agents. |
| AGT-07 | Change model, edit instructions, configure permissions. |

### 9.4 Templates

Planner, architect, developer, code reviewer, debugger, researcher, documentation writer,
testing specialist, security reviewer.

| ID | Requirement |
|---|---|
| AGT-08 | Templates are editable. |
| AGT-09 | Templates never overwrite existing agents automatically. |

---

## 10. Subagent dashboard

Detailed design: [RUNTIME-MONITORING.md](./RUNTIME-MONITORING.md).

### 10.1 Overview

Per agent: name, parent session/agent, assigned model where known, status, duration, last
activity, current task where available, latest output, errors/retries where available.

### 10.2 Hierarchy

Parent/child tree reflecting **actual** execution relationships, never guessed from names.

### 10.3 Status

Idle, Running, Waiting, Completed, Failed, Interrupted, Unknown — only when the runtime
exposes them.

| ID | Requirement |
|---|---|
| SUB-01 | Never invent a status. |
| SUB-02 | Never imply an agent is running when it cannot be verified. |

### 10.4 Details

Metadata, parent/child, execution history, live output, tool activity where exposed, errors,
usage where available, available actions.

### 10.5 Controls (only where the runtime supports them)

| ID | Requirement |
|---|---|
| SUB-03 | Interrupt individual agent, group, or all. |
| SUB-04 | Open associated session, inspect output, retry failed task, navigate agents. |
| SUB-05 | Pause/resume/reassign/live model switch only with a documented API; otherwise state the limitation clearly. |

### 10.6 Live updates

| ID | Requirement |
|---|---|
| SUB-06 | Use supported event/session interfaces; no unnecessary polling. |
| SUB-07 | Efficient event handling, disconnect recovery, missed-event resync. |
| SUB-08 | No duplicate rendering; stay responsive with many agents. |

### 10.7 History

Start, completion, failure, interruption, tool activity, session changes; filter by agent and
session.

---

## 11. Smart Interrupt

Standalone module. Full spec: [SMART-INTERRUPT.md](./SMART-INTERRUPT.md).

### 11.1 Behavior

While running: first Ctrl+C interrupts the active task; the app stays open.

While idle: first Ctrl+C shows exit confirmation or starts a configurable double-press
window; second within the interval exits.

| ID | Requirement |
|---|---|
| INT-01 | Behavior based on verified OpenCode V2 event handling. |

### 11.2 Options

Enable/disable · running-task behavior · idle behavior · double-press timeout · confirmation
behavior · exit shortcut · interrupt shortcut · per-agent interrupt · interrupt-all shortcut ·
preserve/clear prompt input · custom keybindings.

### 11.3 Presets

Claude Code-inspired · Codex-inspired · Traditional terminal · Single interrupt · Custom.

| ID | Requirement |
|---|---|
| INT-02 | Presets describe behavior only; no claim of official affiliation. |

### 11.4 Edge cases

Tool running · agent waiting · concurrent agents · streaming · repeated presses · focus
changes · unsupported states · failed interrupt requests.

| ID | Requirement |
|---|---|
| INT-03 | The app must never exit because an interrupt request failed. |

---

## 12. MCP server manager

### 12.1 Overview

Name, local/remote type, command or endpoint, enabled status, connection status where
available, scope.

### 12.2 Add wizard

Local command-based servers, remote HTTP servers, supported auth, env vars, args, working
directory, timeouts and other supported options.

### 12.3 Actions

| ID | Requirement |
|---|---|
| MCP-01 | Add, edit, remove, enable, disable, duplicate, export, import. |
| MCP-02 | Test connection and inspect errors. |

### 12.4 Security

| ID | Requirement |
|---|---|
| MCP-03 | Mask secrets; never print credentials in diagnostics. |
| MCP-04 | Warn about potentially unsafe command configurations. |
| MCP-05 | Clearly distinguish local and remote servers. |
| MCP-06 | Confirm before removal. |

---

## 13. Plugin manager

### 13.1 Overview

Name, version where available, source, enabled status, config status, compatibility
information where known.

### 13.2 Management

| ID | Requirement |
|---|---|
| PLG-01 | Install supported plugins; remove, enable/disable where supported. |
| PLG-02 | Update plugins and configure plugin settings. |
| PLG-03 | Inspect installation errors and view documentation links. |

### 13.3 Compatibility

| ID | Requirement |
|---|---|
| PLG-04 | Check compatibility where available. |
| PLG-05 | Never claim a plugin supports the installed version without evidence. |

### 13.4 Custom plugins

| ID | Requirement |
|---|---|
| PLG-06 | Discover and manage local plugins. |
| PLG-07 | Preserve local plugins not installed via a package manager. |

---

## 14. Skills manager

| ID | Requirement |
|---|---|
| SKL-01 | Discover configured skills and view instructions. |
| SKL-02 | Install from supported sources; update; remove; enable/disable where supported. |
| SKL-03 | Import/export and search. |
| SKL-04 | Validate skill structure and display missing dependencies. |
| SKL-05 | Never delete or overwrite user-created skills without explicit confirmation. |

---

## 15. Commands manager

| ID | Requirement |
|---|---|
| CMD-01 | List, create, edit and delete custom commands. |
| CMD-02 | Configure supported command options. |
| CMD-03 | Duplicate, import/export command definitions. |
| CMD-04 | Preview the generated command. |
| CMD-05 | Explain the purpose of each supported field. |

---

## 16. Permissions manager

| ID | Requirement |
|---|---|
| PERM-01 | View current permission rules. |
| PERM-02 | Edit settings and configure allow/deny/ask behaviors where supported. |
| PERM-03 | Configure rules by tool and project-specific rules. |
| PERM-04 | Preview and validate changes. |
| PERM-05 | Never weaken permissions silently. |
| PERM-06 | Dangerous changes require explicit confirmation and explanation. |

---

## 17. Keybindings manager

### 17.1 Editor

| ID | Requirement |
|---|---|
| KEY-01 | Search actions, assign and remove shortcuts. |
| KEY-02 | Detect conflicts. |
| KEY-03 | Restore defaults. |
| KEY-04 | Import/export and custom presets. |

### 17.2 Context-aware bindings

Where supported: main app, running task, idle, agent dashboard, config editor, dialogs.

### 17.3 Presets

Default OpenCode · Claude Code-inspired · Codex-inspired · Vim-oriented · Traditional
terminal · Custom.

| ID | Requirement |
|---|---|
| KEY-05 | Presets only configure actions supported by the installed version. |

---

## 18. Theme manager

### 18.1 Themes

| ID | Requirement |
|---|---|
| THM-01 | Built-in themes; light and dark where supported. |
| THM-02 | Custom themes with preview. |
| THM-03 | Import/export and reset to default. |

### 18.2 Customization

Where the framework supports it: backgrounds, text, accent, success, warning, error, borders,
selection, status indicators.

| ID | Requirement |
|---|---|
| THM-04 | Respect supported native OpenCode theme settings. |

---

## 19. Configuration profiles

### 19.1 Management

| ID | Requirement |
|---|---|
| PRF-01 | Create, rename, duplicate, delete profiles. |
| PRF-02 | Export, import, switch, compare. |

### 19.2 Templates

Minimal · Professional · Multi-Agent · Research · Frontend · Backend · Custom. Templates, not
mandatory configurations.

### 19.3 Switching

1. Validate the selected profile.
2. Diff against current configuration.
3. Explain which files change.
4. Back up affected files.
5. Apply.
6. Validate the result.
7. Provide rollback.

| ID | Requirement |
|---|---|
| PRF-03 | Do not copy secrets into exported profiles by default. |
| PRF-04 | Preserve unrelated project configuration. |

---

## 20. Usage and analytics

### 20.1 Overview

Where data is available: input/output/total tokens, model, provider, agent, session, duration,
estimated or reported cost.

### 20.2 Breakdown

Filter by provider, model, agent, session, date range.

### 20.3 Cost quality

| ID | Requirement |
|---|---|
| USE-01 | Distinguish provider-reported, calculated, estimated and unknown cost. |
| USE-02 | Never present estimates as actual charges. |
| USE-03 | Never infer subscription usage or billing limits without reliable data. |

### 20.4 Performance

Duration, completion rate, failures, interruptions, retries, model distribution.

### 20.5 Storage

| ID | Requirement |
|---|---|
| USE-04 | Local storage by default. |
| USE-05 | Configurable retention; collection can be disabled. |

---

## 21. Diagnostics and configuration health

### 21.1 Validation

Detect invalid JSON/JSONC, unknown settings, invalid model references, missing env vars,
duplicate entries, invalid plugin/MCP config, missing files, conflicts.

### 21.2 Runtime diagnostics

Where supported: version, provider connectivity, MCP connectivity, plugin load errors, agent
config problems, runtime event errors.

### 21.3 Health report

Overall: Healthy · Warning · Error · Unknown.

| ID | Requirement |
|---|---|
| DIAG-01 | Every warning includes description, affected component, why it matters, suggested resolution, and whether it can be auto-applied. |

### 21.4 Repair assistant

| ID | Requirement |
|---|---|
| DIAG-02 | Never apply a repair without user approval. |

---

## 22. Settings

| ID | Requirement |
|---|---|
| SET-01 | Configurable: theme, default section, navigation preferences, keybindings, confirmation behavior, backup location and retention, usage collection, refresh behavior, dashboard layout, logging level, advanced mode, profiles, OpenCode executable path. |
| SET-02 | Sensible defaults. |

---

## 23. Technical architecture

Full design: [ARCHITECTURE.md](./ARCHITECTURE.md).

### 23.1 Separation

1. UI components
2. Application state
3. Domain services
4. Configuration parsing and editing
5. OpenCode integration
6. Persistence
7. Diagnostics
8. Runtime event handling

| ID | Requirement |
|---|---|
| ARCH-01 | UI components must never edit configuration files directly. |
| ARCH-02 | All modifications go through the central configuration engine. |

### 23.2 Integration layer

Potential mechanisms: plugin APIs, client SDKs, server APIs, documented event subscriptions,
official schemas, supported CLI commands.

| ID | Requirement |
|---|---|
| ARCH-03 | Do not assume one integration method exposes every feature. |

### 23.3 Strict API verification requirement

Before implementing any OpenCode integration:

1. Inspect the installed OpenCode version.
2. Inspect official documentation.
3. Inspect installed type definitions.
4. Inspect relevant source where necessary.
5. Confirm the API exists.
6. Confirm signatures and event semantics.
7. Build a minimal proof of concept.
8. Test against the target version.
9. Only then implement the complete module.

| ID | Requirement |
|---|---|
| ARCH-04 | Never invent API names, event names, signatures or config properties. |
| ARCH-05 | Never assume V1 plugin APIs are compatible with V2. |
| ARCH-06 | Maintain a compatibility matrix per tested version. |
| ARCH-07 | Mark unavailable capabilities unsupported or implement a documented alternative. |
| ARCH-08 | Do not fake functionality. |

### 23.4 Config engine services

`ConfigDiscovery`, `ConfigParser`, `ConfigValidator`, `ConfigEditor`, `ConfigDiff`,
`ConfigBackup`, `ConfigHistory`, `ConfigMigration`.

| ID | Requirement |
|---|---|
| ARCH-09 | Atomic writes where possible. |
| ARCH-10 | Avoid rewriting whole files for targeted changes. |
| ARCH-11 | Preserve unknown fields and comments. |

### 23.5 Runtime monitoring services

`SessionMonitor`, `AgentMonitor`, `EventProcessor`, `ActivityHistory`, `UsageCollector`.

| ID | Requirement |
|---|---|
| ARCH-12 | Resilient to disconnects, missing events, duplicates, process termination, unsupported event types, high activity volume. |

### 23.6 Persistence

| ID | Requirement |
|---|---|
| ARCH-13 | Lightweight local persistence for preferences, profiles, history. |
| ARCH-14 | SQLite is acceptable if the dependency suits all targets. |
| ARCH-15 | Configuration files stay native-compatible; no competing config format. |

### 23.7 Suggested project structure

```text
opencode-configurator/
├── src/
│   ├── app/
│   ├── ui/
│   │   ├── components/
│   │   ├── layouts/
│   │   ├── navigation/
│   │   └── screens/
│   ├── modules/
│   │   ├── dashboard/
│   │   ├── providers/
│   │   ├── models/
│   │   ├── agents/
│   │   ├── subagents/
│   │   ├── mcp/
│   │   ├── plugins/
│   │   ├── skills/
│   │   ├── commands/
│   │   ├── permissions/
│   │   ├── keybindings/
│   │   ├── themes/
│   │   ├── profiles/
│   │   ├── usage/
│   │   ├── diagnostics/
│   │   └── smart-interrupt/
│   ├── core/
│   │   ├── config/
│   │   ├── opencode/
│   │   ├── events/
│   │   ├── persistence/
│   │   ├── security/
│   │   └── validation/
│   ├── services/
│   ├── types/
│   └── index.ts
├── tests/
│   ├── unit/
│   ├── integration/
│   ├── fixtures/
│   └── compatibility/
├── docs/
├── examples/
├── scripts/
├── package.json
├── tsconfig.json
├── README.md
├── LICENSE
└── CHANGELOG.md
```

This is proposed; adjust if the TUI framework or integration requirements justify it.

---

## 24. User experience requirements

### 24.1 Search

Global search across settings, providers, models, agents, MCP servers, plugins, skills,
commands and keybindings.

### 24.2 Command palette

Actions: open providers, add model, create agent, add MCP server, open subagent dashboard, run
diagnostics, create backup, switch profile, restore configuration (and more).

### 24.3 Contextual actions

Every list exposes appropriate actions without multi-screen navigation.

### 24.4 Error handling

| ID | Requirement |
|---|---|
| UX-14 | Errors are understandable and actionable. |
| UX-15 | Raw stack traces are not the primary UI. |
| UX-16 | Technical details remain inspectable for advanced users. |

---

## 25. Security and privacy

Policy detail: [SECURITY.md](./SECURITY.md).

| ID | Requirement |
|---|---|
| SEC-01 | Never expose API keys in logs. |
| SEC-02 | Mask credentials in the UI. |
| SEC-03 | Never store provider passwords in plaintext. |
| SEC-04 | Never upload configuration files. |
| SEC-05 | No telemetry by default. |
| SEC-06 | Never transmit usage data externally. |
| SEC-07 | Never execute arbitrary shell commands without explicit user action. |
| SEC-08 | Validate external plugin and skill sources. |
| SEC-09 | Warn before installing untrusted packages. |
| SEC-10 | Require confirmation for destructive changes. |
| SEC-11 | Protect backups containing sensitive configuration. |
| SEC-12 | Avoid credentials in exported profiles. |
| SEC-13 | Work entirely locally unless the user explicitly invokes an external service. |

---

## 26. Compatibility

### 26.1 Operating systems

macOS, Linux, Windows; common terminal environments.

### 26.2 OpenCode compatibility

| ID | Requirement |
|---|---|
| COMP-01 | Maintain an explicit compatibility matrix. |
| COMP-02 | Every release states tested versions, supported config features, supported runtime features, known limitations and deprecated APIs. |
| COMP-03 | Never assume a feature works across versions. |

### 26.3 Existing installations

Test against: multiple config files, JSONC comments, local plugins, remote and local MCP
servers, custom agents, custom skills, existing profiles/settings, env-var references.

| ID | Requirement |
|---|---|
| COMP-04 | Integration suite includes realistic complex configurations. |

---

## 27. Packaging and distribution

Detail: [DISTRIBUTION.md](./DISTRIBUTION.md).

| ID | Requirement |
|---|---|
| PKG-01 | npm package `opencode-configurator` with a documented CLI entrypoint. |
| PKG-02 | Verify executable name for conflicts before publishing. |
| PKG-03 | `npm install -g opencode-configurator` then `opencode-configurator`. |
| PKG-04 | Semantic versioning. |
| PKG-05 | Release includes package, GitHub release, changelog, docs, compatibility matrix, install instructions. |
| PKG-06 | Repository includes README, screenshots/recordings, install and dev setup, contribution guide, issue templates, security policy, license, roadmap. |
| PKG-07 | Check npm/repo name and trademark before public release. |
| PKG-08 | Do not imply official affiliation with OpenCode or Anthropic. |

---

## 28. Testing strategy

Detail: [TESTING.md](./TESTING.md).

| Area | Covers |
|---|---|
| Unit | Parsing, JSONC, merging, diffing, backup, restore, validation, profiles, keybinding conflicts, usage math |
| Integration | Real fixtures: clean config, complex config, multiple scopes, invalid JSON, JSONC, unknown fields, local plugins, remote/local MCP, custom agents/skills |
| Runtime | Session discovery, agent events, hierarchy, interrupt behavior, disconnects, completion, failures, duplicates |
| UI | Navigation, search, forms, dialogs, confirmations, small terminals, shortcuts, error states |
| Safety | No config loss, unknown-field preservation, no secret leaks, no corruption on failed write, restorable backups, profile isolation, destructive-op confirmation |

---

## 29. Development roadmap

Detail and exit criteria: [ROADMAP.md](./ROADMAP.md).

| Phase | Focus | Deliverable |
|---|---|---|
| 0 | Research & feasibility | Architecture, TUI choice, integration plan, compatibility matrix |
| 1 | Core configurator | Safe import/edit/validate/backup of existing installs |
| 2 | Configuration modules | Providers, models, agents, MCP, plugins, skills, commands, permissions |
| 3 | Workflow customization | Keybindings, themes, profiles, wizard, Smart Interrupt |
| 4 | Runtime & subagents | Session monitoring, dashboard, hierarchy, live activity, supported controls |
| 5 | Analytics & diagnostics | Usage, cost, performance, health, repairs, advanced diagnostics |
| 6 | Public release | Docs, packaging, cross-platform testing, automation, npm |

---

## 30. MVP definition

First public beta must include:

1. Polished TUI
2. Configuration discovery
3. Existing configuration import
4. Safe JSON/JSONC editing
5. Diff preview
6. Backup and restore
7. Provider management
8. Model management
9. Agent management
10. MCP management
11. Plugin and skill discovery
12. Diagnostics
13. Basic configuration profiles

Runtime monitoring and analytics may be incomplete at beta — but any incomplete area must be
visibly marked as such.

---

## 31. Acceptance criteria

Stable release requires all of the following:

- [ ] Launches from the terminal.
- [ ] Detects an existing OpenCode installation.
- [ ] Discovers relevant configuration files.
- [ ] Imports complex existing configurations.
- [ ] Preserves unknown properties and existing settings.
- [ ] Manages providers, models and agents visually.
- [ ] Manages MCP configuration.
- [ ] Manages plugins and skills without losing local resources.
- [ ] Every configuration change has a preview.
- [ ] Every configuration change creates an appropriate backup.
- [ ] Failed changes do not corrupt existing files.
- [ ] Previous configurations can be restored.
- [ ] Profiles can be created, exported and restored safely.
- [ ] Diagnostics produce actionable results.
- [ ] Works on supported operating systems.
- [ ] Documented integrations have automated tests.
- [ ] Unsupported runtime features are clearly identified.
- [ ] No credentials leak through logs, diagnostics or exports.

---

## 32. Instructions to the implementation agent

This section is mandatory.

**Step 1 — Research.** Inspect the current OpenCode installation and official documentation.
Determine exact version, plugin APIs, configuration schemas, event APIs, session APIs,
agent/subagent APIs, TUI extension capabilities, CLI commands, config locations and auth
mechanisms. Inspect types and source where docs are incomplete. Do not invent APIs.

**Step 2 — Feasibility report.** Produce architecture, TUI recommendation, integration
approach, configuration strategy, runtime strategy, cross-platform considerations,
dependencies, compatibility matrix, and every unsupported/uncertain feature — each with its
exact integration mechanism.

**Step 3 — Proof of concept.** Prove: TUI launches; config is discovered; JSON/JSONC read;
config modified safely; diff displayed; backup created and restored; integration with the
installed environment. Runtime features get a separate PoC proving real event/session access.

**Step 4 — Implement incrementally.** Follow the roadmap. No large monolith. Every module
has responsibilities, typed interfaces, unit tests, integration tests where applicable,
documentation, error handling and clear boundaries.

**Step 5 — Preserve existing environments.** Never reset an installation. Never delete or
replace existing config, plugins, MCP servers, skills, auth files or state databases. Never
assume a clean environment.

**Step 6 — Validate continuously.** After each module: type check, lint, tests, fixture
validation, real integration test, document limitations. Do not claim a feature works until
tested.

**Step 7 — Maintain documentation.** README, ARCHITECTURE, ROADMAP, COMPATIBILITY,
CONTRIBUTING, CHANGELOG and module docs stay aligned with implementation.

**Step 8 — Code quality.** TypeScript strict mode; strong typing; modular; no unnecessary
abstractions; no duplicated config logic; no silent error swallowing; no unsafe writes; no
hardcoded provider assumptions; no fake runtime data; no unnecessary dependencies.

**Final instruction.** Prioritize correctness, usability and maintainability over
implementation speed. When in doubt, inspect the actual implementation, verify behavior, and
build a minimal test before proceeding.

---

## 33. Long-term vision

OpenCode Configurator should become the standard third-party management interface for
developers who want more control over OpenCode. The opportunity combines configuration
management, agent orchestration visibility, model management, workflow customization, runtime
diagnostics, usage analytics and extensible modules.

The core stays lightweight, local-first and independent of any single model provider. A
simple installation and a sophisticated multi-agent environment are managed through the same
interface.

**The defining product experience:** everything about OpenCode, clearly visible and
configurable from one terminal application.
