# Architecture

The full architecture, dependency rules and service contracts live in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). This file is the short form.

## Layers

```
ui/        screens, components, overlays, raw editor
app/       environment loading, services, navigation, shell
modules/   one screen per domain (providers, agents, mcp, …)
core/      config engine, OpenCode probes, security, diagnostics, persistence
```

## Enforced rules

1. `ui/` never writes files and never talks to OpenCode.
2. Modules never import other modules.
3. **`core/config` is the only writer of OpenCode configuration.**
4. **`core/opencode` is the only caller of OpenCode.**
5. `core/` never imports `ui/`, `app/` or `modules/`.
6. Every capability is gated by a capability report; unsupported means disabled with a reason.

## Configuration pipeline

```
read → scope → parse → validate → preview(diff,risk)
     → backup → atomic write → re-read/verify → history
     → failure ⇒ restore exact previous bytes
```

## Persistence

| Data | Location |
|---|---|
| OpenCode config | user's own files (single source of truth) |
| App settings | OS app-data dir / `settings.json` |
| Backups | content-addressed objects + manifest (`0600`) |
| History | `history.jsonl` (redacted) |
| Profiles | `profiles/<id>.json` |

No second configuration format is introduced.

## Technology

- TypeScript strict, ESM, Node ≥ 20
- Ink 8 + React 19 for the TUI
- `jsonc-parser` for comment-preserving edits
- `diff` for previews
- tsup for the single-file ESM build
- Vitest for unit and integration tests
