import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { ConvexReactClient } from "convex/react";
import { makeFunctionReference } from "convex/server";
import { ObservedConvexClient } from "./convex-client.ts";

test("observed mutations report failures without changing arguments, results or exceptions", async () => {
  const reportError = mock.fn();
  const client = new ObservedConvexClient(
    "https://test.convex.cloud",
    {},
    reportError
  );
  const reference = makeFunctionReference<
    "mutation",
    { value: string },
    string
  >("example:save");
  const args = { value: "kept out of telemetry" };
  const implementation = mock.method(
    ConvexReactClient.prototype,
    "mutation",
    (_reference: unknown, input: { value: string }) =>
      Promise.resolve(input.value)
  );
  assert.equal(await client.mutation(reference, args), args.value);
  assert.equal(reportError.mock.callCount(), 0);
  const error = new Error("backend failure");
  implementation.mock.mockImplementation(() => Promise.reject(error));
  await assert.rejects(
    client.mutation(reference, args),
    (value) => value === error
  );
  assert.deepEqual(reportError.mock.calls[0]?.arguments, [
    error,
    "example:save",
    "mutation",
  ]);
  implementation.mock.restore();
  await client.close();
});

test("observed actions retain the backend failure even if error reporting throws", async () => {
  const client = new ObservedConvexClient(
    "https://test.convex.cloud",
    {},
    () => {
      throw new Error("reporter unavailable");
    }
  );
  const reference = makeFunctionReference<"action">("example:run");
  const error = new Error("action failure");
  const implementation = mock.method(
    ConvexReactClient.prototype,
    "action",
    () => Promise.reject(error)
  );
  await assert.rejects(
    client.action(reference, {}),
    (value) => value === error
  );
  implementation.mock.restore();
  await client.close();
});
