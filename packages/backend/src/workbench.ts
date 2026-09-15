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

// Ports exposed on every Workbench sandbox at create time. Port 4000 carries
// the harness bridge WebSocket — it must never be deregistered via sharing.
export const WORKBENCH_SANDBOX_PORTS = [4000] as const;

// Ports in WORKBENCH_SANDBOX_PORTS cannot be shared or unshared.
export const WORKBENCH_SHARE_TTL_MS = 4 * 60 * 60 * 1000;

// Only these sandbox ports may be shared publicly. Anything else (databases,
// debug servers) must not be exposed — the agent's bridge port is already
// denied by WORKBENCH_SANDBOX_PORTS.
export const WORKBENCH_SHAREABLE_PORTS = [8080] as const;

export const workbenchSessionId = (runId: string): string =>
  `workbench-${runId}`;

export const workbenchSandboxName = (runId: string): string =>
  `ai-sdk-harness-session-${workbenchSessionId(runId)}`;
