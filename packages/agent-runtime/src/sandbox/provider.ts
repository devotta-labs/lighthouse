import { createVercelSandbox } from "@ai-sdk/sandbox-vercel";
import type { Sandbox } from "@vercel/sandbox";

import { getVercelAuth } from "./credentials.ts";

export interface AgentSandboxProviderOptions {
  readonly bridgePorts?: readonly number[];
  readonly env?: Readonly<Record<string, string>>;
  readonly resources?: { readonly vcpus: number };
  readonly runtime?: "node22" | "node24";
  readonly sandbox?: Sandbox;
  readonly timeout?: number;
}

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

export function createAgentSandboxProvider({
  sandbox,
  env = {},
  bridgePorts = [],
  resources,
  runtime,
  timeout,
}: AgentSandboxProviderOptions = {}) {
  if (sandbox) {
    return createVercelSandbox({
      ...(bridgePorts.length > 0 ? { bridgePorts: [...bridgePorts] } : {}),
      sandbox: withSandboxEnvironment(sandbox, env),
    });
  }

  const auth = getVercelAuth();
  return createVercelSandbox({
    ...auth,
    env: { ...env },
    ...(bridgePorts.length > 0 ? { ports: [...bridgePorts] } : {}),
    ...(resources ? { resources: { ...resources } } : {}),
    ...(runtime ? { runtime } : {}),
    ...(timeout === undefined ? {} : { timeout }),
  });
}
