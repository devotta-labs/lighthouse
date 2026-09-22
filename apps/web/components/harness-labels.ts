import type { ExecutionHarnessProvider } from "@workspace/triage-agent";

export const HARNESS_LABELS = {
  "claude-code": "Claude",
  codex: "Codex",
} as const satisfies Record<ExecutionHarnessProvider, string>;
