import type { ExecutionHarnessProvider } from "@workspace/triage-agent";

export type HarnessAvailability = Partial<
  Record<ExecutionHarnessProvider, boolean>
>;

export const HARNESS_OPTIONS: ExecutionHarnessProvider[] = [
  "codex",
  "claude-code",
];

export const firstAvailableHarness = (
  availability: HarnessAvailability
): ExecutionHarnessProvider =>
  HARNESS_OPTIONS.find((option) => availability[option]) ?? "claude-code";
