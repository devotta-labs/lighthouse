import assert from "node:assert/strict";
import test from "node:test";

import {
  MAX_PARTICIPANTS_PER_TICKET,
  recordParticipantUserId,
  toParticipants,
} from "./participants";

test("records the newest participant first and keeps the list bounded", () => {
  const existing = Array.from(
    { length: MAX_PARTICIPANTS_PER_TICKET },
    (_, index) => `user-${index}`
  );

  assert.deepEqual(recordParticipantUserId(existing, "user-2").slice(0, 3), [
    "user-2",
    "user-0",
    "user-1",
  ]);
  assert.deepEqual(recordParticipantUserId(existing, "new-user"), [
    "new-user",
    ...existing.slice(0, -1),
  ]);
  assert.equal(
    recordParticipantUserId(existing, "new-user").length,
    MAX_PARTICIPANTS_PER_TICKET
  );
});

test("does not add a participant for an unattributed service run", () => {
  const existing = ["ada", "grace"];
  assert.equal(recordParticipantUserId(existing, undefined), existing);
});

test("resolves current names and leaves unknown users unresolved", () => {
  assert.deepEqual(
    toParticipants(["ada", "ghost"], new Map([["ada", "Ada Lovelace"]])),
    [
      { name: "Ada Lovelace", userId: "ada" },
      { name: null, userId: "ghost" },
    ]
  );
});
