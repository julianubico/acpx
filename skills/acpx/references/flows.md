# acpx flows reference

Flows are the primary orchestration surface for repeatable, multi-step work.
They are TypeScript modules executed by the `acpx` runtime. The runtime owns
step ordering, ACP session lifecycle, timeouts, persistence, and routing; the
flow file declares the graph.

## Quick start

```bash
acpx flow run ./review.flow.ts \
  --input-json '{"repo":"." ,"task":"review the current changes"}'
```

Use an input file when the payload is larger:

```bash
acpx flow run ./review.flow.ts --input-file ./review-input.json
```

Use `--default-agent` when the flow leaves an ACP node's profile unspecified:

```bash
acpx flow run ./review.flow.ts --default-agent claude
```

Run with `--approve-all` only when the flow is intentionally write-capable:

```bash
acpx --approve-all flow run ./write-capable.flow.ts \
  --input-json '{"task":"apply and verify the patch"}'
```

## Current authoring API

Import helpers from `acpx/flows` and export the flow as the default export.
The current definition shape is `name` / `startAt` / `nodes` / `edges`.

```ts
import { acp, compute, defineFlow, extractJsonObject } from "acpx/flows";

export default defineFlow({
  name: "review-and-summarize",
  startAt: "review",
  nodes: {
    review: acp({
      prompt: ({ input }) =>
        [
          "Review the task below.",
          "Return exactly one JSON object with a `findings` array.",
          `Task: ${JSON.stringify(input)}`,
        ].join("\n"),
      parse: (text) => extractJsonObject(text),
    }),
    finalize: compute({
      run: ({ outputs }) => outputs.review,
    }),
  },
  edges: [{ from: "review", to: "finalize" }],
});
```

The CLI can load `.ts`, `.tsx`, `.mts`, and related module forms. Do not reach
into `src/flows`; use the public `acpx/flows` export.

## Node types

- `acp({ prompt, parse?, profile?, cwd?, session? })` runs an ACP turn.
- `action({ run })` runs a deterministic in-process operation.
- `shell({ exec, parse? })` runs a supervised command and returns structured
  stdout, stderr, exit status, and timing.
- `compute({ run })` performs a pure local transformation.
- `decision({ choices, question })` asks an ACP agent for one constrained
  choice.
- `decisionEdge({ from, choices, cases })` routes every declared choice.
- `checkpoint({ summary, run? })` records a pause for human or external work.

All node callbacks receive a context containing:

```ts
{
  input,
  outputs,
  results,
  state,
  services,
}
```

Use `outputs.<nodeId>` for parsed upstream values. Keep parsed outputs small
and serializable.

### Shell actions: exact runtime shape

The public `shell` helper accepts a definition with `exec` and optional
`parse`. `exec` is a factory: it returns the command specification at runtime.
It does not return a shell command string.

```ts
import { defineFlow, shell } from "acpx/flows";

const worktree = "/absolute/path/to/worktree";

export default defineFlow({
  name: "shell-contract",
  startAt: "verify",
  nodes: {
    verify: shell({
      exec: () => ({
        command: process.execPath,
        args: ["-e", "process.stdout.write('verification-ok')"],
        cwd: worktree,
      }),
      parse: (result) => ({
        stdout: result.stdout,
        stderr: result.stderr,
        exitCode: result.exitCode,
      }),
    }),
  },
  edges: [],
});
```

The command specification is:

```ts
{
  command: string,
  args?: string[],
  cwd?: string,
  env?: Record<string, string>,
  stdin?: string,
  shell?: boolean | string,
  allowNonZeroExit?: boolean,
  timeoutMs?: number,
}
```

The parser receives `{ command, args, cwd, stdout, stderr, combinedOutput,
exitCode, signal, durationMs }`. These are common mistakes:

```ts
// Wrong: exec returns a string.
shell({ exec: () => "cd repo && pytest -q" });

// Wrong: command fields belong in the object returned by exec.
shell({ command: "pytest", args: ["-q"] });

// Correct.
shell({
  exec: () => ({
    command: "pytest",
    args: ["-q"],
    cwd: "/absolute/path/to/repo",
  }),
});
```

The first wrong form is not necessarily rejected while the module is loaded;
the failure can be delayed until the node executes, after preceding ACP nodes
have consumed substantial time. Keep `exec` side-effect-free and return an
object every time. For `cd && ...`, prefer `cwd`; otherwise return an explicit
shell executable such as `{ command: "/bin/sh", args: ["-lc", "..."] }`.

Verification also runs in the acpx process environment, not necessarily in the
agent's interactive shell environment. Use the repository's declared runner
(`npm test`, `uv run`, `uvx --with pytest pytest`, or a local script) and make
dependency setup a separate early node when it can fail before an expensive
ACP step.

## Branching

Use `decision` plus `decisionEdge` for typed, exhaustive routing:

```ts
import {
  acp,
  checkpoint,
  decision,
  decisionEdge,
  defineFlow,
} from "acpx/flows";

const choices = ["continue", "checkpoint"] as const;

export default defineFlow({
  name: "classify-task",
  startAt: "classify",
  nodes: {
    classify: decision({
      choices,
      question: ({ input }) =>
        `Choose continue or checkpoint for: ${JSON.stringify(input)}`,
    }),
    continue_lane: acp({
      prompt: ({ outputs }) =>
        `Continue the task. Decision: ${JSON.stringify(outputs.classify)}`,
    }),
    checkpoint_lane: checkpoint({
      summary: "Needs human clarification",
    }),
  },
  edges: [
    decisionEdge({
      from: "classify",
      choices,
      cases: {
        continue: "continue_lane",
        checkpoint: "checkpoint_lane",
      },
    }),
  ],
});
```

Use a regular edge for linear work:

```ts
edges: [
  { from: "inspect", to: "test" },
  { from: "test", to: "summarize" },
]
```

Use a switch edge when a prior parsed output contains a route value:

```ts
{
  from: "classify",
  switch: {
    on: "$.route",
    cases: {
      bug: "fix_bug",
      doc: "write_docs",
    },
  },
}
```

## Sessions and workspaces

ACP nodes in one flow reuse an implicit session by default, which lets later
steps build on earlier context. Set `session.isolated: true` when a node needs
an independent conversation.

An earlier shell or action node can create a worktree or temporary directory;
use a function-valued `cwd` on a later ACP node to keep the agent inside it:

```ts
inspect: acp({
  cwd: ({ outputs }) =>
    (outputs.prepare as { workdir: string }).workdir,
  prompt: () => "Inspect the isolated workspace and return JSON.",
})
```

Use `profile` on a node to pin a specific built-in agent. Leave it unset when
the caller should choose with `--default-agent`.

## Permissions

Every flow that can mutate files or external systems should declare its
minimum permission requirement. Do not rely on a prompt instruction to limit
what a write-capable agent can do:

```ts
export default defineFlow({
  name: "apply-and-verify",
  permissions: {
    requiredMode: "approve-all",
    requireExplicitGrant: true,
    reason: "This flow edits files and runs write-capable tools.",
  },
  startAt: "apply",
  nodes: {
    apply: /* ... */,
  },
  edges: [],
});
```

The runtime rejects the run before starting a node when the declared
requirement is not satisfied. Require an explicit grant for any flow whose
deterministic `action`/`shell` node can write files, mutate the checkout or
external systems, push changes, or invoke a write-capable script. A read-only
shell check can remain permission-free. `permissions` is declarative
preflight, not automatic inference or sandboxing: acpx does not inspect node
bodies and a mutating action/shell node in a flow with no top-level declaration
can execute without `--approve-all`. Validate the node commands before
running, and use an isolated worktree plus OS/provider sandboxing as the real
safety boundary. Never make a flow silently elevate permissions.

ACP permission approval is separate from provider-native approval. In
particular, `--approve-all` does not automatically approve Muse's own
headless tool gate. Muse's balanced default keeps approvals on, web tools
enabled, sandbox networking in `proxy-only` mode, and the legacy shell tool
enabled for Muse 0.2.1 compatibility. For a local Muse implementation flow,
retain that profile and make only the provider approval layer non-interactive
explicitly:

```bash
MUSE_ACP_DISABLE_APPROVAL=1 \
MUSE_ACP_SANDBOX_NETWORK=proxy-only \
acpx --approve-all --timeout 1200 flow run ./write-capable.flow.ts \
  --default-agent muse
```

For broker-adjacent or untrusted-content mutation work, opt into
`MUSE_ACP_SANDBOX_NETWORK=restricted` and
`MUSE_ACP_DISABLE_WEB_TOOLS=1` explicitly.

Use `MUSE_ACP_YOLO=1` only for a disposable, fully trusted workspace because
it disables both approval and sandboxing. Disabling approval alone does not
grant unsandboxed execution; the bridge fails that request fast rather than
retrying it until the model-step budget is exhausted. Prompt text is not a
security boundary; use an isolated worktree or temporary checkout when the
provider must not see live credentials or production state.

## Persistence and inspection

Each run writes a bundle under:

```text
~/.acpx/flows/runs/<runId>/
```

The bundle contains graph state, node outputs, ACP traces, action receipts,
artifacts, and the final status. Inspect the run directory when a flow fails
or pauses before retrying it.

A heartbeat only proves that the acpx runtime is alive. If a node heartbeats
repeatedly without new ACP tool events, output artifacts, or `waitingOn`
changes, inspect `projections/live.json` and `trace.ndjson`, then inspect the
bound session logs at `sessions/*/events.ndjson`. The high-level flow trace may
contain only node heartbeats and the final `acp_response_parsed` event; the
session event log is where streamed `session/update` tool calls and message
chunks are recorded. Cancel the run only after both logs and the child process
show that the provider is blocked or unattended.

For Muse flows, smoke the same graph through the bridge's echo provider before
starting a real model run. For a write-capable flow that declares
`requiredMode: "approve-all"`, include the explicit grant. This validates flow
loading, node transitions, session reuse, and deterministic shell/action nodes
without spending model time:

```bash
MUSE_ACP_PROVIDER=echo \
acpx --approve-all --format json --timeout 120 flow run ./my-flow.flow.ts \
  --default-agent muse \
  --input-json '{"task":"flow contract smoke"}'
```

Treat a failed echo run as a flow-authoring/runtime failure; fix it before
retrying with Muse. It does not replace independent tests or review of the
agent's changes. For a read-only flow with no permission requirement, omit
`--approve-all`; `scripts/flow_smoke_test.sh` intentionally exercises that
case.

The upstream source tree includes runnable examples under
`examples/flows/`: `echo.flow.ts`, `branch.flow.ts`, `shell.flow.ts`,
`workdir.flow.ts`, `two-turn.flow.ts`, and a larger PR-triage example.

## Design rules

- Make each node do one meaningful thing.
- Keep model prompts explicit about the output schema consumed downstream.
- Prefer deterministic `action`, `shell`, and `compute` nodes for mechanical
  work rather than asking an agent to simulate them.
- Put checks after mutations, not only before them.
- Keep write-capable flows explicit about permissions.
- Use a checkpoint when a human or external trigger must decide.
- Give long ACP or shell nodes a suitable global `--timeout`.

Official references:

- https://acpx.sh/flows.html
- https://github.com/openclaw/acpx/tree/main/examples/flows
- https://github.com/openclaw/acpx/blob/main/docs/2026-03-25-acpx-flows-architecture.md
