import type {
  HarnessV1NetworkSandboxSession,
  HarnessV1SandboxProvider,
} from "@ai-sdk/harness";
import type { HarnessAgentSandboxConfig } from "@ai-sdk/harness/agent";
import { resolveSandboxHomeDir } from "@ai-sdk/harness/utils";

const AUTH_FILE = ".codex/auth.json";

type SandboxSession = Parameters<
  NonNullable<HarnessAgentSandboxConfig["onSession"]>
>[0]["session"];

async function authFilePath(
  session: SandboxSession,
  abortSignal?: AbortSignal
): Promise<string> {
  const homeDir = await resolveSandboxHomeDir({
    abortSignal,
    sandbox: session,
  });
  return `${homeDir}/${AUTH_FILE}`;
}

export async function provisionCodexAuth({
  session,
  authJson,
  abortSignal,
  overwrite = false,
}: {
  session: SandboxSession;
  authJson: string;
  abortSignal?: AbortSignal;
  overwrite?: boolean;
}): Promise<void> {
  const path = await authFilePath(session, abortSignal);
  const existingAuth = await session.readTextFile({ abortSignal, path });
  if (!overwrite && existingAuth !== null && existingAuth !== undefined) {
    return;
  }

  await session.writeTextFile({ abortSignal, content: authJson, path });
  await session.run({
    abortSignal,
    command: `chmod 600 ${JSON.stringify(path)}`,
  });
}

async function readCodexAuth(
  session: HarnessV1NetworkSandboxSession
): Promise<string> {
  const path = await authFilePath(session);
  const authJson = await session.readTextFile({ path });
  if (authJson === null || authJson === undefined) {
    throw new Error("Codex auth.json is missing");
  }
  return authJson;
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
            await checkpoint(await readCodexAuth(target));
          } catch (error) {
            if (!preserveSandbox) {
              await Promise.resolve(target.stop()).catch(() => {});
            }
            throw error;
          }
          if (!preserveSandbox) {
            await Promise.resolve(target.destroy?.() ?? target.stop());
          }
        };
      }

      const value = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

export function withCodexAuthCheckpoint(
  provider: HarnessV1SandboxProvider,
  checkpoint: (authJson: string) => Promise<void>,
  { preserveSandbox = false }: { preserveSandbox?: boolean } = {}
): HarnessV1SandboxProvider {
  const resumeSession = provider.resumeSession?.bind(provider);

  return {
    providerId: provider.providerId,
    specificationVersion: provider.specificationVersion,
    ...(provider.bridgePorts ? { bridgePorts: provider.bridgePorts } : {}),
    createSession: async (options) =>
      wrapSession(
        await provider.createSession(options),
        checkpoint,
        preserveSandbox
      ),
    ...(resumeSession
      ? {
          resumeSession: async (options) =>
            wrapSession(
              await resumeSession(options),
              checkpoint,
              preserveSandbox
            ),
        }
      : {}),
  };
}
