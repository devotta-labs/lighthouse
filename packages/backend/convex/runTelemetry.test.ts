/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

async function setup() {
  const t = convexTest(schema, modules);
  const workflowToken = "test-capability";
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(workflowToken)
  );
  const workflowCapabilityHash = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
  const target = await t.run(async (ctx) => {
    const runId = await ctx.db.insert("workbenchRuns", {
      harness: "codex",
      prompt: "",
      startedByUserId: "test",
      status: "running",
    });
    return await ctx.db.insert("workbenchTurns", {
      runId,
      index: 0,
      prompt: "",
      startedAt: Date.now(),
      status: "running",
      workflowCapabilityHash,
    });
  });
  return { t, target, workflowToken };
}

test("attempt history preserves the first failure across retries and duplicate starts", async () => {
  const { t, target, workflowToken } = await setup();
  const args = {
    target,
    workflowToken,
    stepId: "slice",
    stage: "workbench",
    workflowRunId: "workflow",
    attempt: 1,
  };
  await t.mutation(api.runTelemetry.recordAttempt, {
    ...args,
    status: "started",
  });
  await t.mutation(api.runTelemetry.recordAttempt, {
    ...args,
    status: "failed",
    error: "PUT timed out",
  });
  await t.mutation(api.runTelemetry.recordAttempt, {
    ...args,
    status: "started",
  });
  await t.mutation(api.runTelemetry.recordAttempt, {
    ...args,
    attempt: 2,
    status: "failed",
    error: "Sandbox returned 400",
  });
  const history = await t.query(api.runTelemetry.history, {
    target,
    workflowToken,
  });
  expect(history).toHaveLength(2);
  expect(history[0]?.error).toBe("PUT timed out");
  expect(history[1]?.error).toBe("Sandbox returned 400");
});

test("reading and writing diagnostics requires the run capability", async () => {
  const { t, target } = await setup();
  await expect(
    t.query(api.runTelemetry.history, { target, workflowToken: "wrong" })
  ).rejects.toThrow("Not authenticated");
  await expect(
    t.mutation(api.runTelemetry.recordAttempt, {
      target,
      workflowToken: "wrong",
      stepId: "slice",
      stage: "workbench",
      workflowRunId: "workflow",
      attempt: 1,
      status: "started",
    })
  ).rejects.toThrow("Not authenticated");
});

test("interrupted attempts remain visible and failed diagnostics are size limited", async () => {
  const { t, target, workflowToken } = await setup();
  const args = {
    target,
    workflowToken,
    stepId: "slice",
    stage: "workbench",
    workflowRunId: "workflow",
    attempt: 1,
  };
  await t.mutation(api.runTelemetry.recordAttempt, {
    ...args,
    status: "started",
  });
  await expect(
    t.mutation(api.runTelemetry.recordAttempt, {
      ...args,
      status: "failed",
      error: "x".repeat(16_001),
    })
  ).rejects.toThrow("size limit");
  const history = await t.query(api.runTelemetry.history, {
    target,
    workflowToken,
  });
  expect(history[0]?.status).toBe("started");
  expect(history[0]?.finishedAt).toBeUndefined();
});
