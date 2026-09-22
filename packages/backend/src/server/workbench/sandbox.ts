import { APIError, Sandbox } from "@vercel/sandbox";

import { workbenchSandboxName } from "../../workbench";

const getVercelAuth = () => {
  const projectId = process.env.VERCEL_PROJECT_ID;
  const teamId = process.env.VERCEL_TEAM_ID;
  const token = process.env.VERCEL_TOKEN;

  if (!(projectId && teamId && token)) {
    throw new Error("Vercel Sandbox credentials are not configured");
  }

  return { projectId, teamId, token };
};

export const getWorkbenchSandbox = async (
  runId: string,
  signal?: AbortSignal
): Promise<Sandbox> =>
  await Sandbox.get({
    ...getVercelAuth(),
    name: workbenchSandboxName(runId),
    resume: false,
    signal,
  });

export const isMissingSandboxError = (cause: unknown): boolean =>
  cause instanceof APIError &&
  (cause.response.status === 404 || cause.response.status === 410);

export const errorMessage = (cause: unknown): string =>
  cause instanceof Error ? cause.message : String(cause);
