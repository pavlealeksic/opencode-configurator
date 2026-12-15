# OpenCode Configurator

> **Configure. Customize. Control.**

A terminal control center for [OpenCode](https://opencode.ai): discover, edit, validate, back up
and inspect your OpenCode environment from one TUI, without hand-editing JSON or guessing what
changed.

```
╭─ OpenCode Configurator v0.3.0 ─────────── OpenCode v2.5.1 ● healthy ─╮
│ Sections        │ Dashboard                                        │
│ › Dashboard     │ Environment                                      │
│   Providers     │  OpenCode         v2.5.1                         │
│   Models        │  Config dir       ~/.config/opencode             │
│   Agents        │  Default model    deepseek/deepseek-flash        │
│   Subagents     │  Health           ● healthy                      │
│   MCP Servers   │                                                 │
│   Plugins       │ Inventory              Configuration files       │
│   Skills        │  Providers   4         • opencode.json           │
│   Commands      │  Models      62        • opencode.jsonc          │
│   ...           │  Agents      7         • cli.json                │
╰─────────────────┴──────────────────────────────────────────────────╯
 ↑/↓ sections · tab focus · / search · : palette · ? help · q quit
```

**Status:** v0.3.0 — verified against OpenCode **2.5.1** on macOS. Linux/Windows are implemented
but not yet verified end-to-end. See [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md) for an
honest feature-by-feature status, and [docs/COMPATIBILITY.md](docs/COMPATIBILITY.md) for evidence.

---

## Why

OpenCode is powerful and its configuration surface is large: providers, models, agents, MCP
servers, plugins, skills, commands, permissions, keybindings, themes. Editing that by hand is
error-prone, and there is no single place to see what is actually configured.

OpenCode Configurator gives you:

- **Visibility** — what is configured, where it comes from, and what is wrong.
- **Safety** — every change is previewed, backed up, written atomically and verified.
- **Honesty** — if a runtime capability is not verified, the UI says so instead of pretending.

It does **not** replace OpenCode, its TUI, its model engine or its permission system. It manages
the environment around it.

---

## Install

Development install:

```bash
git clone <repository>
cd opencode-configurator
npm install
npm run build
node dist/index.js
```

Headless commands:

```bash
node dist/index.js --doctor    # JSON diagnostics, exit 1 on errors
node dist/index.js --backup    # manual backup of discovered config files
node dist/index.js --version
node dist/index.js --help
```

Global npm installation is the release target:

```bash
npm install -g opencode-configurator
opencode-configurator
```

`0.1.0` is published on npm (`latest`). This repository is now `0.2.1`; publish it when ready. An older placeholder `0.0.0-stage` remains on the registry; ignore it. See [docs/DISTRIBUTION.md](docs/DISTRIBUTION.md).

---

## Features

| Area | What you can do |
|---|---|
| Dashboard | Version, config files, default model, counts, running sessions, health, recent changes; setup wizard (`w`) |
| Providers | List, add, edit, remove, default model, package, base URL, timeout, headers, auth status |
| Models | Search, set default, assign to an agent, add/remove custom entries |
| Agents | Create, edit, import, compare, delete, duplicate, assign model, export |
| Sessions & subagents | Live tree from `parentID`, real status/duration/tokens/cost, latest output, tool activity log |
| Session controls | Interrupt one or all (project-scoped), switch model, switch agent |
| MCP servers | Add local/remote with env, cwd, timeout, headers, OAuth; edit, toggle, duplicate, remove, status |
| Plugins | Discover, install/remove/update/check packages, edit config entries |
| Skills | Browse, preview, import folders, remove to backup |
| Commands | Create, edit, duplicate, delete, preview templates |
| Permissions | Add/edit/remove rules in user or project scope; legacy migration; high-risk confirmation |
| Keybindings | Add/edit/remove, conflict detection, conflict-aware presets |
| Themes | OpenCode theme name/mode, custom UI colors with preview, import/export |
| Profiles | Snapshot, per-file diff, apply with rollback, compare, redacted export/import |
| Backups | Automatic, manual, restore, history, compare, redacted export/import |
| Usage | Date range, project filter, provider/model/agent/session filters, per-model breakdown, cost provenance |
| Diagnostics | Parse/schema/env/model/MCP/plugin checks with repair assistant and explanations |
| Raw editor | JSON/JSONC editor with syntax highlighting, search, CRLF-safe editing, validation, diff preview |
| Search & palette | `/` search and `:` command palette with direct add/switch actions |

Still open and visibly marked: retry (no verified endpoint), per-agent interrupt, Smart Interrupt
inside OpenCode's own TUI, cross-platform verification, cost calculation from pricing, UI
snapshot tests. See [docs/IMPLEMENTATION.md](docs/IMPLEMENTATION.md).

---

## Safety model

Every configuration change follows the same pipeline:

```text
read → scope → parse → validate → preview (diff + risk)
     → backup → minimal atomic write → re-read + verify → history
     → on any failure: restore the original bytes
```

Guarantees:

- **No write without a preview you saw.** A preview token binds apply to that exact diff.
- **No clobbering.** If the file changed between preview and apply, the write aborts.
- **No silent corruption.** Malformed files are never rewritten; the raw editor fixes them.
- **Comments and unknown keys survive.** Edits are minimal CST edits, not JSON reserialization.
- **Secrets stay out of history/exports/logs.** Values are masked; references are preferred.
- **`service.json` is never touched.** It is excluded from discovery.
- **Unsupported features are labelled.** No fake runtime data, no invented APIs.

---

## Compatibility

| OpenCode | Config | Runtime | Status |
|---|---|---|---|
| **2.5.1** | ✅ | ✅ sessions, hierarchy, SSE, interrupt, usage | verified on macOS |
| other versions | ⚠️ config editing | unknown | explicit warning |

Verified integration points (OpenCode 2.5.1): the CLI surface, the published
`config.json` / `v2/cli.json` schemas, and the v2 HTTP API (`/api/session`,
`/api/session/active`, `/api/session/{id}/message`, `/api/session/{id}/interrupt`,
`/api/event` SSE). See [docs/COMPATIBILITY.md](docs/COMPATIBILITY.md).

---

## Development

```bash
npm install
npm run typecheck
npm test
npm run build
npm run verify        # all of the above
```

Project layout:

```text
src/
  app/          environment loading, services, navigation, shell
  ui/           theme, components, browser, overlays, raw editor
  modules/      one screen per domain
  core/
    config/     discovery, JSONC parsing, diff, engine, backup, history
    opencode/   installation detection, probes, capabilities
    security/   secret detection and redaction
    profiles/   snapshot/apply/export/import
    diagnostics/health checks
    settings/   app preferences
tests/
  unit/ integration/
docs/           PRD, architecture, engine, integration, modules, status
```

Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the dependency rules: only
`core/config` writes configuration, and only `core/opencode` talks to OpenCode.

---

## Documentation

- [Product requirements](docs/PRD.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Configuration engine](docs/CONFIGURATION-ENGINE.md)
- [OpenCode integration](docs/OPENCODE-INTEGRATION.md)
- [Modules](docs/MODULES.md)
- [Runtime monitoring](docs/RUNTIME-MONITORING.md)
- [Smart Interrupt](docs/SMART-INTERRUPT.md)
- [Compatibility](docs/COMPATIBILITY.md)
- [Security](docs/SECURITY.md)
- [Testing](docs/TESTING.md)
- [Roadmap](docs/ROADMAP.md)
- [Implementation status](docs/IMPLEMENTATION.md)
- [Distribution](docs/DISTRIBUTION.md)
- [Contributing](docs/CONTRIBUTING.md)

---

## License

MIT. See [LICENSE](LICENSE).

**Disclaimer:** Independent community project. Not affiliated with, endorsed by, or sponsored by
the OpenCode project or Anthropic.
