import assert from "node:assert/strict";
import { it } from "node:test";

import { convexClient } from "@convex-dev/better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

import { createAuthFetch } from "./auth-resilience";

const sessionData = {
  session: {
    id: "session-1",
    userId: "user-1",
    token: "session-token",
    expiresAt: "2099-01-01T00:00:00.000Z",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
  user: {
    id: "user-1",
    name: "Test User",
    email: "test@example.test",
    emailVerified: true,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  },
};

const failure = (status = 503) =>
  Response.json({ message: "Request failed" }, { status });

function makeClient(responses: (Response | Error)[]) {
  const requests: Request[] = [];
  const client = createAuthClient({
    baseURL: "https://auth.example.test",
    plugins: [convexClient()],
    fetchOptions: {
      customFetchImpl: createAuthFetch(
        async (input, init) => {
          requests.push(new Request(input, init));
          const response = responses.shift();
          assert.ok(response, "Unexpected fetch");
          if (response instanceof Error) {
            throw response;
          }
          return response;
        },
        [0, 0]
      ),
    },
  });
  const session = client.$store.atoms.session;
  assert.ok(session);
  return { client, requests, session };
}

it("keeps the initial session pending until HTTP and network retries recover", async () => {
  const { session, requests } = makeClient([
    failure(),
    new TypeError("Failed to fetch"),
    Response.json(sessionData),
  ]);
  const states: { pending: boolean; authenticated: boolean }[] = [];
  const unsubscribe = session.listen((result) => {
    states.push({
      pending: result.isPending,
      authenticated: result.data !== null,
    });
  });
  try {
    await session.get().refetch();
    assert.deepEqual(states, [
      { pending: true, authenticated: false },
      { pending: false, authenticated: true },
    ]);
    assert.equal(session.get().data?.session.id, "session-1");
    assert.equal(requests.length, 3);
    assert.ok(requests.every((request) => request.credentials === "include"));
  } finally {
    unsubscribe();
  }
});

it("recovers a Convex token after HTTP and rejected network failures", async () => {
  const { client, requests } = makeClient([
    failure(),
    new TypeError("Failed to fetch"),
    Response.json({ token: "jwt-token" }),
  ]);
  const result = await client.convex.token({ fetchOptions: { throw: false } });
  assert.equal(result.data?.token, "jwt-token");
  assert.equal(requests.length, 3);
  assert.ok(
    requests.every(
      (request) => new URL(request.url).pathname === "/api/auth/convex/token"
    )
  );
});

it("finishes failed initialization and allows a later session refetch", async () => {
  const { session, requests } = makeClient([
    failure(),
    failure(),
    failure(),
    Response.json(sessionData),
  ]);
  await session.get().refetch();
  assert.equal(requests.length, 3);
  assert.equal(session.get().isPending, false);
  assert.equal(session.get().isRefetching, false);
  assert.equal(session.get().data, null);
  assert.equal(session.get().error?.status, 503);

  await session.get().refetch();
  assert.equal(session.get().data?.session.id, "session-1");
  assert.equal(session.get().error, null);
});

it("finishes initialization after persistent network failure", async () => {
  const networkError = new TypeError("Failed to fetch");
  const { session, requests } = makeClient([
    networkError,
    networkError,
    networkError,
  ]);
  await session.get().refetch();
  assert.equal(requests.length, 3);
  assert.equal(session.get().isPending, false);
  assert.equal(session.get().data, null);
  assert.equal(session.get().error, networkError);
});

it("lets Better Auth retain the session across exhausted refresh retries", async () => {
  const { session, requests } = makeClient([
    Response.json(sessionData),
    failure(),
    new TypeError("Failed to fetch"),
    failure(),
  ]);
  await session.get().refetch();
  const original = session.get().data;
  await session.get().refetch();
  assert.equal(requests.length, 4);
  assert.equal(session.get().data, original);
  assert.equal(session.get().isRefetching, false);
  assert.equal(session.get().error?.status, 503);
});

it("clears a revoked session without retrying the 401", async () => {
  const { session, requests } = makeClient([
    Response.json(sessionData),
    failure(401),
  ]);
  await session.get().refetch();
  await session.get().refetch();
  assert.equal(requests.length, 2);
  assert.equal(session.get().data, null);
  assert.equal(session.get().isPending, false);
  assert.equal(session.get().error?.status, 401);
});

it("does not resurrect the session after sign-out and a later network failure", {
  timeout: 2000,
}, async () => {
  const networkError = new TypeError("Failed to fetch");
  const { client, session, requests } = makeClient([
    Response.json(sessionData),
    Response.json({ success: true }),
    Response.json(null),
    networkError,
    networkError,
    networkError,
  ]);
  await session.get().refetch();
  const signedOut = new Promise<void>((resolve) => {
    const unsubscribe = session.listen((result) => {
      if (!(result.data || result.isPending || result.isRefetching)) {
        unsubscribe();
        resolve();
      }
    });
  });
  await client.signOut();
  await signedOut;
  assert.equal(requests[1]?.method, "POST");
  assert.equal(new URL(requests[1]?.url ?? "").pathname, "/api/auth/sign-out");
  assert.equal(requests.length, 3);
  assert.equal(session.get().data, null);
  assert.equal(session.get().error, null);

  await session.get().refetch();
  assert.equal(session.get().data, null);
  assert.equal(session.get().isPending, false);
  assert.equal(session.get().error, networkError);
  assert.equal(requests.length, 6);
});

it("does not retry clean tokenless responses or permanent HTTP failures", async () => {
  for (const response of [
    Response.json(null),
    failure(400),
    failure(401),
    failure(403),
    failure(404),
  ]) {
    const { client, requests } = makeClient([response]);
    const result = await client.convex.token({
      fetchOptions: { throw: false },
    });
    assert.equal(result.data?.token, undefined);
    assert.equal(result.error?.status ?? 200, response.status);
    assert.equal(requests.length, 1);
  }
});

it("bounds token retries across mixed HTTP and network failures", async () => {
  const { client, requests } = makeClient([
    new TypeError("Failed to fetch"),
    failure(429),
    failure(),
  ]);
  const result = await client.convex.token({ fetchOptions: { throw: false } });
  assert.equal(result.error?.status, 503);
  assert.equal(requests.length, 3);
});

it("propagates the last network rejection after the token retry budget", async () => {
  const networkError = new TypeError("Failed to fetch");
  const { client, requests } = makeClient([
    failure(),
    networkError,
    networkError,
  ]);
  await assert.rejects(
    client.convex.token({ fetchOptions: { throw: false } }),
    (error) => error === networkError
  );
  assert.equal(requests.length, 3);
});

it("retries timeouts and rate limiting on relative session URLs", async () => {
  for (const status of [408, 429]) {
    let calls = 0;
    const authFetch = createAuthFetch(async () => {
      calls += 1;
      return calls === 1 ? failure(status) : Response.json(sessionData);
    }, [0]);
    const response = await authFetch(
      "/api/auth/get-session?disableCookieCache=true"
    );
    assert.equal(response.status, 200);
    assert.equal(calls, 2);
  }
});

it("does not retry mutations, unrelated endpoints, or non-network exceptions", async () => {
  for (const [url, method] of [
    ["/api/auth/sign-out", "POST"],
    ["/api/auth/sign-in/email", "POST"],
    ["/api/auth/get-session", "POST"],
    ["/api/auth/convex/token", "POST"],
    ["/api/auth/other", "GET"],
  ]) {
    for (const result of [failure(), new TypeError("Failed to fetch")]) {
      let calls = 0;
      const authFetch = createAuthFetch(async () => {
        calls += 1;
        if (result instanceof Error) {
          throw result;
        }
        return result;
      }, [0, 0]);
      const pending = authFetch(`https://auth.example.test${url}`, { method });
      if (result instanceof Error) {
        await assert.rejects(pending, (error) => error === result);
      } else {
        assert.equal(await pending, result);
      }
      assert.equal(calls, 1);
    }
  }
  const { client, requests } = makeClient([new Error("Unexpected failure")]);
  await assert.rejects(client.convex.token(), /Unexpected failure/);
  assert.equal(requests.length, 1);
});

it("aborts the backoff immediately without another request", {
  timeout: 1000,
}, async () => {
  const controller = new AbortController();
  let calls = 0;
  const authFetch = createAuthFetch(async () => {
    calls += 1;
    return failure();
  }, [10_000]);
  const pending = authFetch(
    new Request("https://auth.example.test/api/auth/convex/token", {
      signal: controller.signal,
    })
  );
  setTimeout(() => controller.abort(), 0);
  await assert.rejects(pending, { name: "AbortError" });
  assert.equal(calls, 1);
});
