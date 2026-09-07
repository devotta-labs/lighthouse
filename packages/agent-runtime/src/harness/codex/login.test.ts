import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
const runner = fileURLToPath(new URL("./login-runner.mjs", import.meta.url));
const fixture = `#!${process.execPath}
import { createInterface } from 'node:readline';
import { writeFile } from 'node:fs/promises';
const send = (value) => process.stdout.write(JSON.stringify(value) + '\\n');
const requests = [];
for await (const line of createInterface({ input: process.stdin })) {
  const request = JSON.parse(line);
  requests.push(request);
  if (request.id === 1) send({ id: 1, result: {} });
  if (request.id === 2) {
    if (process.env.TEST_CODEX_MODE === 'error') {
      send({ id: 2, error: { message: 'sensitive-token-must-not-escape' } });
      continue;
    }
    send({ id: 2, result: { type: 'chatgptDeviceCode', loginId: 'native-login', userCode: 'ABCD-1234', verificationUrl: 'https://auth.openai.com/codex/device' } });
    if (process.env.TEST_CODEX_MODE === 'timeout') continue;
    send({ method: 'account/login/completed', params: { loginId: 'unrelated', success: false } });
    await writeFile(process.env.CODEX_HOME + '/auth.json', 'opaque-native-credential');
    send({ method: 'account/login/completed', params: { loginId: 'native-login', success: true } });
  }
  if (request.id === 3) {
    await writeFile(process.env.CODEX_LOGIN_DIRECTORY + '/requests.json', JSON.stringify(requests));
    send({ id: 3, result: { account: { type: 'chatgpt', email: 'operator@example.com', planType: 'pro' } } });
  }
}
`;

async function exercise(mode: "success" | "error" | "timeout") {
  const directory = await mkdtemp(join(tmpdir(), "codex-login-test-"));
  try {
    const cli = join(directory, "codex.mjs");
    await writeFile(cli, fixture, { mode: 0o700 });
    const output = await run(process.execPath, [runner, cli], {
      env: {
        ...process.env,
        CODEX_LOGIN_DIRECTORY: directory,
        CODEX_LOGIN_TIMEOUT_MS: mode === "timeout" ? "500" : "4000",
        TEST_CODEX_MODE: mode,
      },
      timeout: 8000,
    });
    const status: unknown = JSON.parse(
      await readFile(join(directory, "status.json"), "utf8")
    );
    const auth = await readFile(
      join(directory, "home/auth.json"),
      "utf8"
    ).catch(() => null);
    const requests: unknown = await readFile(
      join(directory, "requests.json"),
      "utf8"
    )
      .then(JSON.parse)
      .catch(() => null);
    return { ...output, status, auth, requests };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

test("native device login completes without starting a model turn or exposing credentials", async () => {
  const result = await exercise("success");
  assert.deepEqual(result.status, {
    status: "authenticated",
    email: "operator@example.com",
    planType: "pro",
  });
  assert.equal(result.auth, "opaque-native-credential");
  assert.equal(result.stdout, "");
  assert.equal(result.stderr, "");
  assert.deepEqual(result.requests, [
    {
      id: 1,
      method: "initialize",
      params: { clientInfo: { name: "lighthouse_login", version: "1.0.0" } },
    },
    { method: "initialized", params: {} },
    {
      id: 2,
      method: "account/login/start",
      params: { type: "chatgptDeviceCode" },
    },
    { id: 3, method: "account/read", params: { refreshToken: false } },
  ]);
});

test("native login errors are redacted and incomplete credentials are removed", async () => {
  const result = await exercise("error");
  assert.deepEqual(result.status, { status: "failed" });
  assert.equal(result.auth, null);
  assert.equal(result.stdout, "");
  assert.equal(result.stderr, "");
});

test("abandoned login attempts time out and remove their credential directory", async () => {
  const result = await exercise("timeout");
  assert.deepEqual(result.status, { status: "failed" });
  assert.equal(result.auth, null);
});
