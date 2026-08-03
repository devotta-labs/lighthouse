import { readFile, stat } from "node:fs/promises";
import { type NetworkPolicy, Sandbox } from "@vercel/sandbox";
import {
  bootstrapTriageSandbox,
  createExecutionHarness,
  type ExecutionHarnessProvider,
  getVercelAuth,
  TRIAGE_SANDBOX_PORTS,
  TRIAGE_SANDBOX_TIMEOUT_MS,
  TRIAGE_SANDBOX_VCPUS,
} from "@workspace/triage-agent";

interface BridgeRequest {
  operation: string;
  sandboxName: string;
  [key: string]: unknown;
}

async function request(): Promise<BridgeRequest> {
  let source = "";
  for await (const chunk of process.stdin) {
    source += chunk;
  }
  return JSON.parse(source) as BridgeRequest;
}

function stringRecord(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string"
    )
  );
}

async function existingSandbox(name: string): Promise<Sandbox> {
  const auth = getVercelAuth();
  return Sandbox.get({
    ...auth,
    name,
  });
}

async function run(input: BridgeRequest): Promise<Record<string, unknown>> {
  switch (input.operation) {
    case "start": {
      const harness = createExecutionHarness(
        input.harnessProvider as ExecutionHarnessProvider
      );
      const auth = getVercelAuth();
      const sandbox = await Sandbox.create({
        ...auth,
        env: {
          ...stringRecord(input.env),
          ...harness.sandboxEnvironment,
        },
        name: input.sandboxName,
        networkPolicy: input.networkPolicy as NetworkPolicy,
        ports: Array.isArray(input.ports)
          ? (input.ports as number[])
          : [...TRIAGE_SANDBOX_PORTS],
        resources: {
          vcpus:
            typeof input.vcpus === "number"
              ? input.vcpus
              : TRIAGE_SANDBOX_VCPUS,
        },
        runtime: "node24",
        tags: {
          harborSession: input.sandboxName,
          managedBy: "harbor",
        },
        timeout:
          typeof input.timeoutMs === "number"
            ? input.timeoutMs
            : TRIAGE_SANDBOX_TIMEOUT_MS,
      });
      try {
        await bootstrapTriageSandbox(sandbox);
      } catch (error) {
        await sandbox.delete().catch(() => undefined);
        throw error;
      }
      return { sandboxName: sandbox.name };
    }
    case "exec": {
      const sandbox = await existingSandbox(input.sandboxName);
      const command = String(input.command ?? "");
      const user = input.user;
      const isRoot = user === "root" || user === 0 || user === "0";
      const isDefaultUser =
        user === null ||
        user === undefined ||
        user === "vercel-sandbox" ||
        user === 1000 ||
        user === "1000";
      const params = isDefaultUser
        ? {
            args: ["-lc", command],
            cmd: "/bin/sh",
            sudo: false,
          }
        : isRoot
          ? {
              args: ["-lc", command],
              cmd: "/bin/sh",
              sudo: true,
            }
          : {
              args: ["-u", String(user), "--", "/bin/sh", "-lc", command],
              cmd: "sudo",
              sudo: false,
            };
      const result = await sandbox.runCommand({
        ...params,
        ...(typeof input.cwd === "string" ? { cwd: input.cwd } : {}),
        env: stringRecord(input.env),
        ...(typeof input.timeoutMs === "number"
          ? { timeoutMs: input.timeoutMs }
          : {}),
      });
      const [stdout, stderr] = await Promise.all([
        result.stdout(),
        result.stderr(),
      ]);
      return { exitCode: result.exitCode, stderr, stdout };
    }
    case "upload": {
      const sandbox = await existingSandbox(input.sandboxName);
      const sourcePath = String(input.sourcePath);
      const sourceStat = await stat(sourcePath);
      await sandbox.writeFiles([
        {
          content: await readFile(sourcePath),
          mode: sourceStat.mode & 0o777,
          path: String(input.targetPath),
        },
      ]);
      return {};
    }
    case "download": {
      const sandbox = await existingSandbox(input.sandboxName);
      const downloaded = await sandbox.downloadFile(
        { path: String(input.sourcePath) },
        { path: String(input.targetPath) },
        { mkdirRecursive: true }
      );
      if (!downloaded) {
        throw new Error(`Sandbox file not found: ${String(input.sourcePath)}`);
      }
      return { path: downloaded };
    }
    case "network-policy": {
      const sandbox = await existingSandbox(input.sandboxName);
      await sandbox.updateNetworkPolicy(input.networkPolicy as NetworkPolicy);
      return {};
    }
    case "stop": {
      const sandbox = await existingSandbox(input.sandboxName);
      await sandbox.stop();
      return {};
    }
    case "delete": {
      const sandbox = await existingSandbox(input.sandboxName);
      await sandbox.delete();
      return {};
    }
    default:
      throw new Error(`Unsupported bridge operation ${input.operation}`);
  }
}

try {
  const input = await request();
  process.stdout.write(
    `${JSON.stringify({ ok: true, ...(await run(input)) })}\n`
  );
} catch (error) {
  process.stdout.write(
    `${JSON.stringify({
      error: error instanceof Error ? error.message : String(error),
      ok: false,
    })}\n`
  );
  process.exitCode = 1;
}
