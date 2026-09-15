export const WORKBENCH_LIMITS = {
  attachmentBytes: 25 * 1024 * 1024,
  attachmentsPerTurn: 10,
  fileNameCharacters: 255,
  finalResponseCharacters: 64_000,
  promptCharacters: 20_000,
  requestBytes: 128 * 1024,
  transcriptBytes: 32 * 1024 * 1024,
} as const;

export const WORKBENCH_SANDBOX_STOP_TIMEOUT_MS = 60 * 1000;
export const WORKBENCH_IDLE_STOP_LEASE_MS =
  WORKBENCH_SANDBOX_STOP_TIMEOUT_MS + 60 * 1000;

// Ports exposed on every Workbench sandbox at create time. Port 4000 carries
// the harness bridge WebSocket — it must never be deregistered via sharing.
export const WORKBENCH_SANDBOX_PORTS = [4000] as const;

// Ports in WORKBENCH_SANDBOX_PORTS cannot be shared or unshared.
export const WORKBENCH_SHARE_TTL_MS = 4 * 60 * 60 * 1000;

// Vercel sandboxes expose at most this many ports total. The ports in
// WORKBENCH_SANDBOX_PORTS already consume part of that budget, so the rest
// are available for on-demand sharing of whichever services the agent runs.
export const WORKBENCH_SANDBOX_PORT_LIMIT = 4;
export const WORKBENCH_MAX_SHARED_PORTS =
  WORKBENCH_SANDBOX_PORT_LIMIT - WORKBENCH_SANDBOX_PORTS.length;

export const workbenchSessionId = (runId: string): string =>
  `workbench-${runId}`;

export const workbenchSandboxName = (runId: string): string =>
  `ai-sdk-harness-session-${workbenchSessionId(runId)}`;
