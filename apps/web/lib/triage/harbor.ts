import {
  harborStartRunResponseSchema,
  type harborStartRunSchema,
  triageRunRecordSchema,
} from "@workspace/backend/triage-schemas";
import { responseError } from "@workspace/backend/validation";
import type { TriageRunRecord } from "@workspace/triage-agent";
import type { z } from "zod";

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
}: z.infer<typeof harborStartRunSchema> & { apiKey: string }) {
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
      await responseError(response, response.statusText)
    );
  }
  return harborStartRunResponseSchema.parse(await response.json());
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
      await responseError(response, response.statusText)
    );
  }
  return triageRunRecordSchema.parse(await response.json());
}
