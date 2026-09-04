export const WORKBENCH_LIMITS = {
  attachmentBytes: 25 * 1024 * 1024,
  attachmentsPerTurn: 10,
  fileNameCharacters: 255,
  promptCharacters: 20_000,
  requestBytes: 128 * 1024,
} as const;

export const WORKBENCH_SANDBOX_STOP_TIMEOUT_MS = 60 * 1000;
export const WORKBENCH_IDLE_STOP_LEASE_MS =
  WORKBENCH_SANDBOX_STOP_TIMEOUT_MS + 60 * 1000;

export const workbenchSessionId = (runId: string): string =>
  `workbench-${runId}`;

export const workbenchSandboxName = (runId: string): string =>
  `ai-sdk-harness-session-${workbenchSessionId(runId)}`;
