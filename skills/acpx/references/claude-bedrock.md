# Claude Code on AWS Bedrock

Use acpx's built-in `claude` agent. Bedrock is a provider configuration for
Claude Code, not a separate ACP adapter:

```text
acpx -> @agentclientprotocol/claude-agent-acp -> Claude Agent SDK -> Bedrock
```

## Why the launcher exists

acpx deliberately starts built-in Claude sessions with project and local
settings only. This prevents global Claude plugins and daemon settings from
interfering with an ACP session, but it also means `~/.claude/settings.json`
is not a reliable place to provide Bedrock environment variables to acpx.

Use the repository launcher after installing it on `PATH`:

```bash
install -m 755 skills/acpx/scripts/acpx-claude-bedrock \
  "$HOME/.local/bin/acpx-claude-bedrock"
```

It does the following without storing credentials:

- exports `CLAUDE_CODE_USE_BEDROCK=1`;
- uses `AWS_REGION`, then `AWS_DEFAULT_REGION`, then the AWS CLI's configured
  region;
- uses acpx's advertised `sonnet` option by default while pinning it through
  `ANTHROPIC_DEFAULT_SONNET_MODEL` to the validated full model ID
  `us.anthropic.claude-sonnet-5`;
- accepts `ACPX_CLAUDE_MODEL` or an explicit acpx `--model` override;
- uses the normal AWS credential chain, including `AWS_PROFILE`; and
- prefers the installed `acpx@0.13.1`, falling back to `npx acpx@0.13.1`.

The launcher does not set `--approve-all`, `--deny-all`, `--no-fs`, or
`--no-terminal`. Choose the permission contract for each task.

## Recommended commands

```bash
# One-shot Claude Code request through Bedrock.
acpx-claude-bedrock claude exec "inspect this project and summarize the risks"

# Persistent session, with the same provider and model defaults.
acpx-claude-bedrock claude sessions ensure --name implementation
acpx-claude-bedrock claude -s implementation prompt \
  "implement the scoped fix and run its tests"

# A flow whose ACP nodes use Claude by default.
acpx-claude-bedrock --timeout 1200 --approve-all \
  flow run ./claude-bedrock.flow.ts --default-agent claude
```

The shorthand `acpx-claude-bedrock exec "..."` is also supported. For global
acpx options, use the explicit `claude` form or put the options before the
agent token as shown in the flow example.

The fork includes a minimal flow example at
`skills/acpx/examples/claude-bedrock.flow.ts`; run it from the fork checkout
with the same launcher and an explicit permission contract:

```bash
acpx-claude-bedrock --deny-all --no-fs --no-terminal \
  --allowed-tools "" --max-turns 1 --timeout 120 \
  flow run skills/acpx/examples/claude-bedrock.flow.ts \
  --default-agent claude
```

When a different specific model matters, override the pinned alias with a full
provider model ID:

```bash
ACPX_CLAUDE_MODEL=us.anthropic.claude-sonnet-5 \
  acpx-claude-bedrock claude exec "reply with READY"
```

The default is not the unpinned `sonnet` behavior: the launcher sets
`ANTHROPIC_DEFAULT_SONNET_MODEL` first, so the advertised ACP option resolves
to the selected Bedrock version.

`ACPX_CLAUDE_INCLUDE_USER_SETTINGS=1` remains available for cases that truly
need global Claude settings. It is not the default Bedrock integration path;
explicit provider environment is easier to audit and avoids importing
unrelated global plugins.

## Troubleshooting

- `AWS_REGION` is required by Claude Code's Bedrock integration. The launcher
  fails early if it cannot resolve one.
- Verify credentials without printing them with
  `aws sts get-caller-identity`.
- Verify the model is enabled for the selected AWS account and region. Model
  IDs and inference-profile permissions are account-specific.
- Keep `--model` before the `claude` agent token when invoking acpx directly.

Do not commit AWS credentials, profile files, session logs, or local settings
to this repository.

See the [Claude Code Bedrock setup](https://code.claude.com/docs/en/amazon-bedrock),
[Claude model configuration](https://code.claude.com/docs/en/model-config), and
[acpx Claude agent notes](https://github.com/openclaw/acpx/blob/main/docs/agents.md#claude)
for the provider and adapter contracts.
