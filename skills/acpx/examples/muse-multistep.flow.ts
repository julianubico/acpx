import { acp, compute, defineFlow, shell } from "acpx/flows";

export default defineFlow({
  name: "muse-multistep",
  startAt: "plan",
  nodes: {
    plan: acp({
      profile: "muse",
      prompt: ({ input }) =>
        [
          "You are the planning step of a multi-step workflow.",
          "Return a concise plan for the task.",
          `Task: ${JSON.stringify(input)}`,
        ].join("\n"),
    }),
    execute: acp({
      prompt: ({ input, outputs }) =>
        [
          "You are the execution step of a multi-step workflow.",
          "Continue from the prior plan and report what you would execute.",
          `Task: ${JSON.stringify(input)}`,
          `Prior plan: ${String(outputs.plan)}`,
        ].join("\n"),
    }),
    verify: shell({
      exec: () => ({
        command: process.execPath,
        args: ["-e", "process.stdout.write('flow-verified')"],
        cwd: process.cwd(),
      }),
      parse: (result) => result.stdout.trim(),
    }),
    finalize: compute({
      run: ({ outputs }) => ({
        plan: outputs.plan,
        execution: outputs.execute,
        verification: outputs.verify,
      }),
    }),
  },
  edges: [
    { from: "plan", to: "execute" },
    { from: "execute", to: "verify" },
    { from: "verify", to: "finalize" },
  ],
});
