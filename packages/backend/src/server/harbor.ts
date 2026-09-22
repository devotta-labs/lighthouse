import { eq } from "drizzle-orm";
import { z } from "zod";

import { getAuth, HARBOR_API_KEY_CONFIG_ID } from "../auth";
import type { Db } from "../db/client";
import { getDb, withTransaction } from "../db/client";
import { tickets, triageRuns } from "../db/schema";
import {
  harborAuthorizationSchema,
  harborStartRunSchema,
} from "../triage-schemas";
import { requireHarnessEnabled } from "../trpc/routers/harness-settings";
import {
  getTriageRun,
  hasWorkflow,
  triageRunArtifacts,
  triageRunView,
} from "../trpc/routers/runs";

type HarborPermission = "start" | "read";

export interface HarborErrorResponse {
  body: { error: string };
  status: 400 | 401 | 404;
}

export type HarborResponse<Body, Status extends number = 200> =
  | { body: Body; status: Status }
  | HarborErrorResponse;

type HarborStartRun = z.infer<typeof harborStartRunSchema>;

const runIdSchema = z.uuid();

const failure = (
  status: HarborErrorResponse["status"],
  error: string
): HarborErrorResponse => ({ body: { error }, status });

const unauthorized = (message = "Invalid Harbor API key.") =>
  failure(401, message);

const normalizeApiKey = (apiKey: string | null | undefined): string | null =>
  apiKey?.trim() || null;

const isAuthorized = async (
  apiKey: string,
  permission: HarborPermission
): Promise<boolean> => {
  const result = await getAuth().api.verifyApiKey({
    body: {
      configId: HARBOR_API_KEY_CONFIG_ID,
      key: apiKey,
      permissions: { triage: [permission] },
    },
  });

  return result.valid === true;
};

const updateHarborTicket = async (
  db: Db,
  ticketId: string,
  ticket: HarborStartRun["ticket"]
): Promise<string> => {
  await db
    .update(tickets)
    .set({
      issueType: ticket.issueType ?? null,
      jiraUrl: ticket.jiraUrl,
      summary: ticket.summary,
    })
    .where(eq(tickets.id, ticketId));

  return ticketId;
};

const insertHarborTicket = async (
  db: Db,
  ticket: HarborStartRun["ticket"]
): Promise<string> => {
  const [created] = await db
    .insert(tickets)
    .values({
      issueType: ticket.issueType ?? null,
      jiraKey: ticket.jiraKey,
      jiraUrl: ticket.jiraUrl,
      participantUserIds: [],
      status: "open",
      statusChangedAt: Date.now(),
      summary: ticket.summary,
    })
    .returning({ id: tickets.id });

  if (!created) {
    throw new Error("Could not create ticket");
  }

  return created.id;
};

export const startHarborRunInDb = async (
  db: Db,
  args: HarborStartRun
): Promise<{ runId: string; ticketId: string }> =>
  await withTransaction(db, async (tx) => {
    await requireHarnessEnabled(tx, args.harness);

    const [existingTicket] = await tx
      .select()
      .from(tickets)
      .where(eq(tickets.jiraKey, args.ticket.jiraKey))
      .limit(1);

    const participantUserIds = existingTicket?.participantUserIds ?? [];

    const ticketId = existingTicket
      ? await updateHarborTicket(tx, existingTicket.id, args.ticket)
      : await insertHarborTicket(tx, args.ticket);

    const [run] = await tx
      .insert(triageRuns)
      .values({
        harness: args.harness,
        skipVerifier: true,
        stages: {
          triage: { status: "pending" },
          verifier: { status: "skipped" },
        },
        status: "queued",
        ticketId,
        ticketSnapshot: args.ticketSnapshot,
        workflowCapabilityHash: args.workflowCapabilityHash,
      })
      .returning({ id: triageRuns.id });

    if (!run) {
      throw new Error("Could not start run");
    }

    await tx
      .update(tickets)
      .set({
        latestHarness: args.harness,
        latestRunId: run.id,
        participantUserIds,
        status: "queued",
        statusChangedAt: Date.now(),
        statusSource: "agent",
      })
      .where(eq(tickets.id, ticketId));

    return { runId: run.id, ticketId };
  });

export const getHarborRunRecord = async (db: Db, runId: string) => {
  const run = await getTriageRun(db, runId);

  if (!run) {
    return null;
  }

  return {
    artifacts: await triageRunArtifacts(db, runId),
    run: triageRunView(run),
  };
};

export type HarborRunRecord = NonNullable<
  Awaited<ReturnType<typeof getHarborRunRecord>>
>;

export const authorizeHarbor = async ({
  apiKey: rawApiKey,
  body,
  db = getDb(),
}: {
  apiKey: string | null | undefined;
  body: unknown;
  db?: Db;
}): Promise<HarborResponse<{ authorized: true }>> => {
  const apiKey = normalizeApiKey(rawApiKey);

  if (!apiKey) {
    return unauthorized("Missing Harbor API key.");
  }

  const parsed = harborAuthorizationSchema.safeParse(body);

  if (!parsed.success) {
    return failure(
      400,
      parsed.error.issues[0]?.path[0] === "workflowRunId"
        ? "Invalid workflow access request."
        : "Permission must be start or read."
    );
  }

  if (!(await isAuthorized(apiKey, parsed.data.permission))) {
    return unauthorized();
  }

  if (
    parsed.data.workflowRunId !== undefined &&
    !(await hasWorkflow(db, parsed.data.workflowRunId))
  ) {
    return failure(404, "Triage workflow not found.");
  }

  return { body: { authorized: true }, status: 200 };
};

export const startHarborRun = async ({
  apiKey: rawApiKey,
  body,
  db = getDb(),
}: {
  apiKey: string | null | undefined;
  body: unknown;
  db?: Db;
}): Promise<HarborResponse<{ runId: string; ticketId: string }, 201>> => {
  const apiKey = normalizeApiKey(rawApiKey);

  if (!apiKey) {
    return unauthorized("Missing Harbor API key.");
  }

  if (!(await isAuthorized(apiKey, "start"))) {
    return unauthorized();
  }

  const parsed = harborStartRunSchema.safeParse(body);

  if (!parsed.success) {
    return failure(400, "Invalid triage run payload.");
  }

  return { body: await startHarborRunInDb(db, parsed.data), status: 201 };
};

export const getHarborRun = async ({
  apiKey: rawApiKey,
  db = getDb(),
  runId,
}: {
  apiKey: string | null | undefined;
  db?: Db;
  runId: string | null | undefined;
}): Promise<HarborResponse<HarborRunRecord>> => {
  const apiKey = normalizeApiKey(rawApiKey);

  if (!apiKey) {
    return unauthorized("Missing Harbor API key.");
  }

  if (!(await isAuthorized(apiKey, "read"))) {
    return unauthorized();
  }

  if (!runId) {
    return failure(400, "Missing run id.");
  }

  const parsedRunId = runIdSchema.safeParse(runId);

  if (!parsedRunId.success) {
    return failure(400, "Invalid run id.");
  }

  const record = await getHarborRunRecord(db, parsedRunId.data);

  return record
    ? { body: record, status: 200 }
    : failure(404, "Run not found.");
};
