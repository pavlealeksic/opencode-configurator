# Changelog

All notable changes to OpenCode Configurator are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/) and semantic versioning.

## [0.2.1] — 2026-12-14

### Fixed

- Backup exports now redact secrets before writing the JSON file.
- "Interrupt all" is scoped to running sessions in the current project.
- Raw editor refuses to save an empty configuration.
- Documentation made consistent with the verified runtime surface.

## [0.2.0] — 2026-12-14

### Added

- Live sessions and subagents from the verified v2 API:
  - real hierarchy from `Session.Info.parentID`
  - active status from `GET /api/session/active`
  - durations, tokens, cost, agent, model and working directory
  - latest assistant output, session interrupt and interrupt-all
  - switch session model and switch session agent
- SSE live updates via `GET /api/event`, with reconnect/backoff and debounced refresh.
- Plugin lifecycle: install, remove, check and update through `opencode plugin …`.
- Skill lifecycle: folder import and remove-to-backup; existing skills are backed up, never silently overwritten.
- Usage: date-range filter, per-model breakdown, active days/streak.
- Provider auth status from `opencode auth list` and provider package editing.
- Per-file profile diff viewer with apply-all confirmation and rollback.

### Changed

- Runtime capability matrix is now verified: sessions, hierarchy, events, interrupt and usage.
- Capability notes and docs updated with the `/openapi.json` evidence.

### Fixed

- Interrupt requests are never sent to a session OpenCode does not report as running.
- Session silence is never treated as completion.

## [0.1.0] — 2026-12-14

First working implementation, verified against OpenCode 2.5.1 on macOS. Published to npm as `0.1.0`.

### Added

- Terminal UI with 18 sections, keyboard navigation, global search, command palette, help.
- Configuration engine:
  - discovery from `opencode debug config` plus known files, project `.opencode`
  - JSONC parsing with comment/unknown-key/BOM/CRLF preservation
  - preview with diff and risk classification
  - content-addressed backups, atomic writes, verification and rollback
  - drift detection and redacted history
- In-TUI raw JSON/JSONC editor with line numbers, validation and diff preview.
- Providers: list, add, edit, remove, default model.
- Models: list, default, assign to agent, custom entry add/remove.
- Agents: create, edit overrides, delete, duplicate, model assignment, export.
- MCP: add local/remote, edit, enable/disable, duplicate, remove, status.
- Plugins: discovery, config entry add/remove, source inspection.
- Skills: discovery and instruction preview.
- Commands: create, edit, duplicate, delete, preview.
- Permissions: ruleset add/edit/remove with high-risk confirmation.
- Keybindings: add/edit/remove, conflict detection.
- Themes: set name/mode, reset.
- Profiles: snapshot, apply with rollback, redacted export, import, delete.
- Backups: automatic, manual, restore, history, export.
- Usage: tokens, cost provenance, tool reliability.
- Diagnostics: parse/schema/env/model/MCP/plugin checks, health report, JSON export.
- Settings: OpenCode path, theme, default section, usage, retention, refresh.
- Headless CLI: `--doctor`, `--backup`, `--version`, `--help`.
- Double Ctrl+C exit behavior; a single press never quits.
- Tests: engine safety, secret redaction, profiles, fake-OpenCode environment integration.

### Security

- `service.json` is excluded from discovery by name and covered by a test.
- Secrets are masked in history, diagnostics export and exported profiles.
- Backups and app state are written with `0600` / `0700` permissions.

### Known limitations

- No verified runtime events, agent hierarchy, interrupt or retry.
- No plugin install/update, skill removal, or repair assistant.
- Linux and Windows are untested end-to-end.
