import { beforeAll, expect, test } from "vitest";

import type { Db } from "../db/client";
import {
  artifacts,
  workbenchMessages,
  workbenchRuns,
  workbenchTurns,
} from "../db/schema";
import { sha256 } from "../server/auth-helpers";
import { storeFile } from "../storage";
import {
  createSignedInUser,
  serviceClient,
  setupTestDb,
} from "../testing/test-auth";

let db: Db;

beforeAll(async () => {
  db = await setupTestDb();
});

const RESUME_FROM = {
  data: {},
  harnessId: "test-harness",
  specificationVersion: "harness-v1" as const,
  type: "resume-session" as const,
};

const WORKFLOW_TOKEN = "secret-token";

const createAdmin = () =>
  createSignedInUser(db, { name: "Test admin", role: "admin" });

const insertRun = async (): Promise<string> => {
  const [run] = await db
    .insert(workbenchRuns)
    .values({
      harness: "claude-code",
      prompt: "Investigate the ticket",
      startedByName: "Test admin",
      startedByUserId: "user-1",
      status: "running",
    })
    .returning({ id: workbenchRuns.id });

  return run?.id ?? "";
};

const insertTurn = async (
  turn: Omit<typeof workbenchTurns.$inferInsert, "index" | "startedAt"> &
    Partial<Pick<typeof workbenchTurns.$inferInsert, "index" | "startedAt">>
): Promise<string> => {
  const [created] = await db
    .insert(workbenchTurns)
    .values({ index: 1, startedAt: Date.now(), ...turn })
    .returning({ id: workbenchTurns.id });

  return created?.id ?? "";
};

const insertRunningTurn = async (runId: string, hasTranscript: boolean) =>
  await insertTurn({
    hasTranscript,
    prompt: "work",
    runId,
    status: "running",
    workflowCapabilityHash: sha256(WORKFLOW_TOKEN),
  });

test("get reads hasTranscript from the turn field", async () => {
  const { client } = await createAdmin();
  const runId = await insertRun();

  const withTranscript = await insertTurn({
    hasTranscript: true,
    prompt: "first",
    runId,
    status: "finished",
  });

  const withoutTranscript = await insertTurn({
    hasTranscript: false,
    index: 2,
    prompt: "second",
    runId,
    status: "running",
  });

  const data = await client.workbenchRuns.get({ runId });
  expect(data).not.toBeNull();
  const turns = new Map(data?.turns.map((turn) => [turn.id, turn]));
  expect(turns.get(withTranscript)?.hasTranscript).toBe(true);
  expect(turns.get(withoutTranscript)?.hasTranscript).toBe(false);
});

test("completeTurn persists the transcript and marks the turn", async () => {
  const { client } = await createAdmin();
  const runId = await insertRun();
  const turnId = await insertRunningTurn(runId, false);

  const result = await serviceClient(db).workbenchRuns.completeTurn({
    nextWorkflowCapabilityHash: "unused-hash",
    nextWorkflowCapabilityToken: "unused-token",
    resumeFrom: RESUME_FROM,
    transcript: {
      finalResponse: "Done",
      messages: [{ role: "assistant", text: "hello" }],
    },
    turnId,
    workflowToken: WORKFLOW_TOKEN,
  });

  expect(result.completed).toBe(true);

  const caller = client;
  const data = await caller.workbenchRuns.get({ runId });
  const turn = data?.turns.find((entry) => entry.id === turnId);
  expect(turn).toMatchObject({ hasTranscript: true, status: "finished" });
  expect(await caller.workbenchRuns.transcript({ turnId })).toEqual([
    { role: "assistant", text: "hello" },
  ]);
});

test("completeTurn with an empty transcript marks hasTranscript false", async () => {
  const { client } = await createAdmin();
  const runId = await insertRun();
  const turnId = await insertRunningTurn(runId, true);

  await db.insert(workbenchMessages).values({
    index: 0,
    message: { role: "assistant" },
    runId,
    turnId,
  });

  await serviceClient(db).workbenchRuns.completeTurn({
    nextWorkflowCapabilityHash: "unused-hash",
    nextWorkflowCapabilityToken: "unused-token",
    resumeFrom: RESUME_FROM,
    transcript: { messages: [] },
    turnId,
    workflowToken: WORKFLOW_TOKEN,
  });

  const caller = client;
  const data = await caller.workbenchRuns.get({ runId });
  expect(data?.turns[0]?.hasTranscript).toBe(false);
  expect(await caller.workbenchRuns.transcript({ turnId })).toBeNull();
});

test("completeTurn without a transcript leaves the field untouched", async () => {
  const { client } = await createAdmin();
  const runId = await insertRun();
  const turnId = await insertRunningTurn(runId, true);

  await serviceClient(db).workbenchRuns.completeTurn({
    nextWorkflowCapabilityHash: "unused-hash",
    nextWorkflowCapabilityToken: "unused-token",
    resumeFrom: RESUME_FROM,
    turnId,
    workflowToken: WORKFLOW_TOKEN,
  });

  const data = await client.workbenchRuns.get({ runId });
  expect(data?.turns[0]?.hasTranscript).toBe(true);
});

test("artifactsForRun returns artifacts separately from get", async () => {
  const { client } = await createAdmin();
  const runId = await insertRun();

  const storageId = await storeFile(
    db,
    new TextEncoder().encode("data"),
    "text/plain"
  );

  await db.insert(artifacts).values({
    displayName: "Report",
    fileName: "report.txt",
    fileType: "text/plain",
    storageId,
    workbenchRunId: runId,
  });

  const caller = client;
  const runArtifacts = await caller.workbenchRuns.artifactsForRun({ runId });

  expect(runArtifacts).toHaveLength(1);
  expect(runArtifacts[0]).toMatchObject({
    displayName: "Report",
    fileName: "report.txt",
  });
  expect(runArtifacts[0]?.url).toContain(`/api/files/${storageId}`);

  const data = await caller.workbenchRuns.get({ runId });
  expect(data).toMatchObject({ run: { id: runId }, turns: [] });
});
