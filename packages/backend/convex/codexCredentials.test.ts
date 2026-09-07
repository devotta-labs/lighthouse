/// <reference types="vite/client" />

import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, components } from "./_generated/api";
import authSchema from "./betterAuth/schema";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
const authModules = import.meta.glob("./betterAuth/**/*.ts");
const secret = "test-pool-secret";
const authJson = JSON.stringify({
  auth_mode: "chatgpt",
  OPENAI_API_KEY: null,
  tokens: { access_token: "access", id_token: "id", refresh_token: "refresh" },
  last_refresh: "2026-09-07T12:00:00Z",
  future_native_field: "preserved",
});

function setup() {
  const t = convexTest(schema, modules);
  t.registerComponent("betterAuth", authSchema, authModules);
  return t;
}

async function authenticated(t: ReturnType<typeof setup>, role = "admin") {
  const now = Date.now();
  const user = await t.mutation(components.betterAuth.adapter.create, {
    input: {
      model: "user",
      data: {
        createdAt: now,
        updatedAt: now,
        email: `${crypto.randomUUID()}@example.com`,
        emailVerified: true,
        name: "Operator",
        role,
      },
    },
  });
  const session = await t.mutation(components.betterAuth.adapter.create, {
    input: {
      model: "session",
      data: {
        createdAt: now,
        updatedAt: now,
        expiresAt: now + 60_000,
        token: crypto.randomUUID(),
        userId: user._id,
      },
    },
  });
  return t.withIdentity({ subject: user._id, sessionId: session._id });
}

beforeEach(() => vi.stubEnv("CODEX_CREDENTIAL_POOL_SECRET", secret));
afterEach(() => vi.unstubAllEnvs());

test("only admins can manage connections and only the initiator can inspect a login", async () => {
  const t = setup();
  const admin = await authenticated(t);
  const other = await authenticated(t);
  const member = await authenticated(t, "user");
  await expect(t.query(api.codexCredentials.list, {})).rejects.toThrow();
  await expect(member.query(api.codexCredentials.list, {})).rejects.toThrow(
    "Forbidden"
  );
  await expect(
    member.mutation(api.codexCredentials.beginLogin, { name: "Team", secret })
  ).rejects.toThrow("Forbidden");
  const loginId = await admin.mutation(api.codexCredentials.beginLogin, {
    name: "Team",
    secret,
  });
  await expect(
    other.query(api.codexCredentials.getLogin, { loginId })
  ).rejects.toThrow("not found");
  await expect(
    other.mutation(api.codexCredentials.finishLogin, {
      loginId,
      status: "cancelled",
    })
  ).rejects.toThrow("not found");
  await expect(
    admin.mutation(api.codexCredentials.beginLogin, { name: "Second", secret })
  ).rejects.toThrow("current sign-in");
});

test("completes once, exposes only display data, and preserves later token rotation", async () => {
  const t = setup();
  const admin = await authenticated(t);
  const loginId = await admin.mutation(api.codexCredentials.beginLogin, {
    name: " Team ",
    secret,
  });
  const complete = {
    authJson,
    email: "operator@example.com",
    loginId,
    planType: "pro",
    secret,
  };
  await admin.mutation(api.codexCredentials.completeLogin, complete);
  const list = await admin.query(api.codexCredentials.list, {});
  expect(list).toEqual([
    {
      id: expect.any(String),
      name: "Team",
      email: "operator@example.com",
      planType: "pro",
      inUse: false,
    },
  ]);
  expect(await admin.query(api.codexCredentials.latestLogin, {})).toMatchObject(
    { id: loginId, status: "completed" }
  );
  await t.run(async (ctx) => {
    const stored = await ctx.db.query("codexCredentials").unique();
    expect(stored?.authJson).toBe(authJson);
    if (!stored) {
      throw new Error("Missing credential");
    }
    await ctx.db.patch(stored._id, { authJson: "rotated-by-codex" });
  });
  await admin.mutation(api.codexCredentials.completeLogin, complete);
  expect(
    await t.run(
      async (ctx) => (await ctx.db.query("codexCredentials").unique())?.authJson
    )
  ).toBe("rotated-by-codex");
});

test("cancelled and expired attempts cannot install credentials", async () => {
  const t = setup();
  const admin = await authenticated(t);
  const cancelled = await admin.mutation(api.codexCredentials.beginLogin, {
    name: "Team",
    secret,
  });
  await admin.mutation(api.codexCredentials.finishLogin, {
    loginId: cancelled,
    status: "cancelled",
  });
  const expired = await admin.mutation(api.codexCredentials.beginLogin, {
    name: "Team",
    secret,
  });
  await t.run(
    async (ctx) => await ctx.db.patch(expired, { expiresAt: Date.now() - 1 })
  );
  for (const loginId of [cancelled, expired]) {
    await expect(
      admin.mutation(api.codexCredentials.completeLogin, {
        authJson,
        email: null,
        loginId,
        planType: "pro",
        secret,
      })
    ).rejects.toThrow("has ended");
  }
  expect(await admin.query(api.codexCredentials.list, {})).toEqual([]);
});

test("never replaces or removes credentials while a run holds their lease", async () => {
  const t = setup();
  const admin = await authenticated(t);
  const loginId = await admin.mutation(api.codexCredentials.beginLogin, {
    name: "Team",
    secret,
  });
  const credentialId = await t.mutation(api.codexCredentials.put, {
    name: "Team",
    authJson,
    secret,
  });
  const runId = await t.run(async (ctx) => {
    const ticketId = await ctx.db.insert("tickets", {
      jiraKey: "DHIS2-123",
      jiraUrl: "https://example.com",
      status: "open",
      summary: "Test",
    });
    return await ctx.db.insert("triageRuns", {
      status: "running",
      ticketId,
      ticketSnapshot: {
        affectedVersions: [],
        comments: [],
        description: "Test",
        summary: "Test",
      },
    });
  });
  expect(
    await t.mutation(api.codexCredentials.acquire, { runId, secret })
  ).toEqual({ credentialId, authJson });
  await expect(
    admin.mutation(api.codexCredentials.completeLogin, {
      authJson,
      email: null,
      loginId,
      planType: "pro",
      secret,
    })
  ).rejects.toThrow("in use");
  await expect(
    admin.mutation(api.codexCredentials.remove, { credentialId })
  ).rejects.toThrow("active run");
  await t.mutation(api.codexCredentials.releaseRun, { runId, secret });
  await admin.mutation(api.codexCredentials.completeLogin, {
    authJson,
    email: null,
    loginId,
    planType: "pro",
    secret,
  });
  await admin.mutation(api.codexCredentials.remove, { credentialId });
  expect(await admin.query(api.codexCredentials.list, {})).toEqual([]);
});

test("rejects API credentials and unauthorized completion without exposing secrets", async () => {
  const t = setup();
  const admin = await authenticated(t);
  const loginId = await admin.mutation(api.codexCredentials.beginLogin, {
    name: "Team",
    secret,
  });
  const complete = { authJson, email: null, loginId, planType: "pro", secret };
  await expect(
    admin.mutation(api.codexCredentials.completeLogin, {
      ...complete,
      secret: "wrong",
    })
  ).rejects.toThrow("Invalid credential pool secret");
  await expect(
    admin.mutation(api.codexCredentials.completeLogin, {
      ...complete,
      authJson: '{"OPENAI_API_KEY":"sensitive-test-key"}',
    })
  ).rejects.toThrow(
    /^Sign in with ChatGPT to create a managed Codex credential\.$/
  );
  expect(await admin.query(api.codexCredentials.list, {})).toEqual([]);
});
