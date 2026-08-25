import { acp, compute, defineFlow } from "acpx/flows";

export default defineFlow({
  name: "claude-bedrock-example",
  startAt: "answer",
  nodes: {
    answer: acp({
      prompt: ({ input }) =>
        [
          "You are the Claude Code step of a deterministic ACP flow.",
          "Reply with exactly FLOW_BEDROCK_READY.",
          `Input: ${JSON.stringify(input)}`,
        ].join("\n"),
    }),
    verify: compute({
      run: ({ outputs }) => ({
        answer: String(outputs.answer).trim(),
        verified: String(outputs.answer).trim() === "FLOW_BEDROCK_READY",
      }),
    }),
  },
  edges: [{ from: "answer", to: "verify" }],
});
