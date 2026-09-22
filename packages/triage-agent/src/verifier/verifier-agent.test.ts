import assert from "node:assert/strict";
import test from "node:test";

import type { HarnessV1Session, HarnessV1StartOptions } from "@ai-sdk/harness";
import type { Sandbox } from "@vercel/sandbox";
import type { ExecutionHarnessAdapter } from "@workspace/agent-runtime";

import { createVerifierAgent } from "./verifier-agent.ts";

const AUTH_PATH = "/home/test/.codex/auth.json";

const TEST_AUTH_JSON = '{"tokens":{"access_token":"test-access-token"}}';

const createSandbox = () => {
  const events: string[] = [];
  const files = new Map<string, Buffer>();

  // SAFETY: This isolated SDK fixture is used only through the methods supplied below; no real session is created.
  /* eslint-disable anti-slop/no-chained-type-assertions -- The SDK class has private state; this isolated double supplies only exercised methods. */
  const sandbox = {
    currentSession: () => ({ cwd: "/workspace" }),
    domain: () => "https://sandbox.example.test",
    name: "verifier-auth-test",
    async readFileToBuffer({ path }: { path: string }) {
      const content = files.get(path);

      if (!content) {
        const error = Object.assign(new Error("file not found"), {
          code: "ENOENT",
        });

        throw error;
      }

      return content;
    },
    routes: [{ port: 4000 }],
    async runCommand({ args = [], cmd }: { args?: string[]; cmd: string }) {
      const command = [cmd, ...args].join(" ");
      let stdout = "";

      if (command === 'bash -c printf "%s" "$HOME"') {
        stdout = "/home/test";
      }

      if (command.includes("chmod 600")) {
        events.push("auth-chmod");
      }

      return {
        exitCode: 0,
        stderr: async () => "",
        stdout: async () => stdout,
      };
    },
    async writeFiles(entries: { content: Uint8Array; path: string }[]) {
      for (const entry of entries) {
        files.set(entry.path, Buffer.from(entry.content));

        if (entry.path === AUTH_PATH) {
          events.push("auth-write");
        }
      }
    },
  } as unknown as Sandbox;
  /* eslint-enable anti-slop/no-chained-type-assertions */

  return { events, files, sandbox };
};

const createExecutionHarness = (
  onStart: (options: HarnessV1StartOptions) => void
): ExecutionHarnessAdapter => ({
  harness: {
    builtinTools: {},
    async doStart(options) {
      onStart(options);

      // SAFETY: This isolated SDK fixture is used only through the methods supplied below; no real session is created.
      return {
        async doCompact() {},
        async doContinueTurn() {
          throw new Error("not used");
        },
        async doDestroy() {},
        async doDetach() {
          throw new Error("not used");
        },
        async doPromptTurn() {
          throw new Error("not used");
        },
        async doStop() {
          throw new Error("not used");
        },
        async doSuspendTurn() {
          throw new Error("not used");
        },
        isResume: false,
        sessionId: options.sessionId,
      } as HarnessV1Session;
    },
    harnessId: "verifier-auth-test",
    specificationVersion: "harness-v1",
  },
  provider: "codex",
  sandboxEnvironment: {},
});

test("provisions Codex auth before the verifier harness starts", async () => {
  const { events, files, sandbox } = createSandbox();
  const checkpoints: string[] = [];

  const executionHarness = createExecutionHarness(() => {
    events.push("bridge-start");
    assert.equal(files.get(AUTH_PATH)?.toString(), TEST_AUTH_JSON);
  });

  const agent = createVerifierAgent({
    codexAuth: {
      authJson: TEST_AUTH_JSON,
      checkpoint: async (authJson) => {
        checkpoints.push(authJson);
      },
    },
    executionHarness,
    sandbox,
  });

  const session = await agent.createSession({ sessionId: "provisioned" });

  assert.ok(events.indexOf("auth-write") < events.indexOf("bridge-start"));
  assert.ok(events.indexOf("auth-chmod") < events.indexOf("bridge-start"));
  await session.destroy();
  assert.deepEqual(checkpoints, [TEST_AUTH_JSON]);
});

test("starts the verifier safely when Codex credentials are absent", async () => {
  const { events, files, sandbox } = createSandbox();

  const executionHarness = createExecutionHarness(() => {
    events.push("bridge-start");
    assert.equal(files.has(AUTH_PATH), false);
  });

  const agent = createVerifierAgent({ executionHarness, sandbox });

  const session = await agent.createSession({ sessionId: "unprovisioned" });

  assert.deepEqual(events, ["bridge-start"]);
  await session.destroy();
});
