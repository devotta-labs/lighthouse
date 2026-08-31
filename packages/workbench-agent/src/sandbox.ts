import { Sandbox } from "@vercel/sandbox";
import { getVercelAuth } from "@workspace/agent-runtime";

export const workbenchSessionId = (runId: string): string =>
  `workbench-${runId}`;

export const workbenchSandboxName = (runId: string): string =>
  `ai-sdk-harness-session-${workbenchSessionId(runId)}`;

export const getWorkbenchSandbox = async (name: string): Promise<Sandbox> =>
  await Sandbox.get({ ...getVercelAuth(), name });

export const destroyWorkbenchSandbox = async (
  name: string | undefined
): Promise<void> => {
  if (!name) {
    return;
  }
  const sandbox = await getWorkbenchSandbox(name);
  await sandbox.delete();
};

export const stopWorkbenchSandbox = async (
  name: string | undefined
): Promise<void> => {
  if (!name) {
    return;
  }
  const sandbox = await getWorkbenchSandbox(name);
  await sandbox.stop();
};

export const readWorkbenchCodexAuth = async (
  name: string
): Promise<string | undefined> => {
  const sandbox = await getWorkbenchSandbox(name);
  const home = await sandbox.runCommand("sh", ["-lc", 'printf %s "$HOME"']);
  const homePath = (await home.stdout()).trim();
  if (home.exitCode !== 0 || !homePath) {
    return;
  }
  const content = await sandbox.readFileToBuffer({
    path: `${homePath}/.codex/auth.json`,
  });
  return content?.toString("utf8");
};
