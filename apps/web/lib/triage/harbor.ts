import {
  harborStartRunResponseSchema,
  type harborStartRunSchema,
  triageRunRecordSchema,
} from "@workspace/backend/triage-schemas";
import { responseError } from "@workspace/backend/validation";
import type { TriageRunRecord } from "@workspace/triage-agent";
import type { z } from "zod";

const DEFAULT_CONVEX_SITE_URL = "http://127.0.0.1:3211";

function convexSiteUrl(): string {
  return (
    process.env.NEXT_PUBLIC_CONVEX_SITE_URL ?? DEFAULT_CONVEX_SITE_URL
  ).replace(/\/+$/, "");
}

async function harborServiceRequest(
  path: string,
  apiKey: string,
  init: RequestInit
): Promise<Response> {
  return await fetch(`${convexSiteUrl()}${path}`, {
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
  permission: "start" | "read"
): Promise<boolean> {
  const response = await harborServiceRequest(
    "/service/triage/authorize",
    apiKey,
    {
      body: JSON.stringify({ permission }),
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
    throw new Error(
      `Harbor authorization failed: ${await responseError(response, response.statusText)}`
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
    throw new Error(
      `Harbor authorization failed: ${await responseError(response, response.statusText)}`
    );
  }
  return triageRunRecordSchema.parse(await response.json());
}
