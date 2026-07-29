import { createVercelSandbox } from "@ai-sdk/sandbox-vercel"
import { Sandbox } from "@vercel/sandbox"

import { createDhis2SandboxConfig } from "./dhis2-sandbox.ts"

export const TRIAGE_SANDBOX_PORTS = [4000, 8080] as const
export const TRIAGE_SANDBOX_VCPUS = 8
export const TRIAGE_SANDBOX_TIMEOUT_MS = 4 * 60 * 60 * 1_000

export function createTriageSandboxProvider({
  sandbox,
  env = {},
}: {
  sandbox?: Sandbox
  env?: Readonly<Record<string, string>>
} = {}) {
  return sandbox
    ? createVercelSandbox({
        sandbox,
        bridgePorts: [...TRIAGE_SANDBOX_PORTS],
      })
    : createVercelSandbox({
        ports: [...TRIAGE_SANDBOX_PORTS],
        runtime: "node24",
        resources: { vcpus: TRIAGE_SANDBOX_VCPUS },
        timeout: TRIAGE_SANDBOX_TIMEOUT_MS,
        env: { ...env },
      })
}

export async function bootstrapTriageSandbox(sandbox: Sandbox): Promise<void> {
  const provider = createTriageSandboxProvider({ sandbox })
  const session = await provider.createSession()
  const bootstrap = createDhis2SandboxConfig().onBootstrap
  if (bootstrap) await bootstrap({ session, workDir: "." })
}

export function getTriageSandbox(name: string): Promise<Sandbox> {
  return Sandbox.get({ name })
}
