import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { APIError, Sandbox } from "@vercel/sandbox";
import { getVercelAuth } from "../../sandbox/credentials.ts";

// Matches the Codex SDK bundled by @ai-sdk/harness-codex 1.0.56.
const CODEX_LOGIN_CLI_VERSION = "0.144.5";
const LOGIN_DIRECTORY = "/vercel/sandbox/codex-login";
export const CODEX_LOGIN_AUTH_FILE = `${LOGIN_DIRECTORY}/home/auth.json`;
export const CODEX_LOGIN_STATUS_FILE = `${LOGIN_DIRECTORY}/status.json`;

export async function createCodexLoginSandbox({
  name,
  timeout,
}: {
  name: string;
  timeout: number;
}): Promise<Sandbox> {
  const runner = await readFile(
    join(dirname(fileURLToPath(import.meta.url)), "login-runner.mjs")
  );
  const sandbox = await Sandbox.create({
    ...getVercelAuth(),
    name,
    runtime: "node24",
    timeout,
    // Login credentials must never be included in a resume snapshot.
    persistent: false,
  });
  try {
    const install = await sandbox.runCommand(
      "npm",
      ["install", "--no-save", `@openai/codex@${CODEX_LOGIN_CLI_VERSION}`],
      { timeoutMs: 90_000 }
    );
    if (install.exitCode !== 0) {
      throw new Error("Could not install Codex for sign-in. Try again.");
    }
    await sandbox.writeFiles([
      { path: `${LOGIN_DIRECTORY}/runner.mjs`, content: runner },
    ]);
    await sandbox.runCommand({
      cmd: "node",
      args: [`${LOGIN_DIRECTORY}/runner.mjs`],
      detached: true,
      env: { CODEX_LOGIN_DIRECTORY: LOGIN_DIRECTORY },
    });
    return sandbox;
  } catch (error) {
    await sandbox.delete();
    throw error;
  }
}

export async function getCodexLoginSandbox(name: string): Promise<Sandbox> {
  return await Sandbox.get({ ...getVercelAuth(), name });
}

export async function deleteCodexLoginSandbox(name: string): Promise<void> {
  try {
    const sandbox = await getCodexLoginSandbox(name);
    await sandbox.delete();
  } catch (error) {
    if (!(error instanceof APIError && error.response.status === 404)) {
      throw error;
    }
  }
}
