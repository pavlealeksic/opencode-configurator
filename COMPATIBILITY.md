# Compatibility

Full evidence and matrices: [docs/COMPATIBILITY.md](docs/COMPATIBILITY.md).

## Tested

| OpenCode | OS | Config | Runtime |
|---|---|---|---|
| 2.5.1 | macOS | ✅ | ⚠️ sessions, usage, MCP status |

Linux and Windows are implemented but not yet verified end-to-end.

## Verified integration points (2.5.1)

`--version`, `debug paths`, `debug config`, `debug agents`, `models`, `mcp list`,
`plugin list`, `session list`, `stats --json`, and the published `config.json` / `v2/cli.json`
schemas.

## Not verified

Live events, subagent hierarchy, per-agent interrupt/retry, tool activity, provider auth status,
plugin load errors, input interception. These are disabled in the UI with an explicit reason.

## Policy

- A feature is never assumed to work across versions.
- Untested versions get config editing with a warning; runtime stays `unknown`.
- Every release records its tested versions.
