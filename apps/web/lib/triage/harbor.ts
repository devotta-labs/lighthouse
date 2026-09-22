import {
  authorizeHarbor,
  getHarborRun,
  startHarborRun,
} from "@workspace/backend/server/harbor";
import type { HarborResponse } from "@workspace/backend/server/harbor";
import type { harborStartRunSchema } from "@workspace/backend/triage-schemas";
import {
  harborStartRunResponseSchema,
  triageRunRecordSchema,
} from "@workspace/backend/triage-schemas";
import type { TriageRunRecord } from "@workspace/triage-agent";
import type { z } from "zod";

const SUCCESS_STATUS_LIMIT = 300;

const NOT_FOUND_STATUS = 404;

export class HarborRequestError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(`Harbor request failed: ${message}`);
    this.name = "HarborRequestError";
    this.status = status;
  }
}

const isSuccess = <Body, Status extends number>(
  response: HarborResponse<Body, Status>
): response is { body: Body; status: Status } =>
  response.status < SUCCESS_STATUS_LIMIT;

export const authorizeHarborApiKey = async (
  apiKey: string,
  permission: "start" | "read",
  workflowRunId?: string
): Promise<boolean> =>
  isSuccess(
    await authorizeHarbor({ apiKey, body: { permission, workflowRunId } })
  );

export const startHarborTriageRun = async ({
  apiKey,
  ticket,
  ticketSnapshot,
  harness,
  workflowCapabilityHash,
}: z.infer<typeof harborStartRunSchema> & { apiKey: string }) => {
  const response = await startHarborRun({
    apiKey,
    body: { harness, ticket, ticketSnapshot, workflowCapabilityHash },
  });

  if (!isSuccess(response)) {
    throw new HarborRequestError(response.status, response.body.error);
  }

  return harborStartRunResponseSchema.parse(response.body);
};

export const getHarborTriageRun = async (
  apiKey: string,
  runId: string
): Promise<TriageRunRecord | null> => {
  const response = await getHarborRun({ apiKey, runId });

  if (response.status === NOT_FOUND_STATUS) {
    return null;
  }

  if (!isSuccess(response)) {
    throw new HarborRequestError(response.status, response.body.error);
  }

  return triageRunRecordSchema.parse(response.body);
};
