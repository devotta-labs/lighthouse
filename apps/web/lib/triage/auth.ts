import { getSession } from "@/lib/auth-server";
import { requireCurrentUser } from "@/lib/current-user-server";
import { authorizeHarborApiKey } from "@/lib/triage/harbor";
import { serverCaller } from "@/lib/trpc/server";

export const requireTriagePageAuthentication = async () =>
  await requireCurrentUser();

export type TriagePrincipal =
  | { kind: "user" }
  | { kind: "harbor"; apiKey: string };

export const getTriagePrincipal = async (
  request: Request
): Promise<TriagePrincipal | null> => {
  const apiKey = request.headers.get("x-api-key")?.trim();

  if (apiKey) {
    return { apiKey, kind: "harbor" };
  }

  return (await getSession()) ? { kind: "user" } : null;
};

export const authorizeTriageWorkflowRequest = async (
  request: Request,
  workflowRunId: string
): Promise<boolean> => {
  const apiKey = request.headers.get("x-api-key")?.trim();

  if (apiKey) {
    return await authorizeHarborApiKey(apiKey, "read", workflowRunId);
  }

  const caller = await serverCaller();

  return await caller.runs.canAccessWorkflow({ workflowRunId });
};
