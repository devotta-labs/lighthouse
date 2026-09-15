import assert from "node:assert/strict";
import { it } from "node:test";

import { isTransientSessionFailure, withTokenRetry } from "./auth-resilience";

it("distinguishes transient session failures from real sign-outs", () => {
  const transient = {
    data: null,
    error: { status: 503 },
    isPending: false,
  };
  const networkDrop = { data: null, error: {}, isPending: false };
  const signedOut = { data: null, error: null, isPending: false };
  const revoked = { data: null, error: { status: 401 }, isPending: false };
  const authed = { data: { session: {}, user: {} }, error: null };

  assert.equal(isTransientSessionFailure(transient), true);
  assert.equal(isTransientSessionFailure(networkDrop), true);
  assert.equal(isTransientSessionFailure(signedOut), false);
  assert.equal(isTransientSessionFailure(revoked), false);
  assert.equal(isTransientSessionFailure(authed), false);
});

it("retries failed token fetches until one returns a token", async () => {
  const responses = [
    { data: null, error: { status: 500 } },
    { data: null, error: { status: 0 } },
    { data: { token: "jwt-token" }, error: null },
  ];
  let calls = 0;
  const result = await withTokenRetry(async () => {
    calls += 1;
    return responses[calls - 1] ?? { data: null, error: null };
  }, [0, 0]);
  assert.equal(result.data?.token, "jwt-token");
  assert.equal(calls, 3);
});

it("does not retry a tokenless success", async () => {
  let calls = 0;
  const result = await withTokenRetry(async () => {
    calls += 1;
    return { data: null, error: null };
  }, [0, 0]);
  assert.equal(result.error, null);
  assert.equal(calls, 1);
});

it("does not retry a definitive 401", async () => {
  let calls = 0;
  const result = await withTokenRetry(async () => {
    calls += 1;
    return { data: null, error: { status: 401 } };
  }, [0, 0]);
  assert.equal(result.error?.status, 401);
  assert.equal(calls, 1);
});

it("returns the last failure after retries are exhausted", async () => {
  let calls = 0;
  const result = await withTokenRetry(async () => {
    calls += 1;
    return { data: null, error: { status: 503 } };
  }, [0, 0]);
  assert.equal(result.data?.token, undefined);
  assert.equal(calls, 3);
});
