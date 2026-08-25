# ACP bridges

acpx maps a friendly agent name to an external process that already speaks
the Agent Client Protocol over stdin/stdout. It does not translate a native
provider protocol inside the acpx core runtime.

The reusable extension point is a config-defined agent:

```json
{
  "agents": {
    "my-agent": {
      "argv": ["my-acp-server", "--stdio"]
    }
  }
}
```

Use `argv` rather than a shell command string so arguments remain explicit and
the setup works consistently across platforms. Diagnostics belong on stderr;
stdout must remain valid ACP JSON-RPC.

## Muse Code adapter

Muse Code exposes `muse exec --json`, not an ACP server. The independently
versioned [`muse-code-acp-bridge`](https://github.com/julianubico/muse-code-acp-bridge)
package adapts that JSONL process into ACP. The bridge implementation and its
fake-Muse regression suite live in that repository, not in this acpx fork.

Install and register it as follows:

```bash
npm install -g muse-code-acp-bridge
```

```json
{
  "agents": {
    "muse": {
      "argv": ["muse-code-acp-bridge"]
    }
  }
}
```

The package defaults to the `muse` executable on `PATH` and accepts
`MUSE_ACP_BIN` as an override. It targets Muse Code 0.2.1 and Node.js 22.13+
for its first release. It is an unofficial community adapter and is not
affiliated with Meta.

The bridge binds each ACP session to its original absolute cwd, serializes
prompts, bounds queued work, and translates text, tool, terminal, refusal, and
cancellation JSONL events. It rejects unsupported images, audio, embedded
resources, MCP injection, extra directories, and unsupported session controls.

Its default provider profile keeps Muse approvals on, web tools enabled, and
networking at `proxy-only`; the legacy shell compatibility flag is enabled for
Muse 0.2.1's typed headless arguments. Use the package README for the full
environment matrix and safety guidance.
