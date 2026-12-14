# Implementation Status

**Snapshot:** v0.1.0 · 2026-12-14 · OpenCode 2.5.1 verified on macOS · published to npm
**Related:** [ROADMAP.md](./ROADMAP.md) · [COMPATIBILITY.md](./COMPATIBILITY.md) · [TESTING.md](./TESTING.md)

This document answers one question honestly: **what actually works right now?**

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

Requires Node ≥ 20. No global install needed during development.

---

## 2. Feature status

| Area | Status | Notes |
|---|---|---|
| TUI shell / navigation / search / palette / help | **Working** | 18 sections, keyboard-first, small-terminal layout |
| Configuration discovery | **Working** | `debug config` sources + known files + project `.opencode`, `service.json` excluded |
| JSON/JSONC parsing | **Working** | `jsonc-parser` CST; comments/unknown keys preserved |
| Preview + diff + risk | **Working** | Every write is previewed; high-risk paths flagged |
| Backup before write | **Working** | content-addressed store, 0600, manifest |
| Atomic write + verify + rollback | **Working** | temp → fsync → rename; re-read validation; restore on failure |
| Drift detection | **Working** | apply aborts if the file changed after preview |
| History | **Working** | JSONL, redacted values |
| Raw editor | **Working** | In-TUI cursor editor, line numbers, validation, preview on save |
| Dashboard | **Working** | Real counts, health, recent changes |
| Providers | **Working** | list, add, edit, remove, default model; status is honest "not verified" |
| Models | **Working** | list, set default, assign to agent, add custom entry, remove custom |
| Agents | **Working** | list, create, edit override, delete, duplicate, assign model, export |
| MCP servers | **Working** | list, add local/remote, edit, toggle, duplicate, remove, status from OpenCode |
| Plugins | **Partial** | discovery, add/remove entry; enable/disable not exposed by a verified API |
| Skills | **Read-only** | discovery + instruction preview; never deletes |
| Commands | **Working** | create, edit, duplicate, delete, preview template |
| Permissions | **Working (array)** | add/edit/remove rules; legacy object read-only |
| Keybindings | **Working** | add/edit/remove, conflict detection; presets explained, not auto-applied |
| Themes | **Working** | set name/mode/reset; no hardcoded catalog |
| Profiles | **Working** | create snapshot, apply with per-file backup + rollback, export (redacted), import, delete |
| Backups | **Working** | list, manual, restore, history, export |
| Usage | **Working** | `opencode stats --json`, cost provenance labeled |
| Diagnostics | **Working** | parse/schema/env/model/MCP/plugin checks, health, export |
| Settings | **Working** | path, theme, start section, usage, retention, refresh |
| Smart Interrupt (own app) | **Working** | double Ctrl+C to exit; single press never discards |
| Smart Interrupt (OpenCode) | **Not built** | `input.intercept` unverified; UI states the limitation |
| Live sessions/events/hierarchy | **Not built** | no verified event API; flat session list only |
| Tool activity viewer | **Not built** | unverified |
| Cost calculation from pricing | **Not built** | only OpenCode-reported cost is shown |
| Repair assistant | **Not built** | diagnostics suggest, never auto-apply |
| Plugin install/update | **Not built** | delegated to `opencode plugin add/update` |

---

## 3. Safety guarantees now enforced

| Guarantee | Where | Test |
|---|---|---|
| No write without a preview token | `core/config/engine.ts` | `engine.test.ts` drift case |
| Backup before every write | engine | `engine.test.ts` |
| Exact-bytes restore | engine + backup store | `engine.test.ts` |
| Comments/unknown keys survive edits | parser | `engine.test.ts` |
| Malformed input is never written | engine | `engine.test.ts` |
| Secrets never reach history | `security/secrets.ts` | `secrets.test.ts` |
| Profile export scrubs secrets | `profiles/profiles.ts` | `profiles.test.ts` |
| `service.json` is never discovered | discovery | `environment.test.ts` |
| Capability honesty | capability report + UI gates | integration test |

---

## 4. Verified OpenCode surface

Only these are used:

- `opencode --version`
- `opencode debug paths`
- `opencode debug config`
- `opencode debug agents`
- `opencode models`
- `opencode mcp list`
- `opencode plugin list`
- `opencode session list`
- `opencode stats --json --all`
- Schemas at `opencode.ai/config.json` and `opencode.ai/v2/cli.json`

Everything else is written as an explicit `unknown`/disabled state. See
[COMPATIBILITY.md](./COMPATIBILITY.md#4-runtime-capability-matrix).

---

## 5. Known limitations

1. **No live runtime events.** Sessions are a snapshot from `session list`; no parent/child tree.
2. **No interrupt/retry controls.** Not verified; UI disables them with a reason.
3. **Provider connectivity testing** is not performed (no generation requests, no auth extraction).
4. **Plugin lifecycle** is limited to editing the config array.
5. **Skills are read-only** by design in this release.
6. **Permissions legacy object** shape is read-only; add/edit works on the v2 ruleset array.
7. **Large-file performance** is untested above ~1 MB.
8. **Linux/Windows** are implemented but not yet verified end-to-end.
9. **Auto-refresh** is off by default; `r` refreshes.
10. **No telemetry, no network calls** except fetching nothing at runtime — the app is fully local.

---

## 6. Test inventory

| Suite | File | Covers |
|---|---|---|
| Unit | `tests/unit/engine.test.ts` | parse, edit, preview, apply, drift, backup/restore, raw |
| Unit | `tests/unit/secrets.test.ts` | key detection, redaction, text masking |
| Unit | `tests/unit/profiles.test.ts` | create/list/export/import/apply |
| Integration | `tests/integration/environment.test.ts` | fake OpenCode: discovery, effective config, agents, MCP, usage, diagnostics |

`npm run verify` runs typecheck, all tests, and the production build.

---

## 7. Next work (in order)

1. Add Linux + Windows CI and terminal-key verification.
2. Verify `serve`/event APIs for live sessions, then hierarchy and interrupt — only then enable controls.
3. Add explicit symlink/read-only/large-file tests.
4. Add UI snapshot tests across widths.
5. Add provider endpoint/auth editing (schema-driven).
6. Add skill import/remove with explicit confirmation and directory-level backup.
