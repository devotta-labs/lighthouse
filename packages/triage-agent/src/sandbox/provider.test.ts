import assert from "node:assert/strict"
import test from "node:test"

import type { Sandbox } from "@vercel/sandbox"

import { createTriageSandboxProvider } from "./provider.ts"

test("forwards harness environment to commands in an attached sandbox", async () => {
  const calls: Array<Record<string, unknown>> = []
  const sandbox = {
    name: "harbor-sandbox",
    routes: [],
    currentSession: () => ({ cwd: "/vercel/sandbox" }),
    runCommand: async (params: Record<string, unknown>) => {
      calls.push(params)
      return {
        exitCode: 0,
        stdout: async () => "",
        stderr: async () => "",
      }
    },
  } as unknown as Sandbox
  const provider = createTriageSandboxProvider({
    sandbox,
    env: {
      CLAUDE_CODE_OAUTH_TOKEN: "configured-token",
      CLAUDE_CODE_EFFORT_LEVEL: "high",
    },
  })
  const session = await provider.createSession()

  await session.run({
    command: "env",
    env: { CLAUDE_CODE_EFFORT_LEVEL: "medium" },
  })

  assert.deepEqual(calls, [
    {
      cmd: "bash",
      args: ["-c", "env"],
      env: {
        CLAUDE_CODE_OAUTH_TOKEN: "configured-token",
        CLAUDE_CODE_EFFORT_LEVEL: "medium",
      },
    },
  ])
})
