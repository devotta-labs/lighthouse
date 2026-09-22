import assert from "node:assert/strict";
import { test } from "node:test";
import { prepareError } from "./options.ts";
import { describeError, redactText, scrubTelemetry } from "./privacy.ts";

test("alerts on uncaught errors and terminal failures, but not retryable attempts", () => {
  const unhandled = {
    values: [
      {
        type: "TypeError",
        value: "Cannot read property",
        mechanism: { type: "onerror", handled: false },
      },
    ],
  };
  assert.equal(
    prepareError({ type: undefined, exception: unhandled }).tags?.notify,
    "true"
  );
  assert.equal(
    prepareError({
      type: undefined,
      exception: unhandled,
      tags: { terminal_failure: "false" },
    }).tags?.notify,
    "false"
  );
  assert.equal(
    prepareError({ type: undefined, tags: { notify: "true" } }).tags?.notify,
    "true"
  );
  assert.equal(prepareError({ type: undefined }).tags?.notify, "false");
  const request = {
    url: "https://lighthouse.example/.well-known/workflow/v1/step",
  };
  assert.equal(
    prepareError({ type: undefined, request, exception: unhandled }).tags
      ?.notify,
    "false"
  );
  assert.equal(
    prepareError({
      type: undefined,
      request,
      tags: { terminal_failure: "true" },
    }).tags?.notify,
    "true"
  );
});

test("request bodies, headers, user identity and console payloads are removed", () => {
  const result = prepareError({
    type: undefined,
    user: { email: "private@example.com" },
    request: {
      url: "https://example.com/run?token=private",
      data: "private body",
      headers: { Authorization: "Bearer private" },
      cookies: { auth: "private" },
    },
    breadcrumbs: [
      { category: "console", message: "private log" },
      { category: "harness.sandbox", message: "Sandbox create failed" },
    ],
  });
  const text = JSON.stringify(result);
  assert.ok(!text.includes("private"));
  assert.equal(result.breadcrumbs?.length, 1);
});

test("SDK API error details and causes survive without request credentials", () => {
  const error = Object.assign(new Error("Sandbox.create failed"), {
    response: new Response(null, {
      status: 400,
      headers: { "x-vercel-id": "request-reference", "set-cookie": "private" },
    }),
    json: {
      error: {
        code: "sandbox_conflict",
        message: "Name is already used",
        authJson: "private",
      },
    },
    request: { headers: { authorization: "private" } },
    cause: new Error("First PUT timed out"),
  });
  const serialized = describeError(error);
  assert.match(serialized, /sandbox_conflict/);
  assert.match(serialized, /"status":400/);
  assert.match(serialized, /request-reference/);
  assert.match(serialized, /Name is already used/);
  assert.match(serialized, /First PUT timed out/);
  assert.ok(!serialized.includes("private"));
});

test("redaction handles nested secrets, cycles and token counts", () => {
  const source: Record<string, unknown> = {
    workflowToken: "private",
    authJson: "private",
    prompt: "private",
    usage: { input_tokens: 100 },
    detail: "Bearer private https://example.com/api?key=private",
  };
  source.cause = source;
  const result = JSON.stringify(scrubTelemetry(source));
  assert.ok(!result.includes("private"));
  assert.match(result, /input_tokens":100/);
  assert.ok(redactText("secret=private").includes("[redacted]"));
  assert.ok(describeError(new Error("x".repeat(30_000))).length <= 16_000);
});
