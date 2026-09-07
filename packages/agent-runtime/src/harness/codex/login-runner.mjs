import { spawn } from "node:child_process";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";

// This process only performs native Codex authentication. It never starts a turn.
const directory = process.env.CODEX_LOGIN_DIRECTORY ?? process.cwd();
const authHome = join(directory, "home");
const statusFile = join(directory, "status.json");
await mkdir(authHome, { recursive: true, mode: 0o700 });
await writeFile(
  join(authHome, "config.toml"),
  'cli_auth_credentials_store = "file"\nforced_login_method = "chatgpt"\n',
  { mode: 0o600 }
);

const writeStatus = async (status) => {
  await writeFile(`${statusFile}.tmp`, JSON.stringify(status), { mode: 0o600 });
  await rename(`${statusFile}.tmp`, statusFile);
};

await writeStatus({ status: "starting" });
const child = spawn(
  process.argv[2] ?? "./node_modules/.bin/codex",
  ["app-server"],
  {
    env: { ...process.env, CODEX_HOME: authHome },
    // Do not capture or expose native auth logs, which may contain sensitive data.
    stdio: ["pipe", "pipe", "ignore"],
  }
);
const lines = createInterface({ input: child.stdout });
let succeeded = false;
let loginId;
let processError;
child.on("error", (error) => {
  processError = error;
  lines.close();
});
child.stdin.on("error", () => lines.close());
const timeout = setTimeout(
  () => child.kill(),
  Number(process.env.CODEX_LOGIN_TIMEOUT_MS ?? 12 * 60 * 1000)
);
const send = (message) => child.stdin.write(`${JSON.stringify(message)}\n`);

try {
  send({
    id: 1,
    method: "initialize",
    params: { clientInfo: { name: "lighthouse_login", version: "1.0.0" } },
  });
  for await (const line of lines) {
    const message = JSON.parse(line);
    if (message.error) {
      throw new Error("Native sign-in failed");
    }
    if (message.id === 1) {
      send({ method: "initialized", params: {} });
      send({
        id: 2,
        method: "account/login/start",
        params: { type: "chatgptDeviceCode" },
      });
    } else if (message.id === 2) {
      const result = message.result;
      if (
        result?.type !== "chatgptDeviceCode" ||
        typeof result.loginId !== "string" ||
        typeof result.userCode !== "string" ||
        result.verificationUrl !== "https://auth.openai.com/codex/device"
      ) {
        throw new Error("Unexpected native login response");
      }
      loginId = result.loginId;
      await writeStatus({
        status: "awaitingSignIn",
        userCode: result.userCode,
        verificationUrl: result.verificationUrl,
      });
    } else if (
      message.method === "account/login/completed" &&
      loginId &&
      message.params?.loginId === loginId
    ) {
      if (message.params.success !== true) {
        throw new Error("Native sign-in failed");
      }
      send({ id: 3, method: "account/read", params: { refreshToken: false } });
    } else if (message.id === 3) {
      const account = message.result?.account;
      if (
        account?.type !== "chatgpt" ||
        !(account.email === null || typeof account.email === "string") ||
        typeof account.planType !== "string"
      ) {
        throw new Error("ChatGPT account was not authenticated");
      }
      await writeStatus({
        status: "authenticated",
        email: account.email,
        planType: account.planType,
      });
      succeeded = true;
      break;
    }
  }
  if (processError || !succeeded) {
    throw new Error("Native sign-in ended before completion");
  }
} catch {
  await writeStatus({ status: "failed" });
} finally {
  clearTimeout(timeout);
  lines.close();
  child.kill();
  if (!succeeded) {
    await rm(authHome, { recursive: true, force: true });
  }
}
