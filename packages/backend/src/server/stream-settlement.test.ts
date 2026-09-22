import { eq } from "drizzle-orm";
import { expect, test } from "vitest";

import {
  tickets,
  triageRuns,
  workbenchRuns,
  workbenchTurns,
} from "../db/schema";
import { createTestDb } from "../testing/test-db";
import {
  isTriageStageSettled,
  isWorkbenchTurnSettled,
} from "./stream-settlement";

test("a workbench turn settles once it leaves queued and running", async () => {
  const db = await createTestDb();

  const [run] = await db
    .insert(workbenchRuns)
    .values({
      harness: "claude-code",
      prompt: "work",
      startedByName: "Admin",
      startedByUserId: "user-1",
      status: "running",
    })
    .returning({ id: workbenchRuns.id });

  const [turn] = await db
    .insert(workbenchTurns)
    .values({
      index: 1,
      prompt: "work",
      runId: run?.id ?? "",
      startedAt: Date.now(),
      status: "running",
    })
    .returning({ id: workbenchTurns.id });

  const turnId = turn?.id ?? "";

  expect(await isWorkbenchTurnSettled(db, turnId)).toBe(false);

  await db
    .update(workbenchTurns)
    .set({ status: "finished" })
    .where(eq(workbenchTurns.id, turnId));

  expect(await isWorkbenchTurnSettled(db, turnId)).toBe(true);
});

test("a triage stage settles when it completes or the run finishes", async () => {
  const db = await createTestDb();
  const workflowRunId = "workflow-1";

  const [ticket] = await db
    .insert(tickets)
    .values({
      jiraKey: "DHIS2-1",
      jiraUrl: "https://dhis2.atlassian.net/browse/DHIS2-1",
      status: "open",
      summary: "Example",
    })
    .returning({ id: tickets.id });

  await db.insert(triageRuns).values({
    harness: "codex",
    stages: {
      triage: { status: "pending" },
      verifier: { status: "running" },
    },
    status: "running",
    ticketId: ticket?.id ?? "",
    ticketSnapshot: {
      affectedVersions: [],
      comments: [],
      description: "Example",
      summary: "Example",
    },
    workflowRunId,
  });

  expect(await isTriageStageSettled(db, workflowRunId, "verifier")).toBe(false);

  await db
    .update(triageRuns)
    .set({
      stages: {
        triage: { status: "pending" },
        verifier: { status: "succeeded" },
      },
    })
    .where(eq(triageRuns.workflowRunId, workflowRunId));

  expect(await isTriageStageSettled(db, workflowRunId, "verifier")).toBe(true);
  expect(await isTriageStageSettled(db, workflowRunId, "triage")).toBe(false);

  await db
    .update(triageRuns)
    .set({ status: "failed" })
    .where(eq(triageRuns.workflowRunId, workflowRunId));

  expect(await isTriageStageSettled(db, workflowRunId, "triage")).toBe(true);
});
