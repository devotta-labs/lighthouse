import type {
  HarnessV1NetworkSandboxSession,
  HarnessV1SandboxProvider,
} from "@ai-sdk/harness"
import type { HarnessAgentSandboxConfig } from "@ai-sdk/harness/agent"
import { resolveSandboxHomeDir } from "@ai-sdk/harness/utils"

const AUTH_FILE = ".codex/auth.json"

type SandboxSession = Parameters<
  NonNullable<HarnessAgentSandboxConfig["onSession"]>
>[0]["session"]

async function authFilePath(
  session: SandboxSession,
  abortSignal?: AbortSignal
): Promise<string> {
  const homeDir = await resolveSandboxHomeDir({
    sandbox: session,
    abortSignal,
  })
  return `${homeDir}/${AUTH_FILE}`
}

export async function provisionCodexAuth({
  session,
  authJson,
  abortSignal,
}: {
  session: SandboxSession
  authJson: string
  abortSignal?: AbortSignal
}): Promise<void> {
  const path = await authFilePath(session, abortSignal)
  if ((await session.readTextFile({ path, abortSignal })) != null) return

  await session.writeTextFile({ path, content: authJson, abortSignal })
  await session.run({
    command: `chmod 600 ${JSON.stringify(path)}`,
    abortSignal,
  })
}

async function readCodexAuth(
  session: HarnessV1NetworkSandboxSession
): Promise<string> {
  const path = await authFilePath(session)
  const authJson = await session.readTextFile({ path })
  if (authJson == null) throw new Error("Codex auth.json is missing")
  return authJson
}

function wrapSession(
  session: HarnessV1NetworkSandboxSession,
  checkpoint: (authJson: string) => Promise<void>,
  preserveSandbox: boolean
): HarnessV1NetworkSandboxSession {
  return new Proxy(session, {
    get(target, property) {
      if (property === "destroy") {
        return async () => {
          try {
            await checkpoint(await readCodexAuth(target))
          } catch (error) {
            if (!preserveSandbox) {
              await Promise.resolve(target.stop()).catch(() => {})
            }
            throw error
          }
          if (!preserveSandbox) {
            await Promise.resolve(target.destroy?.() ?? target.stop())
          }
        }
      }

      const value = Reflect.get(target, property, target)
      return typeof value === "function" ? value.bind(target) : value
    },
  })
}

export function withCodexAuthCheckpoint(
  provider: HarnessV1SandboxProvider,
  checkpoint: (authJson: string) => Promise<void>,
  { preserveSandbox = false }: { preserveSandbox?: boolean } = {}
): HarnessV1SandboxProvider {
  return {
    specificationVersion: provider.specificationVersion,
    providerId: provider.providerId,
    ...(provider.bridgePorts ? { bridgePorts: provider.bridgePorts } : {}),
    createSession: async (options) =>
      wrapSession(
        await provider.createSession(options),
        checkpoint,
        preserveSandbox
      ),
    ...(provider.resumeSession
      ? {
          resumeSession: async (options) =>
            wrapSession(
              await provider.resumeSession!(options),
              checkpoint,
              preserveSandbox
            ),
        }
      : {}),
  }
}
