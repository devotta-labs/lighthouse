import assert from "node:assert/strict";
import test from "node:test";

import {
  participantInitials,
  splitParticipants,
  toDisplayParticipant,
  UNKNOWN_PARTICIPANT_NAME,
} from "./participants";

test("derives initials from the current display name", () => {
  assert.equal(participantInitials("Ada Lovelace"), "AL");
  assert.equal(participantInitials("Grace"), "G");
  assert.equal(participantInitials("  jean   luc   picard "), "JP");
  assert.equal(participantInitials("Ædel Ørsted"), "ÆØ");
});

test("falls back to a placeholder for unusable names", () => {
  assert.equal(participantInitials(""), "?");
  assert.equal(participantInitials("   "), "?");
});

test("renders unresolved users as unknown", () => {
  assert.deepEqual(toDisplayParticipant({ name: null, userId: "ghost" }), {
    initials: "?",
    name: UNKNOWN_PARTICIPANT_NAME,
    userId: "ghost",
  });
});

test("shows at most two avatars and hides the rest", () => {
  const participants = ["a", "b", "c", "d", "e"].map((userId) => ({
    name: `User ${userId.toUpperCase()}`,
    userId,
  }));

  const { visible, hidden } = splitParticipants(participants);

  assert.deepEqual(
    visible.map((participant) => participant.userId),
    ["a", "b"]
  );
  assert.deepEqual(
    hidden.map((participant) => participant.name),
    ["User C", "User D", "User E"]
  );
});
