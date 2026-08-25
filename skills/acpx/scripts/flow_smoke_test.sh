#!/usr/bin/env bash
set -euo pipefail

if ! command -v acpx >/dev/null 2>&1; then
  echo "acpx is not installed or is not on PATH." >&2
  exit 127
fi

tmpdir="$(mktemp -d)"
trap 'rm -rf "$tmpdir"' EXIT

flow_file="$tmpdir/smoke.flow.ts"

cat >"$flow_file" <<'EOF'
import { compute, defineFlow, extractJsonObject, shell } from "acpx/flows";

export default defineFlow({
  name: "acpx-flow-smoke",
  startAt: "transform",
  nodes: {
    transform: shell({
      exec: () => ({
        command: process.execPath,
        args: [
          "-e",
          "process.stdout.write(JSON.stringify({ value: 'flow-ready' }))",
        ],
      }),
      parse: (result) => extractJsonObject(result.stdout),
    }),
    finalize: compute({
      run: ({ outputs }) => outputs.transform,
    }),
  },
  edges: [{ from: "transform", to: "finalize" }],
});
EOF

result="$(
  acpx --format json flow run "$flow_file" \
    --input-json '{"purpose":"verify flow runtime"}'
)"

if ! grep -Fq '"status":"completed"' <<<"$result"; then
  echo "$result" >&2
  echo "acpx flow smoke test did not complete." >&2
  exit 1
fi

if ! grep -Fq '"value":"flow-ready"' <<<"$result"; then
  echo "$result" >&2
  echo "acpx flow smoke test returned an unexpected payload." >&2
  exit 1
fi

echo "$result"
echo "acpx flow smoke test passed."
