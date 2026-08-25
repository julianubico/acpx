# Downstream maintenance

This repository is a public fork of [`openclaw/acpx`](https://github.com/openclaw/acpx).

Remotes:

- `origin` — `julianubico/acpx`, the downstream fork.
- `upstream` — `openclaw/acpx`, the source repository.

The upstream `main` branch is kept unchanged. Downstream skill work belongs in
the `skills/acpx/` subtree and is developed on a `codex/` branch before review.
The acpx CLI, registry, and runtime are intentionally left upstream-compatible
in the first pass. The Muse implementation is maintained independently in
[`julianubico/muse-code-acp-bridge`](https://github.com/julianubico/muse-code-acp-bridge).

## Sync procedure

From a clean worktree:

```bash
git fetch upstream
git switch main
git merge --ff-only upstream/main
git switch codex/<downstream-change>
git rebase main
```

If a future upstream change touches `skills/acpx/SKILL.md`, reapply or resolve
only the downstream additions: flow-first routing, pinned-version guidance,
the package-based Muse setup, safety notes, and links to the local references,
example, and smoke script. Then run the generic flow smoke test and the Muse
bridge repository's package/integration checks.

Do not copy the bridge implementation, local config, session logs, credentials,
or machine-specific paths into this repository. The public fork should expose
the integration contract, while the package repository owns the adapter's ACP
behavior and release lifecycle.
