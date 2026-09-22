import assert from "node:assert/strict";
import test from "node:test";

import type { Sandbox } from "@vercel/sandbox";

import { createAgentSandboxProvider } from "./provider.ts";

test("forwards harness environment to commands in an attached sandbox", async () => {
  const calls: Parameters<Sandbox["runCommand"]>[0][] = [];

  // SAFETY: This isolated SDK fixture is used only through the methods supplied below; no real session is created.
  /* eslint-disable anti-slop/no-chained-type-assertions -- SDK private state cannot be constructed in this isolated fixture; every exercised method is supplied. */
  const sandbox = {
    currentSession: () => ({ cwd: "/vercel/sandbox" }),
    name: "attached-sandbox",
    routes: [],
    runCommand: async (params: Parameters<Sandbox["runCommand"]>[0]) => {
      calls.push(params);

      return {
        exitCode: 0,
        stderr: async () => "",
        stdout: async () => "",
      };
    },
  } as unknown as Sandbox;
  /* eslint-enable anti-slop/no-chained-type-assertions */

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
