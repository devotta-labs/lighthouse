import { eq } from "drizzle-orm";
import { beforeAll, expect, test } from "vitest";

import type { Db } from "../db/client";
import { session, tickets, triageRuns, user } from "../db/schema";
import {
  createSignedInUser,
  serviceClient,
  setupTestDb,
} from "../testing/test-auth";

let db: Db;

beforeAll(async () => {
  db = await setupTestDb();
});

const createCurrentUser = (role = "user") => createSignedInUser(db, { role });

const anonymous = () => serviceClient(db);

test("anonymous requests cannot read protected data", async () => {
  expect(await anonymous().users.currentUser()).toBeNull();
  await expect(anonymous().tickets.board()).rejects.toThrow(
    "Not authenticated"
  );
  await expect(anonymous().users.people()).rejects.toThrow("Not authenticated");
});

test("currentUser exposes only display fields and the caller's onboarding state", async () => {
  const alice = await createCurrentUser();
  const bob = await createCurrentUser("admin");
  await alice.client.onboarding.complete();

  expect(await alice.client.users.currentUser()).toEqual({
    email: alice.user.email,
    id: alice.user.id,
    name: "Test operator",
    onboardingCompleted: true,
    role: "user",
  });
  expect(await bob.client.users.currentUser()).toMatchObject({
    id: bob.user.id,
    onboardingCompleted: false,
    role: "admin",
  });
});

test("a revoked session has no current user despite a remaining cookie", async () => {
  const { client, user: created } = await createCurrentUser("admin");
  await db.delete(session).where(eq(session.userId, created.id));

  expect(await client.users.currentUser()).toBeNull();
  await expect(client.users.people()).rejects.toThrow("Not authenticated");
});

test("workflow access requires a valid session and a matching triage run", async () => {
  const { client, user: created } = await createCurrentUser();
  const workflowRunId = "triage-workflow";

  const [ticket] = await db
    .insert(tickets)
    .values({
      jiraKey: "DHIS2-123",
      jiraUrl: "https://dhis2.atlassian.net/browse/DHIS2-123",
      status: "open",
      summary: "Example",
    })
    .returning();

  await db.insert(triageRuns).values({
    harness: "codex",
    stages: {
      triage: { status: "running" },
      verifier: { status: "pending" },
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

  expect(await client.runs.canAccessWorkflow({ workflowRunId })).toBe(true);
  expect(await anonymous().runs.canAccessWorkflow({ workflowRunId })).toBe(
    false
  );
  expect(
    await client.runs.canAccessWorkflow({
      workflowRunId: "workbench-workflow",
    })
  ).toBe(false);

  await db.delete(session).where(eq(session.userId, created.id));
  expect(await client.runs.canAccessWorkflow({ workflowRunId })).toBe(false);
});

test("role changes apply to both the current user and protected mutations", async () => {
  const { client, user: created } = await createCurrentUser("admin");
  const args = { dumpUrl: "https://example.com/database.sql.gz", name: "Test" };
  expect(await client.databases.add(args)).toBeDefined();

  await db.update(user).set({ role: "user" }).where(eq(user.id, created.id));
  expect(await client.users.currentUser()).toMatchObject({
    role: "user",
  });
  await expect(client.databases.add(args)).rejects.toThrow("Forbidden");
});
