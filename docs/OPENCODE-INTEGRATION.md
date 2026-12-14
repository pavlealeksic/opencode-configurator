# OpenCode Integration

**Status:** Verified against OpenCode **2.5.1** for the endpoints listed below; retry and TUI input interception remain unsupported.
**Requirements:** [PRD §23.2–23.3](./PRD.md#232-integration-layer) · [ARCH-03…08](./PRD.md#233-strict-api-verification-requirement)
**Related:** [ARCHITECTURE.md](./ARCHITECTURE.md) · [RUNTIME-MONITORING.md](./RUNTIME-MONITORING.md) · [COMPATIBILITY.md](./COMPATIBILITY.md)

This document defines **how we earn the right to call an OpenCode API**. It deliberately
contains almost no API facts, because a fact we have not inspected is a guess, and guesses in
an integration layer become production outages.

---

## 1. Principle

> Every OpenCode interaction is backed by one of: an inspected type definition, an inspected
> source path, official documentation for the exact version, or a passing proof-of-concept on
> that version. Anything else is labelled `Unverified` and cannot ship.

This is the operational form of [ARCH-04](./PRD.md#233-strict-api-verification-requirement)
and [ARCH-08](./PRD.md#233-strict-api-verification-requirement).

---

## 2. Candidate mechanisms (to be verified)

These are the *categories* of integration that may exist. None is confirmed for any version;
each is a row in the matrix below until proven.

| # | Mechanism | What it might give us | Verify by |
|---|---|---|---|
| M1 | **Configuration schema** | Authoritative key names/types for validation | Locate schema export / derive from types |
| M2 | **CLI** | Version, `config` inspection, diagnostics, launching | `--version`, `--help`, exit codes |
| M3 | **Client SDK** | Programmatic sessions, prompts, events | Inspect package types and methods |
| M4 | **Server / HTTP API** | Event stream, session state, control | Start server, probe endpoints, read spec |
| M5 | **Plugin API** | Hooks, tool interception, custom commands | Inspect plugin types and lifecycle |
| M6 | **Event subscription** | Live agent/session lifecycle | Subscribe in a PoC, record real payloads |
| M7 | **Auth store** | Provider credentials location/format | Inspect files **read-only**; never copy secrets |
| M8 | **File conventions** | Agents/commands/skills/MCP discovery dirs | Inspect docs + running install |

**Verified on 2.5.1:** M1 (schema), M2 (CLI), M4 (HTTP API), M6 (SSE events), M8 (file
conventions). M3/M5 are not used by the current implementation; M7 is never read (we use
`opencode auth list`, which returns names/methods only).

**Rules for this table:**
- M7 is read-only and observational. We may detect *presence/status*, never extract values
  ([PROV-08](./PRD.md#73-authentication)).
- M6 payloads are recorded verbatim (redacted) as fixtures; schema is inferred from reality,
  not from assumption.
- If two mechanisms expose overlapping data, we prefer the most stable/document-supported one
  and record the choice.

---

## 3. The verification protocol

Mandatory for every capability, no exceptions ([PRD §23.3](./PRD.md#233-strict-api-verification-requirement)).

### 3.1 Procedure

```text
1. Identify     which OpenCode version and install path are we targeting?
2. Document     find official docs for that exact version; record URL + date.
3. Types        locate installed .d.ts / type exports; record file + symbol.
4. Source       if docs/types are ambiguous, read the installed source; record path.
5. Exists?      confirm the symbol/endpoint/event actually exists at runtime.
6. Semantics    confirm signatures, payload shape, ordering, error behavior.
7. PoC          smallest program that calls it and prints a real result.
8. Record       fill a capability-matrix row with evidence links and PoC path.
9. Implement    only now write module code; keep the PoC as a compatibility test.
```

### 3.2 Evidence record

Each verified fact gets an entry:

```yaml
capability: sessions.list
mechanism: M4
version: "<exact semver>"
status: supported
evidence:
  docs: "<url @ access-date>"
  types: "<node_modules/.../index.d.ts#L120>"
  poc: "tests/compatibility/sessions-list.test.ts"
notes: "Returns paginated; empty array when no sessions."
```

If any field is missing, `status: unknown` and the UI renders "not verified for this version".

### 3.3 What "verified" is not

- ❌ Reading a blog post.
- ❌ An LLM recalling an API name.
- ❌ "It compiled" without a runtime call.
- ❌ A PoC on version X generalized to version Y.
- ❌ A V1 pattern applied to V2 ([ARCH-05](./PRD.md#233-strict-api-verification-requirement)).

---

## 4. Capability model

### 4.1 Capability set

```ts
type Capability =
  | "installation.detect"
  | "config.discover"
  | "config.schema"
  | "runtime.sessions"
  | "runtime.events"
  | "runtime.agent.hierarchy"
  | "runtime.agent.interrupt"
  | "runtime.agent.retry"
  | "runtime.tool.activity"
  | "runtime.usage"
  | "auth.status"
  | "mcp.connectivity"
  | "plugin.errors"
  | "input.intercept";          // Smart Interrupt relies on this

type Support = "supported" | "unsupported" | "unknown";

interface CapabilityReport {
  version: string;
  detectedAt: string;
  capabilities: Record<Capability, Support>;
  evidence: Partial<Record<Capability, EvidenceRef>>;
}
```

### 4.2 Probing strategy

- **Cheap probes first** (version, file existence) at startup.
- **Expensive probes** (server start, event subscription) only when the relevant screen opens,
  with caching per version in the local store.
- Probes never mutate user config or state.
- A failed probe yields `unknown`, not `unsupported` — the distinction matters for UX honesty:
  "we couldn't check" ≠ "this version can't do it".

### 4.3 Rendering unsupported/unknown

Every UI affordance bound to a capability must render one of:

| State | UI |
|---|---|
| supported | enabled action |
| unsupported | disabled + tooltip: "Not available in OpenCode <version> (verified)" |
| unknown | hidden or disabled + "Could not verify; run diagnostics" |

This is a hard rule tied to [SUB-01/02](./PRD.md#103-status) and the product's "no fake
functionality" promise.

---

## 5. Version detection

**Unverified (Q-02/Q-04).** Candidate order:

1. Ask the executable for its version (CLI).
2. Read package metadata of the running install if accessible.
3. Parse the reported version from a handshake with the runtime if one exists.

Requirements:

- Never *guess* a version from a path.
- Store the detected version alongside the capability report.
- If detection fails → `unknown` → config-only mode, clearly labelled.
- Handle non-semver version strings defensively (prerelease, git hashes).

```ts
interface InstallationInfo {
  executable?: string;
  version?: string;            // undefined = not detected
  versionSource?: "cli" | "package" | "handshake";
  configRoots: string[];
  detectedAt: string;
}
```

---

## 6. Runtime event integration

Design constraints from [SUB-06…08](./PRD.md#106-live-updates) and
[ARCH-12](./PRD.md#235-runtime-monitoring-services): efficient, resilient, no duplicates, no
unbounded buffers.

### 6.1 Pipeline

```text
source ──► normalize ──► dedupe ──► order ──► reduce ──► notify
           (adapter)     (eventId)  (seq/ts)  (model)   (coalesced)
```

### 6.2 Normalization

The adapter maps source events to a small internal vocabulary so the rest of the app never
depends on raw payloads:

```ts
type RuntimeEvent =
  | { kind: "session.started"; sessionId: string; at: string }
  | { kind: "session.ended"; sessionId: string; reason?: string; at: string }
  | { kind: "agent.started"; sessionId: string; agentId: string; parentId?: string; at: string }
  | { kind: "agent.status"; agentId: string; status: AgentStatus; at: string }
  | { kind: "agent.output"; agentId: string; chunk: string; at: string }
  | { kind: "agent.ended"; agentId: string; outcome: "completed"|"failed"|"interrupted"; at: string }
  | { kind: "tool.activity"; agentId: string; tool: string; phase: "start"|"end"; at: string }
  | { kind: "usage"; sessionId: string; agentId?: string; record: UsageRecord; at: string }
  | { kind: "unknown"; raw: unknown; at: string };
```

An unrecognized event becomes `unknown` and is **counted, not rendered as data** — this is how
we detect that a newer OpenCode emits events we don't understand.

### 6.3 Deduplication

- Dedupe on the strongest available identity: `(eventId)` → `(sessionId, seq)` → `(type+ts+hash)`.
- Bounded LRU of seen IDs (e.g. 10k).
- Duplicate events are dropped silently but counted in diagnostics.

### 6.4 Ordering and gaps

- Events may arrive out of order; order by `seq` when present, else by timestamp with a small
  reorder window.
- A detected gap (`seq` jump) sets `stale = true` on the affected session.
- Gaps trigger **snapshot resync**, not replay:
  ```
  gap detected → request snapshot → replace session state → clear stale → continue
  ```
- If no snapshot capability exists → mark the session `incomplete` and say so in the UI. Do not
  fabricate missing lifecycle steps.

### 6.5 Resilience

| Failure | Handling |
|---|---|
| Connection drops | Exponential backoff reconnect (250 ms → 30 s, jitter), status banner. |
| Repeated drops | Degrade to poll-with-backoff if polling is supported; else read-only "disconnected". |
| Process exits | Sessions marked `ended` if the runtime can confirm; otherwise `unknown` + banner. |
| Slow consumer | Bounded queue; drop `agent.output` chunks oldest-first (count them), never drop lifecycle events. |
| Event storm (100+ agents) | Batch per frame; virtualized rendering; output tail capped per agent. |
| Unknown event | Count; expose in diagnostics; never crash. |
| Malformed payload | Reject single event, log redacted, continue. |

### 6.6 Output handling

Live output can be enormous. Policy:

- Keep the last N bytes per agent in memory (e.g. 256 KB), configurable.
- Persist nothing by default; the activity history stores *events*, not streams.
- The output viewer requests the full log only on demand, if the runtime exposes it.

### 6.7 No polling by default

Polling is a fallback only, and only when events are unavailable. If we poll, we say so in the
UI ("live view unavailable — refreshing every 5s").

---

## 7. Proofs of concept required

Phase 0 must produce runnable PoCs (kept as compatibility tests). Each prints real data.

| PoC | Proves | Exit criterion |
|---|---|---|
| `poc-detect` | executable, version, config roots | prints non-empty structured result |
| `poc-config-read` | real config file discovered + parsed | preserves a comment on read |
| `poc-config-edit` | safe edit round-trip | one-line diff, backup restores |
| `poc-sessions` | session list/state | prints ≥1 real session |
| `poc-events` | subscribe + receive | captures start/status/end for one agent |
| `poc-hierarchy` | parent/child linkage | shows a real subagent under its parent |
| `poc-interrupt` | interrupt semantics | running task stops; app stays alive |
| `poc-mcp` | connection probe | reports reachable/unreachable |
| `poc-usage` | usage/cost fields | shows token counts with provenance |

If a PoC cannot be built, the capability is `unsupported` and the module ships a designed
empty state — not a mock.

---

## 7.1 Verified runtime surface (OpenCode 2.5.1)

The v2 HTTP API is discoverable at `GET /openapi.json` and callable through `opencode api`
(authentication stays inside OpenCode). Verified:

| Purpose | Endpoint | Response |
|---|---|---|
| Sessions | `GET /api/session` | `{ data: Session.Info[] }`, includes `parentID` |
| Active map | `GET /api/session/active` | `{ data: { [sessionID]: { type: "running" } } }` |
| Messages | `GET /api/session/{id}/message?limit&order` | `{ data: Session.Message.Info[] }` |
| Context | `GET /api/session/{id}/context` | message list |
| Interrupt | `POST /api/session/{id}/interrupt` | `{ interrupted: boolean }` |
| Switch model | `POST /api/session/{id}/model` | 204 |
| Switch agent | `POST /api/session/{id}/agent` | 204 |
| Live events | `GET /api/event` | SSE `data: {...}` frames |
| Agents | `GET /api/agent` | `{ data: Agent.Info[] }` |

Event types used for refresh filtering include `session.created`, `session.status`,
`session.execution.*`, `session.idle`, `session.agent.selected`, `session.model.selected`, and
`server.connected`. Token-level events are ignored to avoid render storms.

The app never invents status: active map → running, `outcome` → completed/failed/interrupted,
otherwise idle.

---

## 8. Integration adapter shape

```ts
interface OpenCodeAdapter {
  detect(): Promise<InstallationInfo>;
  capabilities(): Promise<CapabilityReport>;

  // Optional by capability; presence implies verified support.
  config?: ConfigSource;
  sessions?: SessionSource;
  events?: EventSource;
  control?: ControlSource;      // interrupt/retry
  auth?: AuthStatusSource;
  mcp?: McpProbeSource;
  usage?: UsageSource;
}

interface EventSource {
  subscribe(cb: (e: RuntimeEvent) => void): Unsubscribe;
  status(): "connected" | "reconnecting" | "disconnected";
}
```

The adapter is the **only** place raw payload shapes appear. Modules consume `RuntimeEvent`
and capability reports.

---

## 9. Failure modes that must be designed for

1. **OpenCode not installed** — app runs; dashboard says so; wizard offers install guidance
   (no auto-install).
2. **OpenCode installed but config dirs unknown** — manual override in Settings; diagnostics
   explain.
3. **Version newer than tested** — show "untested version" banner; allow config editing (safe),
   gate runtime features behind `unknown`.
4. **Version older than minimum** — read-only mode with clear message.
5. **Server/API unreachable** — config-only mode; runtime screens show disconnected state.
6. **Auth store unreadable** — provider status `unknown`; never prompt for secrets based on a
   failed read.
7. **Partial capability** (read but not control) — show data, disable controls with reason.
8. **Event schema drift** — unknown events counted; dashboard shows "partial data".

---

## 10. Anti-patterns

- Digging through OpenCode's internal state DB to infer agent hierarchy.
- Calling an undocumented endpoint because it "looks stable".
- Treating absence of an event as completion.
- Inferring parent/child from agent names ([PRD §10.2](./PRD.md#102-hierarchy)).
- Extracting credentials from auth files.
- Writing to OpenCode's own state database.
- Retrying a failed interrupt by killing the process.

---

## 11. Compatibility matrix location

The living matrix is in [COMPATIBILITY.md](./COMPATIBILITY.md). Rows are added only with
evidence per §3.2. The matrix is a release artifact
([COMP-01/02](./PRD.md#262-opencode-compatibility), [PKG-05](./PRD.md#27-packaging-and-distribution)).
