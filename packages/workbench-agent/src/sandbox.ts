import { Sandbox } from "@vercel/sandbox";
import { getVercelAuth } from "@workspace/agent-runtime";
import { workbenchSandboxName } from "@workspace/backend/workbench";

export {
  workbenchSandboxName,
  workbenchSessionId,
} from "@workspace/backend/workbench";

export const getWorkbenchSandbox = async (runId: string): Promise<Sandbox> =>
  await Sandbox.get({
    ...getVercelAuth(),
    name: workbenchSandboxName(runId),
  });

const isMissingSandboxError = (cause: unknown): boolean => {
  const message = (
    cause instanceof Error ? cause.message : String(cause)
  ).toLowerCase();

  return message.includes("404") || message.includes("not found");
};

export const destroyWorkbenchSandbox = async (runId: string): Promise<void> => {
  try {
    const sandbox = await getWorkbenchSandbox(runId);
    await sandbox.delete();
  } catch (error) {
    if (!isMissingSandboxError(error)) {
      throw error;
    }
  }
};

export const stopWorkbenchSandbox = async (runId: string): Promise<void> => {
  try {
    const sandbox = await getWorkbenchSandbox(runId);
    await sandbox.stop();
  } catch (error) {
    if (!isMissingSandboxError(error)) {
      throw error;
    }
  }
};

export const readWorkbenchCodexAuth = async (
  runId: string
): Promise<string | undefined> => {
  try {
    const sandbox = await getWorkbenchSandbox(runId);
    const home = await sandbox.runCommand("sh", ["-lc", 'printf %s "$HOME"']);
    const homeOutput = await home.stdout();
    const homePath = homeOutput.trim();

    if (home.exitCode !== 0 || !homePath) {
      return;
    }

    const content = await sandbox.readFileToBuffer({
      path: `${homePath}/.codex/auth.json`,
    });

    return content?.toString("utf-8");
  } catch (error) {
    if (!isMissingSandboxError(error)) {
      throw error;
    }
  }
};
