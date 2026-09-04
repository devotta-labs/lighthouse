import assert from "node:assert/strict";
import test from "node:test";

import type { Sandbox } from "@vercel/sandbox";

import { createAgentSandboxProvider } from "./provider.ts";

test("forwards harness environment to commands in an attached sandbox", async () => {
  const calls: Record<string, unknown>[] = [];
  const sandbox = {
    currentSession: () => ({ cwd: "/vercel/sandbox" }),
    name: "attached-sandbox",
    routes: [],
    runCommand: async (params: Record<string, unknown>) => {
      calls.push(params);
      return {
        exitCode: 0,
        stderr: async () => "",
        stdout: async () => "",
      };
    },
  } as unknown as Sandbox;
  const provider = createAgentSandboxProvider({
    bridgePorts: [4000, 8080],
    env: {
      CLAUDE_CODE_EFFORT_LEVEL: "high",
      CLAUDE_CODE_OAUTH_TOKEN: "configured-token",
    },
    sandbox,
  });
  const session = await provider.createSession();

  await session.run({
    command: "env",
    env: { CLAUDE_CODE_EFFORT_LEVEL: "medium" },
  });

  assert.deepEqual(calls, [
    {
      args: ["-c", "env"],
      cmd: "bash",
      env: {
        CLAUDE_CODE_EFFORT_LEVEL: "medium",
        CLAUDE_CODE_OAUTH_TOKEN: "configured-token",
      },
    },
  ]);
});
