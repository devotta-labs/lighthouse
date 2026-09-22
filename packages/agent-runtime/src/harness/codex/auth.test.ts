import assert from "node:assert/strict";
import test from "node:test";

import type {
  HarnessV1NetworkSandboxSession,
  HarnessV1SandboxProvider,
} from "@ai-sdk/harness";

import { provisionCodexAuth, withCodexAuthCheckpoint } from "./auth.ts";

const createSandbox = (initialAuth?: string) => {
  const files = new Map<string, string>();
  const events: string[] = [];
  const authPath = "/home/test/.codex/auth.json";

  if (initialAuth) {
    files.set(authPath, initialAuth);
  }

  // SAFETY: This isolated SDK fixture is used only through the methods supplied below; no real session is created.
  /* eslint-disable anti-slop/no-chained-type-assertions -- SDK private state cannot be constructed in this isolated fixture; every exercised method is supplied. */
  const session = {
    defaultWorkingDirectory: "/workspace",
    async destroy() {
      events.push("destroy");
    },
    async getPortUrl() {
      return "https://example.test";
    },
    id: "test-sandbox",
    ports: [4000],
    async readTextFile({ path }: { path: string }) {
      return files.get(path) ?? null;
    },
    restricted() {
      return this;
    },
    async run({ command }: { command: string }) {
      if (command === 'printf "%s" "$HOME"') {
        return { exitCode: 0, stderr: "", stdout: "/home/test" };
      }

      return { exitCode: 0, stderr: "", stdout: "" };
    },
    async stop() {
      events.push("stop");
    },
    async writeTextFile({ path, content }: { path: string; content: string }) {
      files.set(path, content);
    },
  } as unknown as HarnessV1NetworkSandboxSession;
  /* eslint-enable anti-slop/no-chained-type-assertions */

  return { authPath, events, files, session };
};

const providerFor = (
  session: HarnessV1NetworkSandboxSession
): HarnessV1SandboxProvider => ({
  async createSession() {
    return session;
  },
  providerId: "test",
  specificationVersion: "harness-sandbox-v1",
});

test("provisions auth.json once without overwriting a resumed sandbox", async () => {
  const { session, files, authPath } = createSandbox();

  await provisionCodexAuth({
    authJson: "first",
    session: session.restricted(),
  });
  await provisionCodexAuth({
    authJson: "stale",
    session: session.restricted(),
  });

  assert.equal(files.get(authPath), "first");
});

test("checkpoints auth.json before destroying the sandbox", async () => {
  const { session, events } = createSandbox("refreshed");

  const provider = withCodexAuthCheckpoint(
    providerFor(session),
    async (authJson) => {
      events.push(`checkpoint:${authJson}`);
    }
  );

  const wrapped = await provider.createSession();
  await wrapped.destroy?.();

  assert.deepEqual(events, ["checkpoint:refreshed", "destroy"]);
});

test("stops rather than destroys when checkpointing fails", async () => {
  const { session, events } = createSandbox("refreshed");

  const provider = withCodexAuthCheckpoint(providerFor(session), async () => {
    throw new Error("checkpoint failed");
  });

  const wrapped = await provider.createSession();
  await assert.rejects(
    Promise.resolve(wrapped.destroy?.()),
    /checkpoint failed/u
  );

  assert.deepEqual(events, ["stop"]);
});

test("checkpoints auth without destroying a borrowed sandbox", async () => {
  const { session, events } = createSandbox("refreshed");

  const provider = withCodexAuthCheckpoint(
    providerFor(session),
    async (authJson) => {
      events.push(`checkpoint:${authJson}`);
    },
    { preserveSandbox: true }
  );

  const wrapped = await provider.createSession();
  await wrapped.destroy?.();

  assert.deepEqual(events, ["checkpoint:refreshed"]);
});

test("leaves a borrowed sandbox running when checkpointing fails", async () => {
  const { session, events } = createSandbox("refreshed");

  const provider = withCodexAuthCheckpoint(
    providerFor(session),
    async () => {
      throw new Error("checkpoint failed");
    },
    { preserveSandbox: true }
  );

  const wrapped = await provider.createSession();
  await assert.rejects(
    Promise.resolve(wrapped.destroy?.()),
    /checkpoint failed/u
  );

  assert.deepEqual(events, []);
});
