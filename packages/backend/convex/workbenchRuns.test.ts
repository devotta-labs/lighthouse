/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import { api, components, internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import authSchema from "./betterAuth/schema";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

const authModules = import.meta.glob("./betterAuth/**/*.ts");

const setup = () => {
  const t = convexTest(schema, modules);
  t.registerComponent("betterAuth", authSchema, authModules);

  return t;
};

const createAdmin = async (t: ReturnType<typeof setup>) => {
  const now = Date.now();

  const user = await t.mutation(components.betterAuth.adapter.create, {
    input: {
      data: {
        createdAt: now,
        email: `${crypto.randomUUID()}@example.com`,
        emailVerified: true,
        name: "Test admin",
        role: "admin",
        updatedAt: now,
      },
      model: "user",
    },
  });

  const session = await t.mutation(components.betterAuth.adapter.create, {
    input: {
      data: {
        createdAt: now,
        expiresAt: now + 60_000,
        token: crypto.randomUUID(),
        updatedAt: now,
        userId: user._id,
      },
      model: "session",
    },
  });

  const identity = {
    issuer: "https://test.convex.site",
    sessionId: session._id,
    subject: user._id,
    tokenIdentifier: `https://test.convex.site|${user._id}`,
  };

  return { client: t.withIdentity(identity), user };
};

const sha256 = async (value: string): Promise<string> => {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value)
  );

  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
};

const RESUME_FROM = {
  data: {},
  harnessId: "test-harness",
  specificationVersion: "harness-v1" as const,
  type: "resume-session" as const,
};

const insertRun = async (
  t: ReturnType<typeof setup>,
  overrides: Partial<Doc<"workbenchRuns">> = {}
): Promise<Id<"workbenchRuns">> =>
  await t.run(
    async (ctx) =>
      await ctx.db.insert("workbenchRuns", {
        harness: "claude-code",
        prompt: "Investigate the ticket",
        startedByName: "Test admin",
        startedByUserId: "user-1",
        status: "running",
        ...overrides,
      })
  );

const insertTurn = async (
  t: ReturnType<typeof setup>,
  turn: Omit<
    Doc<"workbenchTurns">,
    "_id" | "_creationTime" | "index" | "startedAt"
  > &
    Partial<Pick<Doc<"workbenchTurns">, "index" | "startedAt">>
): Promise<Id<"workbenchTurns">> =>
  await t.run(
    async (ctx) =>
      await ctx.db.insert("workbenchTurns", {
        index: 1,
        startedAt: Date.now(),
        ...turn,
      })
  );

test("get reads hasTranscript from the denormalized turn field", async () => {
  const t = setup();
  const { client } = await createAdmin(t);
  const runId = await insertRun(t);

  const withTranscript = await insertTurn(t, {
    hasTranscript: true,
    prompt: "first",
    runId,
    status: "finished",
  });

  const withoutTranscript = await insertTurn(t, {
    hasTranscript: false,
    index: 2,
    prompt: "second",
    runId,
    status: "running",
  });

  const data = await client.query(api.workbenchRuns.get, { runId });
  expect(data).not.toBeNull();
  const turns = new Map(data?.turns.map((turn) => [turn._id, turn]));
  expect(turns.get(withTranscript)?.hasTranscript).toBe(true);
  expect(turns.get(withoutTranscript)?.hasTranscript).toBe(false);
});

test("get falls back to a message lookup for turns without the field", async () => {
  const t = setup();
  const { client } = await createAdmin(t);
  const runId = await insertRun(t);

  const legacyWithMessages = await insertTurn(t, {
    prompt: "first",
    runId,
    status: "finished",
  });

  const legacyWithoutMessages = await insertTurn(t, {
    index: 2,
    prompt: "second",
    runId,
    status: "finished",
  });

  await t.run(async (ctx) => {
    await ctx.db.insert("workbenchMessages", {
      index: 0,
      message: { role: "assistant" },
      runId,
      turnId: legacyWithMessages,
    });
  });

  const data = await client.query(api.workbenchRuns.get, { runId });
  const turns = new Map(data?.turns.map((turn) => [turn._id, turn]));
  expect(turns.get(legacyWithMessages)?.hasTranscript).toBe(true);
  expect(turns.get(legacyWithoutMessages)?.hasTranscript).toBe(false);
});

test("completeTurn persists the transcript and marks the turn", async () => {
  const t = setup();
  const { client } = await createAdmin(t);
  const runId = await insertRun(t);
  const workflowToken = "secret-token";

  const turnId = await insertTurn(t, {
    hasTranscript: false,
    prompt: "work",
    runId,
    status: "running",
    workflowCapabilityHash: await sha256(workflowToken),
  });

  const result = await t.mutation(api.workbenchRuns.completeTurn, {
    nextWorkflowCapabilityHash: "unused-hash",
    nextWorkflowCapabilityToken: "unused-token",
    resumeFrom: RESUME_FROM,
    transcript: {
      finalResponse: "Done",
      messages: [{ role: "assistant", text: "hello" }],
    },
    turnId,
    workflowToken,
  });

  expect(result.completed).toBe(true);

  const data = await client.query(api.workbenchRuns.get, { runId });
  const turn = data?.turns.find((entry) => entry._id === turnId);
  expect(turn).toMatchObject({ hasTranscript: true, status: "finished" });
  expect(await client.query(api.workbenchRuns.transcript, { turnId })).toEqual([
    { role: "assistant", text: "hello" },
  ]);
});

test("completeTurn with an empty transcript marks hasTranscript false", async () => {
  const t = setup();
  const { client } = await createAdmin(t);
  const runId = await insertRun(t);
  const workflowToken = "secret-token";

  const turnId = await insertTurn(t, {
    hasTranscript: true,
    prompt: "work",
    runId,
    status: "running",
    workflowCapabilityHash: await sha256(workflowToken),
  });

  await t.run(async (ctx) => {
    await ctx.db.insert("workbenchMessages", {
      index: 0,
      message: { role: "assistant" },
      runId,
      turnId,
    });
  });

  await t.mutation(api.workbenchRuns.completeTurn, {
    nextWorkflowCapabilityHash: "unused-hash",
    nextWorkflowCapabilityToken: "unused-token",
    resumeFrom: RESUME_FROM,
    transcript: { messages: [] },
    turnId,
    workflowToken,
  });

  const data = await client.query(api.workbenchRuns.get, { runId });
  expect(data?.turns[0]?.hasTranscript).toBe(false);
  expect(
    await client.query(api.workbenchRuns.transcript, { turnId })
  ).toBeNull();
});

test("completeTurn without a transcript leaves the field untouched", async () => {
  const t = setup();
  const { client } = await createAdmin(t);
  const runId = await insertRun(t);
  const workflowToken = "secret-token";

  const turnId = await insertTurn(t, {
    hasTranscript: true,
    prompt: "work",
    runId,
    status: "running",
    workflowCapabilityHash: await sha256(workflowToken),
  });

  await t.mutation(api.workbenchRuns.completeTurn, {
    nextWorkflowCapabilityHash: "unused-hash",
    nextWorkflowCapabilityToken: "unused-token",
    resumeFrom: RESUME_FROM,
    turnId,
    workflowToken,
  });

  const data = await client.query(api.workbenchRuns.get, { runId });
  expect(data?.turns[0]?.hasTranscript).toBe(true);
});

test("artifactsForRun returns artifacts separately from get", async () => {
  const t = setup();
  const { client } = await createAdmin(t);
  const runId = await insertRun(t);

  const storageId = await t.run(
    async (ctx) =>
      await ctx.storage.store(new Blob(["data"], { type: "text/plain" }))
  );

  await t.run(async (ctx) => {
    await ctx.db.insert("artifacts", {
      displayName: "Report",
      fileName: "report.txt",
      fileType: "text/plain",
      runId,
      storageId,
    });
  });

  const artifacts = await client.query(api.workbenchRuns.artifactsForRun, {
    runId,
  });

  expect(artifacts).toHaveLength(1);
  expect(artifacts[0]).toMatchObject({
    displayName: "Report",
    fileName: "report.txt",
  });
  expect(artifacts[0]?.url).toContain("https://");

  const data = await client.query(api.workbenchRuns.get, { runId });
  expect(data).toMatchObject({ run: { _id: runId }, turns: [] });
});

test("the hasTranscript backfill marks legacy turns", async () => {
  const t = setup();
  const runId = await insertRun(t);

  const withMessages = await insertTurn(t, {
    prompt: "first",
    runId,
    status: "finished",
  });

  const withoutMessages = await insertTurn(t, {
    index: 2,
    prompt: "second",
    runId,
    status: "finished",
  });

  const alreadyMarked = await insertTurn(t, {
    hasTranscript: false,
    index: 3,
    prompt: "third",
    runId,
    status: "finished",
  });

  await t.run(async (ctx) => {
    await ctx.db.insert("workbenchMessages", {
      index: 0,
      message: { role: "assistant" },
      runId,
      turnId: withMessages,
    });
    await ctx.db.insert("workbenchMessages", {
      index: 0,
      message: { role: "assistant" },
      runId,
      turnId: alreadyMarked,
    });
  });

  const result = await t.mutation(
    internal.migrations.backfillWorkbenchTurnHasTranscript,
    {}
  );

  expect(result).toEqual({ backfilled: 2, done: true });

  const turns = await t.run(
    async (ctx) => await ctx.db.query("workbenchTurns").collect()
  );

  const byId = new Map(turns.map((turn) => [turn._id, turn]));
  expect(byId.get(withMessages)?.hasTranscript).toBe(true);
  expect(byId.get(withoutMessages)?.hasTranscript).toBe(false);
  expect(byId.get(alreadyMarked)?.hasTranscript).toBe(false);
});
