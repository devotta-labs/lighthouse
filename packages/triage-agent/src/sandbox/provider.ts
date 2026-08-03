import { createVercelSandbox } from "@ai-sdk/sandbox-vercel";
import { Sandbox } from "@vercel/sandbox";

import { getVercelAuth } from "./credentials.ts";
import { createDhis2SandboxConfig } from "./dhis2-sandbox.ts";

export const TRIAGE_SANDBOX_PORTS = [4000, 8080] as const;
export const TRIAGE_SANDBOX_VCPUS = 8;
export const TRIAGE_SANDBOX_TIMEOUT_MS = 4 * 60 * 60 * 1000;

function withSandboxEnvironment(
  sandbox: Sandbox,
  env: Readonly<Record<string, string>>
): Sandbox {
  if (Object.keys(env).length === 0) {
    return sandbox;
  }

  const methods = new Map<PropertyKey, (...args: never[]) => unknown>();
  const runCommand = ((commandOrParams: unknown, ...rest: unknown[]) => {
    if (typeof commandOrParams === "string") {
      return Reflect.apply(sandbox.runCommand, sandbox, [
        commandOrParams,
        ...rest,
      ]);
    }

    const params = commandOrParams as {
      env?: Record<string, string>;
      [key: string]: unknown;
    };
    return Reflect.apply(sandbox.runCommand, sandbox, [
      {
        ...params,
        env: { ...env, ...params.env },
      },
    ]);
  }) as Sandbox["runCommand"];

  return new Proxy(sandbox, {
    get(target, property) {
      if (property === "runCommand") {
        return runCommand;
      }

      const value = Reflect.get(target, property, target);
      if (typeof value !== "function") {
        return value;
      }

      let method = methods.get(property);
      if (!method) {
        method = value.bind(target) as (...args: never[]) => unknown;
        methods.set(property, method);
      }
      return method;
    },
  });
}

export function createTriageSandboxProvider({
  sandbox,
  env = {},
}: {
  sandbox?: Sandbox;
  env?: Readonly<Record<string, string>>;
} = {}) {
  if (sandbox) {
    return createVercelSandbox({
      bridgePorts: [...TRIAGE_SANDBOX_PORTS],
      sandbox: withSandboxEnvironment(sandbox, env),
    });
  }

  const auth = getVercelAuth();
  return createVercelSandbox({
    ...auth,
    env: { ...env },
    ports: [...TRIAGE_SANDBOX_PORTS],
    resources: { vcpus: TRIAGE_SANDBOX_VCPUS },
    runtime: "node24",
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
