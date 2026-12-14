# Security Policy

## Guarantees

- **No telemetry, no uploads.** The app works entirely locally. It does not send configuration,
  usage or diagnostics anywhere.
- **No credential extraction.** The Configurator never reads OpenCode's auth store to copy
  credentials, and never prints secret values.
- **Masked secrets.** Values under secret-like keys are replaced with `••••` in history,
  diagnostics exports and exported profiles.
- **Protected files.** `service.json` (which contains a secret) is excluded from discovery.
- **Protected state.** Backups, history, profiles and settings are written with `0600`, and their
  directories with `0700`.
- **No shell execution.** OpenCode and config tools are invoked as argument arrays, not through a
  shell. The Configurator does not launch MCP server commands on its own.

## Reporting a vulnerability

Do not open a public issue. Use the repository's private security advisory channel once enabled.

Include:

- affected version and OS
- reproduction steps
- impact (secret exposure, config corruption, arbitrary execution)
- any suggested mitigation

Target response: 72 hours to acknowledge, 30 days to a fix or documented mitigation for high
severity.

## Scope

In scope: the Configurator's own code, its config engine, backups, exports and diagnostics.

Out of scope: a machine already compromised by a local attacker with the user's privileges; a
malicious OpenCode installation itself (we surface behavior, we do not sandbox it).

Full design: [docs/SECURITY.md](docs/SECURITY.md).
