# Configuration Engine

**Status:** Implemented. Parser: `jsonc-parser` (Q-03 closed).
**Requirements:** [PRD §5](./PRD.md#5-configuration-management-engine) · [ARCH-01…11](./PRD.md#234-config-engine-services)
**Related:** [ARCHITECTURE.md](./ARCHITECTURE.md) · [SECURITY.md](./SECURITY.md) · [TESTING.md](./TESTING.md)

The configuration engine is the product's foundation. Everything else — providers, models,
agents, MCP, profiles, diagnostics — is a typed view over it. If this layer is not
trustworthy, nothing above it is.

The engine's promise:

> **A change either lands exactly as previewed, or the filesystem is byte-identical to before.**

---

## 1. Non-negotiable invariants

| ID | Invariant |
|---|---|
| INV-1 | The engine never writes without a preview the user saw (bound by `previewToken`). |
| INV-2 | No write without a restorable backup unless the user explicitly disabled backups. |
| INV-3 | Writes are atomic: a crash mid-write leaves either the old file or the new file, never a partial. |
| INV-4 | Unknown keys, comments, ordering and formatting survive an unrelated edit. |
| INV-5 | Malformed input is never "fixed" silently. |
| INV-6 | Secrets are never written to history, logs, diffs or backups in cleartext. |
| INV-7 | The engine never invents defaults and writes them to disk just to "normalize". |
| INV-8 | A file edited externally between preview and apply causes an abort, not a clobber. |
| INV-9 | Precedence is resolved for *reading*; writes target exactly one scope file. |
| INV-10 | Validation failure blocks apply (with an explicit, logged override only for raw-editor saves). |

INV-7 deserves emphasis: a config tool that rewrites a user's file to add defaults it inferred
is indistinguishable from corruption. Reads apply defaults in memory; disk changes only what
the user asked to change.

---

## 2. Discovery

### 2.1 Scopes

OpenCode is assumed to support multiple scopes; the exact set is **Unverified (Q-02)**.
The engine models this abstractly:

```ts
type Scope = "user" | "project" | "local" | "env" | "managed";

interface ConfigLocation {
  path: string;
  scope: Scope;
  format: "json" | "jsonc";
  precedence: number;      // higher wins
  writable: boolean;
  exists: boolean;
  symlinkTarget?: string;
}
```

| Scope | Typical intent | Verified path (OpenCode 2.5.1) |
|---|---|---|
| user | Global settings | `~/.config/opencode/opencode.json[c]`, `cli.json`, `tui.json` |
| project | Committed team settings | `<repo>/opencode.json[c]`, `<repo>/.opencode/opencode.json[c]` |
| local | Personal overrides | not verified; no separate local file observed |
| env | Pointers via env var | `{env:NAME}` / `${NAME}` values are resolved for display |
| managed | Read-only system policy | none observed |

Discovery must:

1. Resolve the OpenCode executable and ask it (or its docs/types) for its config roots rather
   than hardcoding.
2. Walk each root for every supported filename/extension listed by the installed version.
3. Detect symlinks (record, do not silently follow into writes).
4. Detect encodings/BOM and preserve them.
5. Report read-only, missing and permission-denied files as states, not exceptions.
6. Never scan outside OpenCode's documented roots.

### 2.2 Precedence

Precedence is computed for the **resolved** view only. Rules to verify:

- Within a scope, later/more specific files override earlier ones.
- Project overrides user; local overrides project.
- Arrays merge or replace per OpenCode's documented semantics — **do not guess**; verify per
  key.
- `null`/special values may mean "unset" — verify.

The resolved view is annotated with **provenance**, so the UI and diagnostics can answer
"where does this value come from?":

```ts
interface Provenance {
  path: string[];          // config path
  value: unknown;
  source: { file: string; line: number; column: number };
  shadowedBy?: { file: string; line: number };
}
```

Provenance powers the "Effective configuration" view in Diagnostics and prevents the classic
bug where a user edits the user file and wonders why nothing changed.

### 2.3 Environment references

Values may contain `${VAR}`-style references. The engine:

- Reads them for the resolved view **without persisting** expanded values.
- Reports `missing env var` as a validation warning (DIAG) with the variable name only.
- Never writes an expanded secret back into a file ([CFG-05](./PRD.md#51-discovery), [SEC-02](./PRD.md#25-security-and-privacy)).

---

## 3. Parsing and the document model

### 3.1 Format choice

JSONC preservation is the hard part. A `JSON.parse` → `JSON.stringify` round trip destroys
comments, key order and formatting, violating INV-4.

**Recommended:** a concrete-syntax-tree (CST) / editing parser that returns node ranges and
applies minimal text edits.

| Option | Comments | Unknown keys | Formatting preserved | Notes |
|---|---|---|---|---|
| `jsonc-parser` (VS Code) | ✅ | ✅ | ✅ via `applyEdits` | Best fit; battle-tested; computes minimal edits |
| `comment-json` | ⚠️ parsed | ✅ | ❌ (reserialized) | Loses formatting; reject for edits |
| `jsonc-eslint-parser` | ✅ | ✅ | n/a | Lint-oriented; ranges usable, no edit API |
| Hand-rolled | — | — | — | Too risky; reject |

**Decision:** `jsonc-parser` for read + edit, subject to a Phase 0 spike proving:
comments survive, unknown keys survive, CRLF/BOM survive, and a single-key edit produces a
one-line text diff. If it fails, the fallback is a fork with a documented diff.

### 3.2 Document model

```ts
interface ConfigNode {
  type: "object" | "array" | "string" | "number" | "boolean" | "null";
  offset: number;    // start in raw
  length: number;
  children?: Map<string | number, ConfigNode>;
  comments?: CommentRange[];
}
```

- `raw` is kept verbatim for diffing and for unmodified regions.
- Edits are expressed as `(offset, length, text)` and applied to a copy of `raw`.
- After editing, the result is **re-parsed** and structurally compared to the intended value —
  this catches an edit that produced valid-but-wrong JSON.

### 3.3 Parse errors

`jsonc-parser` returns recoverable errors with offsets. On error:

- The file is marked `malformed`; visual modules that depend on it disable editing.
- The raw editor remains available (to fix it) with error markers.
- Diagnostics lists file/line/column and the parser's message ([CFG-13/14](./PRD.md#52-parsing)).
- No automatic repair. Ever.

---

## 4. The edit pipeline

Every change — from any module, any screen — executes this exact sequence. There is no bypass
except the raw editor's explicit "save invalid content" path, which is separately confirmed.

```text
 ┌──────────────────────────────────────────────────────────────┐
 │ 1. READ      re-read file, hash it, detect external drift     │
 │ 2. SCOPE     choose exactly one target file/scope             │
 │ 3. PARSE     build CST; abort if malformed                    │
 │ 4. VALIDATE  schema + semantic checks on the *proposed* value │
 │ 5. PREVIEW   produce diff + previewToken; return to caller    │
 └──────────────────────────────────────────────────────────────┘
                         (user confirms)
 ┌──────────────────────────────────────────────────────────────┐
 │ 6. APPLY     re-check hash; atomic write; re-parse; re-verify │
 │ 7. BACKUP    already taken *before* write (step 6a)           │
 │ 8. HISTORY   append redacted entry                            │
 │ 9. REPORT    Result<Applied | Failed{...}>                    │
 └──────────────────────────────────────────────────────────────┘
```

### 4.1 Step detail

**1. Read.** Read bytes, compute SHA-256, record `mtime`. If the file is absent, treat as empty
object for creation *only if the target scope legitimately allows creation*.

**2. Scope.** A change names its target `ConfigLocation`. The engine refuses a change that
implicitly "would be cleaner" in another scope. Profile operations are the only exception and
they operate on explicit file sets.

**3. Parse.** On failure, return `CONFIG_PARSE_ERROR` with location. Do not continue.

**4. Validate.** Two layers:
- **Schema:** required types, enums, ranges, unknown-key policy per key.
- **Semantic:** model exists (if verifiable), agent references valid model, MCP command
  non-empty, no duplicate names, etc.

Unknown keys are *warnings*, not errors — OpenCode may support keys newer than our schema
([CFG-11](./PRD.md#52-parsing)).

**5. Preview.** The diff is structural *and* textual:

```ts
interface ConfigDiff {
  location: ConfigLocation;
  hunks: DiffHunk[];            // line-level, for the editor pane
  summary: ChangeSummary[];     // "agent.build.model: opus → sonnet"
  risk: "low" | "medium" | "high";
  token: string;                // hash(fileHash + change + engineVersion)
}
```

`risk` drives confirmation strength:
- low → single confirm
- medium → confirm + "what this affects" text
- high → type-to-confirm (permissions weakening, delete agent, remove provider)

**6. Apply.**
- **6a Backup** (before touching the file): content-addressed snapshot + manifest entry.
- **6b Drift check:** re-hash. Mismatch → `CONFIG_DRIFT_ERROR`, re-run preview, never clobber.
- **6c Write:** serialize edited text, write to a temp file in the same directory, `fsync`,
  then atomic `rename` over the target. Preserve mode; preserve BOM; preserve line endings.
- **6d Verify:** re-read, hash, re-parse, re-validate. If any step fails → restore backup and
  return `APPLY_ROLLED_BACK`.

**7. Backup** is *not* re-taken here; it was 6a. The numbering in the PRD's narrative maps to
"backup happens as part of apply, before the write" — the invariant (INV-2) is what matters.

**8. History** records the change with secrets redacted (`Secrets.redact`) and links
`backupId`.

**9. Report** returns a typed result the UI renders as a toast + optional "view diff".

### 4.2 Result type

```ts
type ApplyResult =
  | { ok: true; file: string; backupId: string; historyId: number }
  | { ok: false; code: ApplyErrorCode; message: string; rolledBack: boolean;
      file: string; details?: unknown };

type ApplyErrorCode =
  | "CONFIG_PARSE_ERROR" | "CONFIG_VALIDATION_ERROR" | "CONFIG_DRIFT_ERROR"
  | "CONFIG_PERMISSION_ERROR" | "CONFIG_WRITE_ERROR" | "CONFIG_VERIFY_ERROR"
  | "CONFIG_BACKUP_ERROR";
```

`CONFIG_BACKUP_ERROR` blocks the write unless the user configured `backups: false`. A failed
backup must never be followed by a successful write (INV-2).

### 4.3 Atomic write per platform

| Platform | Approach | Notes |
|---|---|---|
| POSIX | `write tmp` → `fsync(tmp)` → `fsync(dir)` → `rename` | `rename` is atomic on same filesystem. |
| Windows | `write tmp` → `MoveFileEx` with `MOVEFILE_REPLACE_EXISTING` | `rename` over an open file can fail (AV/indexer). Retry with backoff, then surface a clear error. |

Do not "fall back" to truncate-and-write on failure — that is the corruption the engine exists
to prevent.

### 4.4 Concurrency

- One in-process mutex per file path.
- External edits detected by hash (INV-8).
- If the file is locked (Windows) or read-only, fail with a precise message; never force.
- The app does not watch files in MVP; a manual refresh + drift detection covers it.
  (Live watch is a later enhancement with debounce.)

---

## 5. Backup and restore

### 5.1 Layout

```text
<backupRoot>/
├── manifest.json
└── objects/<sha256>          # raw file bytes, deduplicated
```

```ts
interface BackupEntry {
  id: string;
  ts: string;
  reason: "auto" | "manual" | "profile" | "restore";
  label?: string;              // named snapshots
  files: Array<{
    originalPath: string;
    scope: Scope;
    objectHash: string;        // sha256 of bytes
    bytes: number;
    redacted?: boolean;        // true if secrets were scrubbed before storage
  }>;
}
```

Content addressing means repeated backups of an unchanged file cost nothing and snapshots are
cheap to compare.

### 5.2 Secret handling in backups

Backups contain real config, which may reference secrets. Policy
([SEC-11](./PRD.md#25-security-and-privacy)):

- Backups are stored with `0600` (POSIX) and a restrictive ACL (Windows).
- Backups are **local only**, inside the configured backup root; never in the repo by default.
- **Export** (shareable) mode scrubs values that look like secrets, replacing them with
  `"${REDACTED}"`, and marks the entry `redacted: true`.
- Restoring a redacted export warns that secret values must be re-entered.

### 5.3 Restore

```text
choose backup → show diff (current vs backup) → confirm
  → backup current state (so restore is itself reversible)
  → atomic write each file → verify → history entry "restore"
```

Restore is a normal apply under the hood, so it inherits atomicity and drift protection.

### 5.4 Retention

- Default: keep the last 50 auto backups, plus all named snapshots, for 90 days.
- Pruning never deletes objects referenced by a kept entry.
- `backups: false` is allowed but triggers a persistent warning in Settings and Diagnostics.

---

## 6. History

- Append-only; never edited.
- Records: timestamp, file, scope, path, operation, old/new (redacted), result, backup id.
- Values are stored as JSON, but **secret-like keys are replaced** before storage:
  keys matching `/key|token|secret|password|credential|auth/i`, plus values matching known
  secret shapes.
- History is local; export is opt-in and redacted.
- The UI shows an effective "what changed and when" timeline per file and globally.

Redaction is *defense in depth*, not a license to store secrets: providers/auth values should
ideally never pass through a write path that includes plaintext secrets at all — the engine
prefers references (`env:VAR`) over literal values ([CONFIGURATION-ENGINE.md §7](#7-secrets-and-references)).

---

## 7. Secrets and references

The engine distinguishes **values** from **references**:

```ts
type SecretRef = { kind: "env"; name: string } | { kind: "opencode-auth"; id: string };
```

- Modules that accept credentials convert input to a `SecretRef` where the platform allows.
- If a literal must be written (provider requires inline), the engine:
  1. warns,
  2. excludes it from history/diff body in preview (shows `••••`),
  3. marks the file as secret-bearing for backup export policy.
- The UI renders `SecretRef` as `env:OPENAI_API_KEY`, never resolved.

---

## 8. Raw editor

Shares the same document model ([CFG-25](./PRD.md#54-raw-configuration-editor)):

```text
open raw editor
  → load raw + parse status
  → edit text (line numbers, search, optional highlighting)
  → live validate (debounced)
  → save:
       valid   → standard apply pipeline (preview shows your own diff)
       invalid → blocked; "Save anyway" requires type-to-confirm + explicit
                 acknowledgement that OpenCode may fail to load it
```

The raw editor is the escape hatch, not a bypass: it still creates a backup and history entry.

---

## 9. Migration and forward compatibility

`ConfigMigration` handles *our* schema understanding, not the user's file format:

- A `schemaVersion` maps to a validator. Unknown keys are preserved and warned.
- If a file uses keys newer than our schema, editing unrelated keys is still allowed; editing
  *near* unknown keys is allowed but the preview flags "unrecognized structure in this
  section".
- If OpenCode exposes a documented migration, we surface it as a suggested repair
  (DIAG-02), never auto-run.
- We never rewrite a file to a "newer format" on our own initiative
  ([PRD §2.3](./PRD.md#23-non-goals), [ARCH-15](./PRD.md#236-persistence)).

---

## 10. Edge-case matrix

| Case | Behavior |
|---|---|
| File missing but scope allows creation | Create with minimal object; backup records "absent". |
| File missing in read-only scope | Error `CONFIG_PERMISSION_ERROR`; suggest correct scope. |
| Malformed JSON | Read-only; raw editor can fix; diagnostics reports location. |
| Duplicate keys in JSON | Parser reports; engine treats last-wins for read but **flags** it; no auto-fix. |
| BOM present | Preserve BOM on write. |
| CRLF file | Preserve line endings on write. |
| Tabs vs spaces | Preserve existing indentation style; new nested content inherits nearest. |
| Trailing newline | Preserve presence/absence. |
| Symlinked config | Read through; write to the symlink target; warn in diagnostics. |
| Read-only file / directory | Fail before attempting; no partial writes. |
| File changed between preview and apply | Abort, re-preview (`CONFIG_DRIFT_ERROR`). |
| Disk full during write | Temp write fails or rename fails; original untouched. |
| Backup root unavailable | Block write with `CONFIG_BACKUP_ERROR`. |
| Extremely large file (>5 MB) | Warn; raw editor still opens; virtualized. |
| Non-UTF-8 encoding | Detect, read for display; refuse to write without explicit conversion confirmation. |
| JSONC comment on the edited line | `jsonc-parser` preserves it; verify in fixture tests. |
| Array edit | Respect merge-vs-replace semantics verified in Phase 0; never reorder. |
| Concurrent module edits | Per-file mutex serializes; second gets fresh preview. |

---

## 11. Validation model

```ts
interface Issue {
  severity: "error" | "warning" | "info";
  code: string;
  path: string[];
  file: string;
  range?: { line: number; column: number };
  message: string;
  why: string;                    // why it matters (DIAG-01)
  fix?: { label: string; autoApplicable: boolean };
}
```

Validation runs on: open, preview, apply, raw-save and the diagnostics sweep. Results are
cached by `(fileHash, schemaVersion)`.

Severity policy:
- Unknown key → `warning` (may be newer than our schema).
- Wrong type / invalid enum → `error`.
- Dangling reference (model not found) → `warning` if lookup is best-effort, `error` if the
  reference source is authoritative.
- Missing env var → `warning`.

---

## 12. Public API surface

The engine exports exactly this to modules — nothing else:

```ts
interface ConfigEngine {
  discover(): Promise<ConfigLocation[]>;
  load(loc: ConfigLocation): Promise<Result<ConfigDocument, AppError>>;
  effective(): Promise<Result<ResolvedConfig, AppError>>;
  provenance(path: string[]): Promise<Result<Provenance, AppError>>;
  validate(doc: ConfigDocument): ValidationReport;
  preview(change: ConfigChange): Promise<Result<ConfigDiff, AppError>>;
  apply(change: ConfigChange, opts: ApplyOptions): Promise<ApplyResult>;
  backups: BackupService;
  history: HistoryService;
}
```

No module gets a `fs` handle, a path-building helper, or a "write JSON" utility. That is the
enforcement point for [ARCH-02](./PRD.md#231-separation).

---

## 13. Tests that must exist for this layer

The engine is only trustworthy if these hold (details in [TESTING.md](./TESTING.md)):

1. **Round-trip:** parse → no-op apply → bytes identical (incl. comments, BOM, CRLF).
2. **Minimal diff:** single-key change alters exactly one line.
3. **Unknown key survival:** unknown nested keys preserved through edits to siblings.
4. **Comment survival:** comments adjacent to edited keys preserved.
5. **Malformed input:** no write ever occurs.
6. **Drift:** external edit between preview/apply aborts.
7. **Atomicity:** simulated crash (kill between write and rename) leaves original intact.
8. **Backup/restore:** restore yields byte-identical original.
9. **Redaction:** secrets never appear in history/manifest/export fixtures.
10. **Precedence:** resolved view and provenance match the fixture matrix.
11. **Permissions:** read-only and locked files fail cleanly.
12. **Cross-platform:** path/encoding/line-ending cases pass on macOS, Linux, Windows CI.

Each test is tagged with the requirement IDs it proves, so traceability stays honest.
