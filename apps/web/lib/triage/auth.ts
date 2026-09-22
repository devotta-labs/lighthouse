import { api } from "@workspace/backend/convex/_generated/api";

import { fetchAuthQuery, getToken } from "@/lib/auth-server";
import { requireCurrentUser } from "@/lib/current-user-server";
import { authorizeHarborApiKey } from "@/lib/triage/harbor";

export const requireTriagePageAuthentication = async () =>
  await requireCurrentUser();

export type TriagePrincipal =
  | { kind: "user"; authToken: string }
  | { kind: "harbor"; apiKey: string };

// Select credentials once. The Convex data operation validates the JWT or API
// key and its permissions before doing any work; this is not an access check.
export const getTriagePrincipal = async (
  request: Request
): Promise<TriagePrincipal | null> => {
  const apiKey = request.headers.get("x-api-key")?.trim();

  if (apiKey) {
    return { apiKey, kind: "harbor" };
  }

  const authToken = await getToken();

  return authToken ? { authToken, kind: "user" } : null;
};

// Workflow storage lives outside Convex. Verify both credentials and the
// triage run before reading a result or opening its stream.
export const authorizeTriageWorkflowRequest = async (
  request: Request,
  workflowRunId: string
): Promise<boolean> => {
  const apiKey = request.headers.get("x-api-key")?.trim();

  if (apiKey) {
    return await authorizeHarborApiKey(apiKey, "read", workflowRunId);
  }

  return await fetchAuthQuery(api.runs.canAccessWorkflow, { workflowRunId });
};
