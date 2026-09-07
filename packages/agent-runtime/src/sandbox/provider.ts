import { createVercelSandbox } from "@ai-sdk/sandbox-vercel";
import type { Command, CommandFinished, Sandbox } from "@vercel/sandbox";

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

  const methods = new Map<PropertyKey, unknown>();
  type RunCommandParams = Parameters<Sandbox["runCommand"]>[0];
  type CommandOptions = Pick<RunCommandParams, "signal" | "timeoutMs">;

  function runCommand(
    command: string,
    args?: string[],
    options?: CommandOptions
  ): Promise<CommandFinished>;
  function runCommand(
    params: RunCommandParams & { detached: true }
  ): Promise<Command>;
  function runCommand(params: RunCommandParams): Promise<CommandFinished>;
  function runCommand(
    commandOrParams: string | RunCommandParams,
    args?: string[],
    options?: CommandOptions
  ): Promise<Command | CommandFinished> {
    if (typeof commandOrParams === "string") {
      return sandbox.runCommand(commandOrParams, args, options);
    }
    const params = {
      ...commandOrParams,
      env: { ...env, ...commandOrParams.env },
    };
    return params.detached
      ? sandbox.runCommand({ ...params, detached: true })
      : sandbox.runCommand(params);
  }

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
        method = value.bind(target);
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
