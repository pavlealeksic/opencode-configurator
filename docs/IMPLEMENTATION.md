# Implementation Status

**Snapshot:** v0.2.0 · 2026-12-14 · OpenCode 2.5.1 verified on macOS
**Related:** [ROADMAP.md](./ROADMAP.md) · [COMPATIBILITY.md](./COMPATIBILITY.md) · [TESTING.md](./TESTING.md)

What actually works, and what does not.

Legend: **Working** · **Read-only** · **Partial** · **Not built**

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
| TUI shell / navigation / search / palette / help | **Working** | 18 sections, keyboard-first, small-terminal layout |
| Configuration discovery | **Working** | `debug config` sources + known files + project `.opencode`; `service.json` excluded |
| JSON/JSONC parsing | **Working** | `jsonc-parser` CST; comments/unknown keys preserved |
| Preview + diff + risk | **Working** | Every write previewed; high-risk needs a second confirmation |
| Backup before write | **Working** | content-addressed store, 0600, retention + object GC |
| Atomic write + verify + rollback | **Working** | temp → fsync → rename; re-read validation; restore on failure |
| Drift detection | **Working** | apply aborts if the file changed after preview |
| History | **Working** | JSONL, redacted values |
| Raw editor | **Working** | In-TUI cursor editor, line numbers, validation, preview on save |
| Dashboard | **Working** | Real counts, running sessions, health, recent changes |
| Providers | **Working** | list, add, edit, remove, default model, package, auth status |
| Models | **Working** | list, default, assign to agent, custom entry add/remove |
| Agents | **Working** | create, edit override, delete, duplicate, model assignment, export |
| MCP servers | **Working** | add local/remote, edit, toggle, duplicate, remove, status |
| Plugins | **Working** | discovery, config entries, install/remove/update/check via CLI |
| Skills | **Working** | discovery, preview, folder import, remove-to-backup |
| Commands | **Working** | create, edit, duplicate, delete, preview |
| Permissions | **Working (array)** | add/edit/remove rules; legacy object read-only |
| Keybindings | **Working** | add/edit/remove, conflict detection |
| Themes | **Working** | set name/mode/reset; no catalog |
| Profiles | **Working** | snapshot, per-file diff, apply with rollback, redacted export, import |
| Backups | **Working** | list, manual, restore, history, export |
| Sessions & subagents | **Working** | live tree from `parentID`, real status, duration, tokens, cost |
| Live updates | **Working** | SSE via `GET /api/event`, reconnect, debounced refresh |
| Session controls | **Working** | interrupt, interrupt all, switch model, switch agent, latest output |
| Usage | **Working** | range filter, tokens, per-model breakdown, tool reliability, cost provenance |
| Diagnostics | **Working** | parse/schema/env/model/MCP/plugin checks, health, export |
| Settings | **Working** | path, theme, start section, usage range, retention, refresh |
| Smart Interrupt (own app) | **Working** | double Ctrl+C to exit; single press never discards |
| Smart Interrupt (OpenCode TUI) | **Not built** | `input.intercept` unverified; UI states the limitation |
| Tool activity viewer | **Partial** | events available; UI shows tool totals/usage, not a live tool stream |
| Agent retry | **Not built** | no verified endpoint; button not offered |
| Cost from pricing | **Not built** | only OpenCode-reported cost is shown |
| Repair assistant | **Not built** | diagnostics suggest, never auto-apply |
| First-run wizard | **Partial** | setup review + import-safe backup, not a full step-by-step writer |

---

## 3. Safety guarantees now enforced

| Guarantee | Where | Test |
|---|---|---|
| No write without a preview token | `core/config/engine.ts` | `engine.test.ts` drift case |
| Backup before every write | engine | `engine.test.ts` |
| Exact-bytes restore | engine + backup store | `engine.test.ts`, `backup.test.ts` |
| Comments/unknown keys survive edits | parser | `engine.test.ts` |
| BOM/CRLF survive edits | parser/engine | `engine.test.ts` |
| Malformed input is never written | engine | `engine.test.ts` |
| Secrets never reach history | `security/secrets.ts` | `secrets.test.ts` |
| Profile export scrubs secrets | `profiles/profiles.ts` | `profiles.test.ts` |
| `service.json` is never discovered | discovery | `environment.test.ts` |
| Runtime never invents status | session mapping | `runtime.test.ts` |
| Plugin commands reject flag injection | plugin actions | `plugin-actions.test.ts` |
| Skill removal is a move to backup | skill management | `skills-manage.test.ts` |

---

## 4. Verified OpenCode surface

CLI:

- `opencode --version`, `debug paths`, `debug config`, `debug agents`, `models`, `mcp list`, `plugin list`, `plugin add|remove|check|update`, `auth list`, `stats --json`, `session list`

HTTP API (through `opencode api`, auth handled by OpenCode):

- `GET /openapi.json`
- `GET /api/session`, `GET /api/session/active`
- `GET /api/session/{id}/message`, `GET /api/session/{id}/context`
- `POST /api/session/{id}/interrupt`
- `POST /api/session/{id}/model`, `POST /api/session/{id}/agent`
- `GET /api/event` (SSE)

`POST /api/session/{id}/interrupt` was exercised against a completed session (`{"interrupted":false}`) to verify the contract without stopping work. See [COMPATIBILITY.md](./COMPATIBILITY.md#4-runtime-capability-matrix).

---

## 5. Known limitations

1. **No per-agent interrupt.** OpenCode exposes session-scoped interrupt only.
2. **No retry endpoint**, so no retry control.
3. **Smart Interrupt inside OpenCode's TUI** remains unverified; session interrupt is separate.
4. **Provider connectivity testing** is not performed (no generation requests, no auth extraction).
5. **Legacy object permissions** are read-only; add/edit works on the v2 ruleset array.
6. **Tool activity** is summarized; there is no live tool-call stream view yet.
7. **Large-file performance** is untested above ~1 MB.
8. **Linux/Windows** are implemented but not verified end-to-end.
9. **UI snapshot tests** are not present; PTY smoke tests cover rendering and key flows.
10. **No telemetry, no network calls** except user-initiated OpenCode/RPC commands.

---

## 6. Test inventory

| Suite | File | Covers |
|---|---|---|
| Unit | `tests/unit/engine.test.ts` | parse, edit, preview, apply, drift, backup/restore, raw, BOM/CRLF |
| Unit | `tests/unit/secrets.test.ts` | key detection, redaction, text masking |
| Unit | `tests/unit/profiles.test.ts` | create/list/export/import/apply |
| Unit | `tests/unit/backup.test.ts` | dedupe, retention, object GC, named snapshots |
| Unit | `tests/unit/runtime.test.ts` | status mapping, durations, hierarchy, output extraction, event filter |
| Unit | `tests/unit/api.test.ts` | sessions, active, messages, interrupt, model/agent switch |
| Unit | `tests/unit/skills-manage.test.ts` | import, backup-on-replace, remove-to-backup, path guard |
| Unit | `tests/unit/plugin-actions.test.ts` | CLI argument arrays, redaction, spec validation |
| Integration | `tests/integration/environment.test.ts` | fake OpenCode: discovery, config, API sessions, auth, usage models, diagnostics |

47 tests. `npm run verify` runs typecheck, all tests and the production build.

---

## 7. Next work

1. Linux + Windows CI and terminal-key verification.
2. Live tool-call stream and agent detail timeline from `session.tool.*` events.
3. Provider endpoint editing only where the schema defines it; keep raw editor for the rest.
4. UI snapshot tests across 40/80/120 columns.
5. Optional first-run wizard that writes through the same preview/backup pipeline.
