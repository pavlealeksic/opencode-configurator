# Implementation Status

**Snapshot:** v0.3.0 · 2026-12-15 · OpenCode 2.5.1 verified on macOS · published on npm
**Related:** [ROADMAP.md](./ROADMAP.md) · [COMPATIBILITY.md](./COMPATIBILITY.md) · [TESTING.md](./TESTING.md)

What actually works, and what does not.

Legend: **Working** · **Partial** · **Not built**

---

## 1. Run it

```bash
npm install
npm run build
node dist/index.js            # interactive TUI
node dist/index.js --doctor   # headless JSON diagnostics
node dist/index.js --backup   # manual backup of discovered config
npm run verify                # typecheck + tests + build
```

Requires Node ≥ 20.

---

## 2. Feature status

| Area | Status | Notes |
|---|---|---|
| TUI shell / navigation / search / palette / help | **Working** | 18 sections, direct palette actions, keyboard-first |
| Setup wizard | **Working** | detect → files → environment → health → optional backup/profile |
| Configuration discovery | **Working** | `debug config` sources + known files + project `.opencode`; `service.json` excluded |
| JSON/JSONC parsing | **Working** | `jsonc-parser` CST; comments/unknown keys preserved, including on delete |
| Preview + diff + risk | **Working** | Every write previewed; high-risk needs a second confirmation |
| Backup before write | **Working** | content-addressed, 0600, retention + object GC |
| Atomic write + verify + rollback | **Working** | temp → fsync → rename; re-read validation; restore on failure |
| Drift detection | **Working** | apply aborts if the file changed after preview |
| History | **Working** | JSONL, redacted values |
| Raw editor | **Working** | syntax highlighting, search (`ctrl+f`), CRLF-safe, validation, preview |
| Dashboard | **Working** | Real counts, running sessions, health, recent changes |
| Providers | **Working** | list/add/edit/remove, default model, package, base URL, timeout, headers, auth status |
| Models | **Working** | list, default, assign to agent, custom entry add/remove |
| Agents | **Working** | create, edit, import, compare, delete, duplicate, model, export |
| MCP servers | **Working** | add local/remote with env/cwd/timeout/headers/OAuth, edit, toggle, duplicate, remove, status |
| Plugins | **Working** | discovery, config entries, install/remove/update/check via CLI |
| Skills | **Working** | discovery, preview, folder import, remove-to-backup |
| Commands | **Working** | create, edit, duplicate, delete, preview |
| Permissions | **Working** | user/project scope, add/edit/remove, legacy → ruleset migration |
| Keybindings | **Working** | add/edit/remove, conflict detection, conflict-aware presets |
| Themes | **Working** | OpenCode theme name/mode, custom UI colors, import/export, reset |
| Profiles | **Working** | snapshot, per-file diff, apply with rollback, compare, redacted export/import |
| Backups | **Working** | list, manual, restore, history, compare, redacted export/import |
| Sessions & subagents | **Working** | live tree from `parentID`, real status/duration/tokens/cost |
| Live updates | **Working** | SSE via `GET /api/event`, reconnect, debounced refresh |
| Session controls | **Working** | interrupt, project-scoped interrupt all, switch model/agent |
| Tool activity | **Working** | live `session.tool.*` timeline (bounded; not persisted across restart) |
| Usage | **Working** | range, project-only, provider/model/agent/session filters, per-model breakdown |
| Diagnostics | **Working** | parse/schema/env/model/MCP/plugin checks, repair assistant, export |
| Settings | **Working** | path, theme, start section, usage range/project, retention, refresh |
| Smart Interrupt (own app) | **Working** | double Ctrl+C to exit; single press never discards |
| Smart Interrupt (OpenCode TUI) | **Not built** | `input.intercept` unverified; UI states the limitation |
| Agent retry | **Not built** | no verified endpoint; button not offered |
| Cost from pricing | **Not built** | only OpenCode-reported/session-reported cost is shown |
| Per-agent interrupt | **Not built** | API is session-scoped only |
| UI snapshot tests | **Not built** | PTY smoke + unit/integration tests cover current behavior |
| Linux/Windows verification | **Not built** | CI matrix configured; not yet run on those OSes |

---

## 3. Safety guarantees now enforced

| Guarantee | Where | Test |
|---|---|---|
| No write without a preview token | `core/config/engine.ts` | `engine.test.ts` drift case |
| Backup before every write | engine | `engine.test.ts` |
| Exact-bytes restore | engine + backup store | `engine.test.ts`, `backup.test.ts` |
| Comments/unknown keys survive set and delete | parser | `engine.test.ts`, `permissions-migrate.test.ts` |
| BOM/CRLF survive edits | parser/engine | `engine.test.ts` |
| Malformed input is never written | engine | `engine.test.ts` |
| Secrets never reach history | `security/secrets.ts` | `secrets.test.ts` |
| Profile/backup export scrubs secrets | profiles, backup export | `profiles.test.ts`, `secrets.test.ts` |
| Backup import validates paths | `backup-archive.ts` | `compare-backup.test.ts` |
| `service.json` is never discovered | discovery | `environment.test.ts` |
| Runtime never invents status | session mapping | `runtime.test.ts` |
| Plugin commands reject flag injection | plugin actions | `plugin-actions.test.ts` |
| Skill removal is a move to backup | skill management | `skills-manage.test.ts` |
| Activity buffer is bounded | activity helper | `activity.test.ts`, `perf.test.ts` |

---

## 4. Verified OpenCode surface

CLI:

- `opencode --version`, `debug paths`, `debug config`, `debug agents`, `models`, `mcp list`,
  `plugin list`, `plugin add|remove|check|update`, `auth list`, `stats --json`, `session list`

HTTP API (through `opencode api`):

- `GET /openapi.json`
- `GET /api/session`, `GET /api/session/active`
- `GET /api/session/{id}/message`, `GET /api/session/{id}/context`
- `POST /api/session/{id}/interrupt`
- `POST /api/session/{id}/model`, `POST /api/session/{id}/agent`
- `GET /api/event` (SSE)

See [COMPATIBILITY.md](./COMPATIBILITY.md#4-runtime-capability-matrix).

---

## 5. Known limitations

1. **No per-agent interrupt.** OpenCode exposes session-scoped interrupt only.
2. **No retry endpoint**, so no retry control.
3. **Smart Interrupt inside OpenCode's TUI** remains unverified.
4. **Provider connectivity testing** is not performed (no generation requests).
5. **Tool activity** is live-only and not persisted across restarts.
6. **Linux/Windows** are implemented but not verified end-to-end.
7. **UI snapshot tests** are not present; PTY smoke tests cover rendering and key flows.
8. **No cost calculation from pricing**; estimates are never presented as charges.
9. **No telemetry or network calls** except user-initiated OpenCode/package-manager commands.

---

## 6. Test inventory

81 tests across 18 files, including:

| Suite | File | Covers |
|---|---|---|
| Engine | `engine.test.ts` | parse, edit, delete comment preservation, drift, backup/restore, BOM/CRLF |
| API | `api.test.ts` | sessions, active, messages, interrupt, model/agent switch |
| Runtime | `runtime.test.ts` | status mapping, durations, hierarchy, output extraction, event filter |
| Activity | `activity.test.ts` | tool event description, buffer cap |
| Secrets | `secrets.test.ts` | redaction, config export redaction |
| Profiles/backup | `profiles.test.ts`, `backup.test.ts` | snapshots, export redaction, retention, GC |
| Compare/import | `compare-backup.test.ts` | file-set diffs, backup archive path validation |
| Permissions | `permissions-migrate.test.ts` | legacy object flattening, atomic migration text |
| Fields | `fields.test.ts` | env/header JSON/timeout parsers |
| Presets | `presets.test.ts` | conflict detection, preset merge |
| Theme | `theme.test.ts` | token validation, overrides, plain mode |
| Skills/plugins | `skills-manage.test.ts`, `plugin-actions.test.ts` | backup-on-replace, CLI arg safety |
| Agents | `agents-io.test.ts` | definition validation |
| JSON highlight | `json-highlight.test.ts` | tokenizer |
| Performance | `perf.test.ts` | 1 MB config, 5,000 sessions, 20,000 events |
| Integration | `environment.test.ts` | fake OpenCode end-to-end environment |

`npm run verify` runs typecheck, all tests and the production build.

---

## 7. Next work

1. Run CI on Linux and Windows and fix platform findings.
2. Add UI snapshot tests across 40/80/120 columns.
3. Live persisted tool timeline and agent detail history.
4. Pricing-aware cost estimates, clearly separated from reported cost.
5. Optional provider connectivity probes that never trigger generation.
