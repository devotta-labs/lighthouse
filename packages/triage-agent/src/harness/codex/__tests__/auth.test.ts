import assert from "node:assert/strict"
import test from "node:test"

import type {
  HarnessV1NetworkSandboxSession,
  HarnessV1SandboxProvider,
} from "@ai-sdk/harness"

import { provisionCodexAuth, withCodexAuthCheckpoint } from "../auth.ts"

function createSandbox(initialAuth?: string) {
  const files = new Map<string, string>()
  const events: string[] = []
  const authPath = "/home/test/.codex/auth.json"
  if (initialAuth) files.set(authPath, initialAuth)

  const session = {
    id: "test-sandbox",
    defaultWorkingDirectory: "/workspace",
    ports: [4000],
    restricted() {
      return this
    },
    async getPortUrl() {
      return "https://example.test"
    },
    async run({ command }: { command: string }) {
      if (command === 'printf "%s" "$HOME"') {
        return { exitCode: 0, stdout: "/home/test", stderr: "" }
      }
      return { exitCode: 0, stdout: "", stderr: "" }
    },
    async readTextFile({ path }: { path: string }) {
      return files.get(path) ?? null
    },
    async writeTextFile({ path, content }: { path: string; content: string }) {
      files.set(path, content)
    },
    async stop() {
      events.push("stop")
    },
    async destroy() {
      events.push("destroy")
    },
  } as unknown as HarnessV1NetworkSandboxSession

  return { session, files, events, authPath }
}

function providerFor(
  session: HarnessV1NetworkSandboxSession
): HarnessV1SandboxProvider {
  return {
    specificationVersion: "harness-sandbox-v1",
    providerId: "test",
    async createSession() {
      return session
    },
  }
}

test("provisions auth.json once without overwriting a resumed sandbox", async () => {
  const { session, files, authPath } = createSandbox()

  await provisionCodexAuth({
    session: session.restricted(),
    authJson: "first",
  })
  await provisionCodexAuth({
    session: session.restricted(),
    authJson: "stale",
  })

  assert.equal(files.get(authPath), "first")
})

test("checkpoints auth.json before destroying the sandbox", async () => {
  const { session, events } = createSandbox("refreshed")
  const provider = withCodexAuthCheckpoint(
    providerFor(session),
    async (authJson) => {
      events.push(`checkpoint:${authJson}`)
    }
  )

  const wrapped = await provider.createSession()
  await wrapped.destroy?.()

  assert.deepEqual(events, ["checkpoint:refreshed", "destroy"])
})

test("stops rather than destroys when checkpointing fails", async () => {
  const { session, events } = createSandbox("refreshed")
  const provider = withCodexAuthCheckpoint(providerFor(session), async () => {
    throw new Error("checkpoint failed")
  })

  const wrapped = await provider.createSession()
  await assert.rejects(
    Promise.resolve(wrapped.destroy?.()),
    /checkpoint failed/
  )

  assert.deepEqual(events, ["stop"])
})

test("checkpoints auth without destroying a borrowed sandbox", async () => {
  const { session, events } = createSandbox("refreshed")
  const provider = withCodexAuthCheckpoint(
    providerFor(session),
    async (authJson) => {
      events.push(`checkpoint:${authJson}`)
    },
    { preserveSandbox: true }
  )

  const wrapped = await provider.createSession()
  await wrapped.destroy?.()

  assert.deepEqual(events, ["checkpoint:refreshed"])
})

test("leaves a borrowed sandbox running when checkpointing fails", async () => {
  const { session, events } = createSandbox("refreshed")
  const provider = withCodexAuthCheckpoint(
    providerFor(session),
    async () => {
      throw new Error("checkpoint failed")
    },
    { preserveSandbox: true }
  )

  const wrapped = await provider.createSession()
  await assert.rejects(
    Promise.resolve(wrapped.destroy?.()),
    /checkpoint failed/
  )

  assert.deepEqual(events, [])
})
