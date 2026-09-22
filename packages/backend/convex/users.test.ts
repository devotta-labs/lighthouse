/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { expect, test } from "vitest";

import { api, components, internal } from "./_generated/api";
import authSchema from "./betterAuth/schema";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

const authModules = import.meta.glob("./betterAuth/**/*.ts");

const setup = () => {
  const t = convexTest(schema, modules);
  t.registerComponent("betterAuth", authSchema, authModules);

  return t;
};

const createCurrentUser = async (
  t: ReturnType<typeof setup>,
  role = "user"
) => {
  const now = Date.now();

  const user = await t.mutation(components.betterAuth.adapter.create, {
    input: {
      data: {
        createdAt: now,
        email: `${crypto.randomUUID()}@example.com`,
        emailVerified: true,
        name: "Test operator",
        role,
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

  return { client: t.withIdentity(identity), identity, session, user };
};

test("anonymous requests cannot read protected data", async () => {
  const t = setup();
  expect(await t.query(api.users.currentUser, {})).toBeNull();
  await expect(t.query(api.tickets.board, {})).rejects.toThrow(
    "Not authenticated"
  );
  await expect(t.query(api.users.people, {})).rejects.toThrow(
    "Unauthenticated"
  );
});

test("currentUser exposes only display fields and the caller's onboarding state", async () => {
  const t = setup();
  const alice = await createCurrentUser(t);
  const bob = await createCurrentUser(t, "admin");
  await alice.client.mutation(api.onboarding.complete, {});

  expect(await alice.client.query(api.users.currentUser, {})).toEqual({
    email: alice.user.email,
    id: alice.user._id,
    name: "Test operator",
    onboardingCompleted: true,
    role: "user",
  });
  expect(await bob.client.query(api.users.currentUser, {})).toMatchObject({
    id: bob.user._id,
    onboardingCompleted: false,
    role: "admin",
  });
});

test("a revoked session has no current user despite a remaining JWT", async () => {
  const t = setup();
  const { client, session } = await createCurrentUser(t, "admin");
  await t.mutation(components.betterAuth.adapter.deleteOne, {
    input: { model: "session", where: [{ field: "_id", value: session._id }] },
  });
  expect(await client.query(api.users.currentUser, {})).toBeNull();
  await expect(client.query(api.users.people, {})).rejects.toThrow(
    "Unauthenticated"
  );
});

test("workflow access requires a valid session and a matching triage run", async () => {
  const t = setup();
  const { client, session } = await createCurrentUser(t);
  const workflowRunId = "triage-workflow";
  await t.run(async (ctx) => {
    const ticketId = await ctx.db.insert("tickets", {
      jiraKey: "DHIS2-123",
      jiraUrl: "https://dhis2.atlassian.net/browse/DHIS2-123",
      status: "open",
      summary: "Example",
    });

    await ctx.db.insert("triageRuns", {
      status: "running",
      ticketId,
      ticketSnapshot: {
        affectedVersions: [],
        comments: [],
        description: "Example",
        summary: "Example",
      },
      workflowRunId,
    });
  });

  expect(
    await client.query(api.runs.canAccessWorkflow, { workflowRunId })
  ).toBe(true);
  expect(await t.query(api.runs.canAccessWorkflow, { workflowRunId })).toBe(
    false
  );
  expect(
    await client.query(api.runs.canAccessWorkflow, {
      workflowRunId: "workbench-workflow",
    })
  ).toBe(false);
  expect(
    await t.query(internal.runs.hasWorkflowInternal, {
      workflowRunId: "workbench-workflow",
    })
  ).toBe(false);

  await t.mutation(components.betterAuth.adapter.deleteOne, {
    input: { model: "session", where: [{ field: "_id", value: session._id }] },
  });
  expect(
    await client.query(api.runs.canAccessWorkflow, { workflowRunId })
  ).toBe(false);
});

test("role changes apply to both the current user and protected mutations", async () => {
  const t = setup();
  const { client, user } = await createCurrentUser(t, "admin");
  const args = { dumpUrl: "https://example.com/database.sql.gz", name: "Test" };
  expect(await client.mutation(api.databases.add, args)).toBeDefined();

  await t.mutation(components.betterAuth.adapter.updateOne, {
    input: {
      model: "user",
      update: { role: "user" },
      where: [{ field: "_id", value: user._id }],
    },
  });
  expect(await client.query(api.users.currentUser, {})).toMatchObject({
    role: "user",
  });
  await expect(client.mutation(api.databases.add, args)).rejects.toThrow(
    "Forbidden"
  );
});
