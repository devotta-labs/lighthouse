import assert from "node:assert/strict";
import { it } from "node:test";

import { ConvexError } from "convex/values";

import { isAuthError } from "./auth-error";

it("recognizes application sign-out errors returned by Convex", () => {
  assert.equal(isAuthError(new ConvexError("Unauthenticated")), true);
  assert.equal(isAuthError(new Error("Not authenticated")), true);
  assert.equal(
    isAuthError(
      new Error("Server Error\nUncaught Error: Not authenticated\n at handler")
    ),
    true
  );
});

it("keeps token recovery and unrelated failures out of the sign-out path", () => {
  assert.equal(
    isAuthError(new Error("Could not authenticate: JWT expired")),
    false
  );
  assert.equal(
    isAuthError(new Error("Authentication provider unavailable")),
    false
  );
  assert.equal(isAuthError(new Error("Forbidden")), false);
  assert.equal(isAuthError(new Error("Author not found")), false);
  assert.equal(isAuthError(null), false);
});
