# Compatibility

**Status:** Verified against OpenCode **2.5.1** on macOS. Linux and Windows runtime verification pending.
**Requirements:** [PRD §26](./PRD.md#26-compatibility) · [COMP-01…04](./PRD.md#262-opencode-compatibility)
**Related:** [OPENCODE-INTEGRATION.md](./OPENCODE-INTEGRATION.md) · [TESTING.md](./TESTING.md) · [IMPLEMENTATION.md](./IMPLEMENTATION.md)

This file records what was **observed**, on which version, and how. A capability is `Verified`
only when the evidence column points to a command, schema, or test that was actually run.

---

## 1. Version support policy

| Tier | Meaning | Support |
|---|---|---|
| **Tested** | Integration suite + probes pass on this exact version. | Full |
| **Tested — config only** | Config discovery/edit/validate passes; runtime unverified. | Config supported; runtime gated |
| **Untested newer** | Newer than any tested version. | Config editing allowed with a warning; runtime `unknown` |
| **Untested older** | Older than the minimum. | Config editing allowed; runtime `unknown` |

- **Tested:** OpenCode **2.5.1**.
- **Minimum targeted:** 2.5.1. Earlier versions are untested; runtime features remain `unknown`.
- Every release names its tested versions ([COMP-02](./PRD.md#262-opencode-compatibility)).
- A version is never assumed compatible because a nearby version passed ([COMP-03](./PRD.md#262-opencode-compatibility)).

---

## 2. Tested OpenCode versions

| OpenCode | OS | Config | Runtime | Evidence |
|---|---|---|---|---|
| **2.5.1** | macOS (darwin), Node 26 | ✅ | ✅ sessions, hierarchy, SSE events, interrupt, usage | CLI + `/openapi.json` + `opencode api`; schemas fetched 2026-12-14 |
| any other | — | ⚠️ config-only | unknown | capability probe returns `unknown` |

Legend: ✅ verified · ⚠️ partial · ❌ unsupported · ⬜ unverified

Runtime is verified through `opencode api`: sessions, hierarchy, SSE events, session interrupt
and usage. Retry and TUI input interception are explicitly unsupported.

---

## 3. Configuration feature matrix

| Area | Capability | Status | Evidence / notes |
|---|---|---|---|
| Discovery | user scope | ✅ | `debug config` reports `~/.config/opencode/opencode.json[c]` and the `~/.opencode` directory |
| Discovery | project scope | ✅ | A cwd `opencode.json` and `.opencode/opencode.json` both appear in `debug config` |
| Discovery | precedence | ✅ (ordered sources) | Sources are returned in order; later documents win for display |
| Discovery | env-var indirection | ✅ | `{env:NAME}` and `${NAME}` detected and reported when unset |
| Parsing | JSON | ✅ | `jsonc-parser` strict-mode fixtures |
| Parsing | JSONC comments | ✅ | Round-trip fixture: comment survives a sibling edit |
| Parsing | unknown key preservation | ✅ | Fixture: `customUnknown` survives an agent edit |
| Parsing | duplicate keys | ✅ (warning) | Detected and reported; never auto-fixed |
| Providers | provider list | ✅ | `providers`/`provider` + model prefixes |
| Providers | env reference | ✅ | Stored as `env: [NAME]`; values never printed |
| Providers | custom endpoint | ✅ (schema) | Schema defines `options.baseURL` / provider settings; edited via raw editor |
| Models | model list | ✅ | `opencode models` (62 models on the test machine) |
| Models | default model | ✅ | Top-level `model` string |
| Models | aliases/variants | ✅ (schema) | Schema fields exist; UI exposes default + model entry creation |
| Models | fallbacks | ⬜ | Not verified; UI does not claim support |
| Agents | agent list | ✅ | `opencode debug agents` (merged built-ins) |
| Agents | custom agents | ✅ | `agents`/`agent` map; create/edit/delete/duplicate/export |
| Agents | per-agent model | ✅ | `agents.<name>.model` |
| Agents | permissions | ✅ (read) | `debug agents` returns effective permission rules |
| MCP | local command servers | ✅ | `mcp.servers` and legacy direct `mcp.<name>` both observed |
| MCP | remote HTTP servers | ✅ | `type: "remote"`, `url`, `headers` |
| MCP | status | ✅ | `opencode mcp list` |
| Plugins | discovery | ✅ | `opencode plugin list`; local and package sources |
| Skills | discovery | ✅ | `<config>/skills/*/SKILL.md`; project `.opencode/skills` |
| Commands | custom commands | ✅ | `commands`/`command` map; `template` required |
| Permissions | ruleset array | ✅ | v2 `permissions: [{action, resource, effect}]` |
| Permissions | legacy object | ✅ (read-only in UI) | `permission` object normalized for display |
| Keybindings | overrides | ✅ | `cli.json#keybinds` (e.g. `app.exit: "ctrl+d,<leader>q"`) |
| Keybindings | presets | ✅ | Preset actions chosen from the 2.5.1 `v2/cli.json` schema keys; gated on tested version |
| Themes | native theme | ✅ | `cli.json#theme` (string or `{name, mode}`) |
| Profiles | multi-file bundle | ✅ | Local snapshots; apply uses per-file backup + verification |

---

## 4. Runtime capability matrix

| Capability | Mechanism | Status | Evidence | Fallback |
|---|---|---|---|---|
| `installation.detect` | CLI | ✅ | `opencode --version` → `opencode v2.5.1` | manual path in Settings |
| `config.discover` | CLI + files | ✅ | `opencode debug config` ordered sources | filesystem conventions |
| `config.write` | own engine | ✅ | unit + integration tests | — |
| `config.schema` | HTTP schema | ✅ | `https://opencode.ai/config.json`, `https://opencode.ai/v2/cli.json` | targeted semantic checks |
| `runtime.sessions` | M4 | ✅ | `GET /api/session`, `GET /api/session/active` | `session list` fallback |
| `runtime.events` | M6 | ✅ | `GET /api/event` SSE frames (`server.connected`, `session.status`, …) | reconnect with backoff |
| `runtime.agent.hierarchy` | M4 | ✅ | `Session.Info.parentID` | flat list if absent |
| `runtime.agent.interrupt` | M4 | ✅ | `POST /api/session/{id}/interrupt` (session-scoped) | control disabled |
| `runtime.agent.retry` | — | ❌ | no endpoint in OpenAPI | button not offered |
| `runtime.tool.activity` | M6 | ✅ | `session.tool.*` events exist | totals only in UI |
| `runtime.usage` | CLI | ✅ | `opencode stats --json --all --models --cost --tools` | usage empty state |
| `auth.status` | CLI | ✅ | `opencode auth list` (names/methods only) | status `unknown` |
| `mcp.connectivity` | CLI | ✅ | `opencode mcp list` | "unverified" |
| `plugin.errors` | — | ⬜ | `plugin list` only | discovery only |
| `input.intercept` | — | ⬜ | not probed | Smart Interrupt explains limitation |

Mechanism IDs M1–M8 are defined in
[OPENCODE-INTEGRATION.md §2](./OPENCODE-INTEGRATION.md#2-candidate-mechanisms-to-be-verified).

---

## 5. TUI framework decision

**Closed (Q-01).** Chosen: **Ink 8 + React 19**, with `jsonc-parser` for config.

| Criterion | Result |
|---|---|
| Cross-platform keys | Verified on macOS terminals; Windows/Linux pending |
| Layout | Flexbox via Yoga; tested at 80×24 and 120×40 |
| Virtualized lists | Implemented by windowed slicing in `ui/browser.tsx` |
| Forms | Central input router in `ui/overlays.tsx`; select/boolean/text fields |
| Testability | Pure state machines and engines unit-tested; PTY smoke-tested |
| Bundle | ~211 KB single ESM file |

Rejected: `blessed` (maintenance/TS), custom renderer (cost). `OpenTUI` remains a candidate for a
future renderer if widget needs grow.

---

## 6. Fixture matrix for existing installations

| Fixture | Covers | Status |
|---|---|---|
| `clean-minimal` | no config present | ✅ unit/integration |
| `single-user-file` | one JSON file | ✅ integration |
| `multi-scope` | user + project + `.opencode` | ✅ integration (project discovery) |
| `jsonc-comments` | comments, trailing commas | ✅ unit |
| `unknown-fields` | keys newer than schema | ✅ unit |
| `malformed` | syntax error, no write | ✅ unit |
| `duplicate-keys` | conflicting duplicates | ✅ unit |
| `env-references` | `{env:…}` values, some unset | ✅ unit/diagnostics |
| `local-plugins` | plugin dirs | ✅ integration |
| `mcp-local-remote` | both transports | ✅ integration |
| `custom-agents` | agents with models | ✅ integration |
| `custom-skills` | nested skill dirs | ✅ discovery |
| `large-config` | performance | ⬜ |
| `crlf-bom` | Windows line endings + BOM | ✅ unit |
| `symlinked` | symlinked config | ⬜ |
| `read-only` | unwritable file/dir | ⚠️ engine returns a clean error; explicit test pending |
| `secret-file` | `service.json` excluded | ✅ integration |

---

## 7. Evidence appendix

Commands run on the development machine (2026-12-14):

```text
$ opencode --version
opencode v2.5.1

$ opencode debug paths
config  ~/.config/opencode
data    ~/.local/share/opencode
state   ~/.local/state/opencode
...

$ opencode debug config
[ document ~/.config/opencode/opencode.json (headers redacted as ***),
  document ~/.config/opencode/opencode.jsonc,
  directory ~/.config/opencode,
  directory ~/.opencode ]

$ opencode debug agents     # merged agents with effective permissions
$ opencode models           # 62 model ids
$ opencode mcp list         # ✓ 21st connected, ✓ dart connected
$ opencode plugin list      # local plugins
$ opencode session list     # top-level sessions
$ opencode stats --json --all --models --cost --tools
$ opencode auth list
$ opencode api GET /openapi.json
$ opencode api GET /api/session
$ opencode api GET /api/session/active
$ opencode api GET /api/session/<id>/message --param limit=20 --param order=desc
$ opencode api POST /api/session/<completed-id>/interrupt   # {"interrupted":false}
```

Schemas:

- `https://opencode.ai/config.json` — 79,194 bytes. Top-level keys include `agents`,
  `providers`, `permissions`, `plugins`, `commands`, `mcp`, `model`, `default_agent`, plus legacy
  `agent`/`provider`/`permission`/`plugin`.
- `https://opencode.ai/v2/cli.json` — 72,181 bytes. Keys include `theme`, `keybinds`, `plugins`.

Persistence detail: `~/.config/opencode/service.json` contains a secret and is **excluded** from
discovery by name. This is covered by an integration test.

---

## 8. Deprecation policy

- A deprecated capability stays readable for at least one minor release.
- Diagnostics and this page both show the deprecation with a replacement.
- Removal requires a major version and a changelog entry naming the OpenCode change that caused it.

---

## 9. Release compatibility statement (template)

```md
## Compatibility — vX.Y.Z

- Tested OpenCode: 2.5.1
- Minimum targeted: 2.5.1
- Config features: full for verified keys
- Runtime features: sessions, hierarchy, SSE events, interrupt, model/agent switch, usage
- Known limitations: no live events/hierarchy/interrupt
- Deprecated: none
```
