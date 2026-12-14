# Architecture

**Status:** Implemented in v0.2.x; see [IMPLEMENTATION.md](./IMPLEMENTATION.md) for the current feature matrix.
**Related:** [PRD §23](./PRD.md#23-technical-architecture) · [CONFIGURATION-ENGINE.md](./CONFIGURATION-ENGINE.md) · [OPENCODE-INTEGRATION.md](./OPENCODE-INTEGRATION.md)

This document defines the system's layers, boundaries and service contracts. It is
deliberately opinionated about *dependency direction* because that is what keeps a
configuration tool safe: exactly one code path is allowed to write to disk.

---

## 1. Design drivers

The architecture is shaped by four constraints that come directly from the product
principles:

| Constraint | Architectural consequence |
|---|---|
| Never corrupt or silently overwrite user config | Single writer; every write is transactional (backup → atomic replace → verify → rollback). |
| The TUI cannot know every OpenCode version | All OpenCode knowledge sits behind an adapter with capability detection. |
| Modules must be independently maintainable | One module = one folder = one service contract; no module reaches into another's internals. |
| Runtime features may not exist | Capabilities are declared, probed and rendered as explicit unsupported states. |

---

## 2. Layers

```text
┌─────────────────────────────────────────────────────────────┐
│  UI (ui/)                                                   │
│  screens · components · layouts · navigation · keymap       │
└───────────────────────────┬─────────────────────────────────┘
                            │ reads state, dispatches intents
┌───────────────────────────▼─────────────────────────────────┐
│  Application state (app/)                                   │
│  store · router · command palette · global search · toasts  │
└───────────────────────────┬─────────────────────────────────┘
                            │ calls services
┌───────────────────────────▼─────────────────────────────────┐
│  Modules (modules/*)                                        │
│  one per feature: dashboard, providers, models, agents, ... │
│  translate intent → service calls → view models             │
└───────────────────────────┬─────────────────────────────────┘
                            │ uses core services
┌───────────────────────────▼─────────────────────────────────┐
│  Core (core/)                                               │
│  config · opencode · events · persistence · security ·      │
│  validation                                                 │
└───────────────────────────┬─────────────────────────────────┘
                            │
        ┌───────────────────┼───────────────────┐
        ▼                   ▼                   ▼
   Filesystem         OpenCode runtime      Local store
   (config files)     (SDK / API / events)  (SQLite/JSON)
```

### 2.1 Dependency rules (enforced)

1. **`ui/` never imports `core/` or Node `fs`.** It may import `app/` state and module view
   models only.
2. **`modules/` never import from each other.** Shared behavior goes to `core/` or
   `services/`.
3. **`core/config` is the only code allowed to write configuration files.** Not modules, not
   services, not UI. This is checkable with a lint rule (`no-restricted-imports`).
4. **`core/opencode` is the only code allowed to talk to the OpenCode runtime.**
5. **`core/` never imports from `ui/`, `app/` or `modules/`.**
6. **No module assumes a specific OpenCode version.** It asks the capability registry.

> Enforcement: dependency-cruiser (or `eslint-plugin-boundaries`) rules in CI. Rule violations
> fail the build, not code review.

---

## 3. Module catalog

Each module owns its screen, its view models and its commands. It delegates all persistence to
the configuration engine and all runtime access to the OpenCode adapter.

| Module | Config sections touched | Runtime dependency | Phase |
|---|---|---|---|
| `dashboard` | *(reads all)* | version, sessions (optional) | 1 |
| `providers` | providers, auth refs | capability probe | 2 |
| `models` | model, agent.model, variants | metadata source | 2 |
| `agents` | agent | — | 2 |
| `subagents` | *(reads agent)* | sessions, events | 4 |
| `mcp` | mcp | connection probe | 2 |
| `plugins` | plugin | loader errors | 2 |
| `skills` | skills / skill dirs | — | 2 |
| `commands` | command | — | 2 |
| `permissions` | permission | — | 2 |
| `keybindings` | keybinds | — | 3 |
| `themes` | theme | — | 3 |
| `profiles` | *(whole-file bundles)* | — | 3 |
| `usage` | *(local store)* | usage events (optional) | 5 |
| `diagnostics` | *(reads all)* | probes | 2 (config) / 5 (runtime) |
| `smart-interrupt` | keybinds + settings | input events | 3 |
| `settings` | app settings | — | 1 |
| `wizard` | *(orchestrates modules)* | version, config discovery | 3 |

Exact OpenCode config keys are **Unverified** until Phase 0 maps them
([COMPATIBILITY.md](./COMPATIBILITY.md)).

---

## 4. Service contracts

Interfaces are written as TypeScript to pin down shapes. They are design contracts, not
implementations.

### 4.1 Configuration engine

```ts
interface ConfigEngine {
  discover(): Promise<ConfigLocation[]>;          // scopes + precedence
  load(loc: ConfigLocation): Promise<ConfigDocument>;
  validate(doc: ConfigDocument): ValidationReport;
  diff(change: ConfigChange): ConfigDiff;         // proposed vs current
  apply(change: ConfigChange, opts: ApplyOptions): Promise<ApplyResult>;
  history(filter?: HistoryFilter): Promise<HistoryEntry[]>;
}

interface ConfigDocument {
  location: ConfigLocation;   // path, scope, format (json | jsonc)
  raw: string;                // exact bytes as read
  tree: ConfigNode;           // CST, comment- and range-preserving
  resolved: ResolvedConfig;   // after inheritance + env expansion
  hash: string;               // content hash for conflict detection
}

interface ConfigChange {
  location: ConfigLocation;
  path: string[];             // e.g. ["agent", "build", "model"]
  value: unknown;
  operation: "set" | "delete" | "append";
  reason: string;             // shown in preview + history
}

interface ApplyOptions {
  previewToken: string;       // binds apply to the diff the user actually saw
  createBackup: boolean;      // default true
  dryRun?: boolean;
}
```

`previewToken` is important: it prevents "apply what I previewed" from silently applying a
different change if the file changed between preview and apply.

Full behavior: [CONFIGURATION-ENGINE.md](./CONFIGURATION-ENGINE.md).

### 4.2 OpenCode adapter

```ts
interface OpenCodeAdapter {
  detect(): Promise<InstallationInfo>;             // path, version, config roots
  capabilities(): CapabilitySet;                   // feature → supported | unsupported | unknown
  sessions?: SessionSource;                        // undefined if unsupported
  subscribe?(handler: (e: RuntimeEvent) => void): Unsubscribe;
}

interface CapabilitySet {
  version: string;
  features: Record<Capability, "supported" | "unsupported" | "unknown">;
  evidence: Record<Capability, EvidenceRef>;       // docs path / type / PoC link
}
```

Every optional member is optional **by design**: absence is an explicit, renderable state.

Full detail and the verification protocol: [OPENCODE-INTEGRATION.md](./OPENCODE-INTEGRATION.md).

### 4.3 Other core services

| Service | Responsibility |
|---|---|
| `ConfigDiscovery` | Locate files per scope, detect symlinks, read-only, encoding. |
| `ConfigParser` | JSON/JSONC → CST with ranges; error recovery. |
| `ConfigValidator` | Schema + semantic validation; returns typed issues. |
| `ConfigEditor` | The only writer. Implements the 9-step pipeline. |
| `ConfigDiff` | Structural and textual diff for previews/history. |
| `ConfigBackup` | Content-addressed snapshots, retention, export. |
| `ConfigHistory` | Append-only change log with redaction. |
| `ConfigMigration` | Schema upgrades / forward-compat guards. |
| `Secrets` | Detect, redact, and reference secrets; never persist values. |
| `CapabilityRegistry` | Version → feature support, fed by probes and the matrix. |
| `EventProcessor` | Normalize, dedupe, order, buffer runtime events. |
| `ActivityHistory` | Persist agent/session activity for the history view. |
| `UsageCollector` | Aggregate token/cost records with provenance. |
| `Diagnostics` | Run checks, produce a health report with repairs. |

---

## 5. Key flows

### 5.1 A configuration change (happy path)

```text
UI action
  → module builds ConfigChange
  → ConfigEditor.preview()  ──► ConfigDiff ──► UI preview + previewToken
  → user confirms
  → ConfigEditor.apply()
      1 re-read + hash check      (abort on drift)
      2 parse CST
      3 validate proposed value
      4 backup (content-addressed)
      5 minimal edit via applyEdits
      6 atomic write (tmp → fsync → rename)
      7 re-read + re-validate
      8 append history (redacted)
  → result → UI toast → refresh view models
```

### 5.2 A runtime event

```text
OpenCode event source
  → EventProcessor: normalize → dedupe(eventId) → order(seq, ts)
  → in-memory session/agent model
  → subscribers (subagent dashboard, usage collector, activity history)
  → batched UI invalidation (coalesced per frame)
```

If the source reconnects, the processor requests a **snapshot**, replaces state, and continues
— it does not attempt to replay an unbounded event log.

### 5.3 Startup

```text
1 parse CLI args → config dirs
2 load app settings (defaults if absent)
3 detect OpenCode installation
4 discover + parse config files (never write)
5 probe capabilities (cheap, cached per version)
6 build dashboard model
7 render shell (usable even if steps 3–5 failed; errors surfaced, not fatal)
```

Startup must be tolerant: a broken OpenCode install or malformed config still yields a usable
app with diagnostics.

---

## 6. State management

- **Single store**, immutable updates, explicit actions (module → store).
- **View models** are derived selectors, not stored duplicates.
- **Async work** is modeled as `idle | loading | success | error` per slice — no boolean soup.
- **Runtime data** lives in its own slice and is marked with `observedAt` so the UI can show
  staleness rather than pretending freshness.
- **Unsaved edits** are owned by the module that opened the form; leaving a dirty form
  triggers a confirm dialog.

---

## 7. Persistence

| Data | Store | Why |
|---|---|---|
| OpenCode config | User's own files | Never duplicated; single source of truth. |
| App settings | JSON (`~/.config/opencode-configurator/settings.json`) | Human-readable, portable. |
| Backups | Content-addressed dir + manifest | Cheap dedupe, restorable. |
| History | SQLite | Query/filter growth. |
| Usage records | SQLite | Aggregation by time/model/agent. |
| Profiles | JSON bundles + metadata | Exportable, diffable. |

SQLite is chosen for history/usage **only**. If a native SQLite dependency proves unsuitable
for a target platform, the fallback is append-only JSONL with an index — decided in Phase 0.
Never introduce a second source of truth for OpenCode configuration itself
([ARCH-15](./PRD.md#236-persistence)).

### 7.1 Schema sketch

```sql
CREATE TABLE history (
  id INTEGER PRIMARY KEY,
  ts TEXT NOT NULL,
  file TEXT NOT NULL,
  scope TEXT NOT NULL,
  path TEXT NOT NULL,
  op TEXT NOT NULL,
  old_json TEXT,          -- redacted
  new_json TEXT,          -- redacted
  result TEXT NOT NULL,   -- applied | failed | rolled_back
  backup_id TEXT
);

CREATE TABLE usage (
  id INTEGER PRIMARY KEY,
  ts TEXT NOT NULL,
  session_id TEXT,
  agent TEXT,
  provider TEXT,
  model TEXT,
  input_tokens INTEGER,
  output_tokens INTEGER,
  cost REAL,
  cost_source TEXT NOT NULL,   -- reported | calculated | estimated | unknown
  duration_ms INTEGER
);

CREATE TABLE activity (
  id INTEGER PRIMARY KEY,
  ts TEXT NOT NULL,
  session_id TEXT,
  agent_id TEXT,
  parent_agent_id TEXT,
  kind TEXT NOT NULL,          -- started | completed | failed | interrupted | tool
  detail TEXT
);
```

`cost_source` is a first-class column so the UI can never accidentally present an estimate as
a charge ([USE-01](./PRD.md#203-cost-quality)).

---

## 8. Error model

```ts
type AppError = {
  code: string;              // stable, e.g. CONFIG_PARSE_ERROR
  message: string;           // user-facing, actionable
  component: string;         // module/service
  details?: unknown;         // technical, behind "show details"
  recoverable: boolean;
  suggestion?: string;
  docs?: string;
};
```

Rules:

- No `throw` across module boundaries; services return `Result<T, AppError>`.
- Errors are logged with redaction applied **before** serialization
  ([SECURITY.md](./SECURITY.md)).
- The UI shows `message` + `suggestion`; `details` is opt-in
  ([UX-14…16](./PRD.md#244-error-handling)).

---

## 9. TUI framework decision

**Closed (Q-01): Ink 8 + React 19.** The criteria used for the decision, in priority order:

1. **Cross-platform keyboard fidelity** — Ctrl+C, Esc, alt/meta, modifier reporting on
   mac/Linux/Windows terminals.
2. **Layout** — flex/grid with resize handling for small terminals.
3. **Virtualized lists** — hundreds of models/agents without lag.
4. **Text input & forms** — multiline instructions editor, JSON editor.
5. **Focus management & overlays** — modals, palettes, diff panes.
6. **Accessibility-ish output** — respect `NO_COLOR`, `TERM=dumb`, screen-reader-friendly
   plain mode.
7. **Bundle/runtime cost** — install must stay light.
8. **Testability** — render to a virtual terminal for snapshot/UI tests.

Candidate evaluation (to be completed with a spike in Phase 0):

| Candidate | Strengths | Risks |
|---|---|---|
| Ink (React) | Familiar model, ecosystem, easy testing via `ink-testing-library` | Flexbox via Yoga; heavy key handling, no built-in virtualization |
| OpenTUI | Native-feel widgets, used in the OpenCode ecosystem | Younger project; API stability |
| blessed / neo-blessed | Mature widgets, virtualization | Unmaintained-ish, callback style, weak TS |
| Custom renderer | Full control | Very high cost; rejected unless others fail |

The decision and measurements are recorded in
[COMPATIBILITY.md](./COMPATIBILITY.md#5-tui-framework-decision).

---

## 10. Project structure

The PRD structure ([§23.7](./PRD.md#237-suggested-project-structure)) is adopted with one
addition: `src/modules/<name>/` is self-contained.

```text
src/modules/agents/
├── index.ts          # public module surface (screen + commands)
├── screen.tsx        # list/detail
├── forms/            # create/edit/wizard steps
├── view-model.ts     # selectors over core config
├── commands.ts       # palette + contextual actions
└── *.test.ts
```

Rules:

- A module's `index.ts` is its only public import path.
- Tests co-locate with the unit under test; cross-module/integration tests go to `tests/`.
- No module may contain file-write code; that is a review-blocking violation.

---

## 11. Performance budget

| Operation | Target |
|---|---|
| Cold start to interactive | < 400 ms |
| Parse + validate 1 MB config | < 150 ms |
| Render frame with 500-row list | < 16 ms (virtualized) |
| Apply a config change end-to-end | < 300 ms excluding user think time |
| Event → UI update | < 100 ms, coalesced |
| Memory with 1k activity records | < 150 MB |

Budgets are measured in CI on the slowest supported platform (Windows).
