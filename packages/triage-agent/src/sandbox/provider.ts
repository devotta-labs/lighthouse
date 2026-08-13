import { Sandbox } from "@vercel/sandbox";
import {
  createAgentSandboxProvider,
  getVercelAuth,
} from "@workspace/agent-runtime";

import { createDhis2SandboxConfig } from "./dhis2-sandbox.ts";

export const TRIAGE_SANDBOX_PORTS = [4000, 8080] as const;
export const TRIAGE_SANDBOX_VCPUS = 8;
export const TRIAGE_SANDBOX_TIMEOUT_MS = 4 * 60 * 60 * 1000;

export function createTriageSandboxProvider({
  sandbox,
  env = {},
}: {
  sandbox?: Sandbox;
  env?: Readonly<Record<string, string>>;
} = {}) {
  return createAgentSandboxProvider({
    bridgePorts: TRIAGE_SANDBOX_PORTS,
    env,
    resources: { vcpus: TRIAGE_SANDBOX_VCPUS },
    runtime: "node24",
    sandbox,
    timeout: TRIAGE_SANDBOX_TIMEOUT_MS,
  });
}

export async function bootstrapTriageSandbox(sandbox: Sandbox): Promise<void> {
  const provider = createTriageSandboxProvider({ sandbox });
  const session = await provider.createSession();
  const bootstrap = createDhis2SandboxConfig().onBootstrap;
  if (bootstrap) {
    await bootstrap({ session, workDir: "." });
  }
}

export function getTriageSandbox(name: string): Promise<Sandbox> {
  const auth = getVercelAuth();
  return Sandbox.get({
    ...auth,
    name,
  });
}

export async function destroyTriageSandbox(sessionId: string): Promise<void> {
  const provider = createTriageSandboxProvider();
  if (!provider.resumeSession) {
    throw new Error("Sandbox provider cannot resume sessions");
  }
  const session = await provider.resumeSession({ sessionId });
  if (!session.destroy) {
    throw new Error("Sandbox session cannot be destroyed");
  }
  await session.destroy();
}

export async function stopExternalTriageSandbox(name: string): Promise<void> {
  const sandbox = await getTriageSandbox(name);
  await sandbox.stop();
}
