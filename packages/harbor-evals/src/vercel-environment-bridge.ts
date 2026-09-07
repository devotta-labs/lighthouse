import { readFile, stat } from "node:fs/promises";
import { Sandbox } from "@vercel/sandbox";
import {
  bootstrapTriageSandbox,
  createExecutionHarness,
  getVercelAuth,
  TRIAGE_SANDBOX_PORTS,
  TRIAGE_SANDBOX_TIMEOUT_MS,
  TRIAGE_SANDBOX_VCPUS,
} from "@workspace/triage-agent";
import { type BridgeRequest, bridgeRequestSchema } from "./bridge-schema.ts";

async function request(): Promise<BridgeRequest> {
  let source = "";
  for await (const chunk of process.stdin) {
    source += chunk;
  }
  return bridgeRequestSchema.parse(JSON.parse(source));
}

async function existingSandbox(name: string): Promise<Sandbox> {
  const auth = getVercelAuth();
  return Sandbox.get({
    ...auth,
    name,
  });
}

async function run(input: BridgeRequest) {
  // biome-ignore lint/style/useDefaultSwitchClause: The parsed operation union is exhaustive.
  switch (input.operation) {
    case "start": {
      const harness = createExecutionHarness(input.harnessProvider);
      const auth = getVercelAuth();
      const sandbox = await Sandbox.create({
        ...auth,
        env: {
          ...input.env,
          ...harness.sandboxEnvironment,
        },
        name: input.sandboxName,
        networkPolicy: input.networkPolicy,
        ports: input.ports ?? [...TRIAGE_SANDBOX_PORTS],
        resources: {
          vcpus: input.vcpus ?? TRIAGE_SANDBOX_VCPUS,
        },
        runtime: "node24",
        tags: {
          harborSession: input.sandboxName,
          managedBy: "harbor",
        },
        timeout: input.timeoutMs ?? TRIAGE_SANDBOX_TIMEOUT_MS,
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
      const command = input.command;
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
        cwd: input.cwd,
        env: input.env,
        timeoutMs: input.timeoutMs,
      });
      const [stdout, stderr] = await Promise.all([
        result.stdout(),
        result.stderr(),
      ]);
      return { exitCode: result.exitCode, stderr, stdout };
    }
    case "upload": {
      const sandbox = await existingSandbox(input.sandboxName);
      const sourcePath = input.sourcePath;
      const sourceStat = await stat(sourcePath);
      await sandbox.writeFiles([
        {
          content: await readFile(sourcePath),
          mode: sourceStat.mode & 0o777,
          path: input.targetPath,
        },
      ]);
      return {};
    }
    case "download": {
      const sandbox = await existingSandbox(input.sandboxName);
      const downloaded = await sandbox.downloadFile(
        { path: input.sourcePath },
        { path: input.targetPath },
        { mkdirRecursive: true }
      );
      if (!downloaded) {
        throw new Error(`Sandbox file not found: ${input.sourcePath}`);
      }
      return { path: downloaded };
    }
    case "network-policy": {
      const sandbox = await existingSandbox(input.sandboxName);
      await sandbox.updateNetworkPolicy(input.networkPolicy);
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
