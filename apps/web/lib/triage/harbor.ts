import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import type {
  ExecutionHarnessProvider,
  TicketSnapshot,
  TriageRunRecord,
} from "@workspace/triage-agent";

import { getConvexSiteUrl } from "@/lib/convex-url";

export class HarborRequestError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(`Harbor request failed: ${message}`);
    this.status = status;
  }
}

async function harborServiceRequest(
  path: string,
  apiKey: string,
  init: RequestInit
): Promise<Response> {
  return await fetch(`${getConvexSiteUrl().replace(/\/+$/, "")}${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      ...init.headers,
      "x-api-key": apiKey,
    },
  });
}

async function responseError(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as {
    error?: unknown;
  } | null;
  return typeof body?.error === "string" ? body.error : response.statusText;
}

export async function authorizeHarborApiKey(
  apiKey: string,
  permission: "start" | "read",
  workflowRunId?: string
): Promise<boolean> {
  const response = await harborServiceRequest(
    "/service/triage/authorize",
    apiKey,
    {
      body: JSON.stringify({ permission, workflowRunId }),
      headers: { "content-type": "application/json" },
      method: "POST",
    }
  );
  return response.ok;
}

export async function startHarborTriageRun({
  apiKey,
  ticket,
  ticketSnapshot,
  harness,
  workflowCapabilityHash,
}: {
  apiKey: string;
  ticket: {
    jiraKey: string;
    summary: string;
    jiraUrl: string;
    issueType?: string;
  };
  ticketSnapshot: TicketSnapshot;
  harness: ExecutionHarnessProvider;
  workflowCapabilityHash: string;
}): Promise<{ ticketId: Id<"tickets">; runId: Id<"triageRuns"> }> {
  const response = await harborServiceRequest("/service/triage/runs", apiKey, {
    body: JSON.stringify({
      harness,
      ticket,
      ticketSnapshot,
      workflowCapabilityHash,
    }),
    headers: { "content-type": "application/json" },
    method: "POST",
  });
  if (!response.ok) {
    throw new HarborRequestError(
      response.status,
      await responseError(response)
    );
  }
  return (await response.json()) as {
    ticketId: Id<"tickets">;
    runId: Id<"triageRuns">;
  };
}

export async function getHarborTriageRun(
  apiKey: string,
  runId: string
): Promise<TriageRunRecord | null> {
  const response = await harborServiceRequest(
    `/service/triage/runs/${encodeURIComponent(runId)}`,
    apiKey,
    { method: "GET" }
  );
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new HarborRequestError(
      response.status,
      await responseError(response)
    );
  }
  return (await response.json()) as TriageRunRecord;
}
