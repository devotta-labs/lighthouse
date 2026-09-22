import assert from "node:assert/strict";
import { test } from "node:test";

import { jiraAgentIssueSchema, jiraIssueDetailsSchema } from "./jira";
import { resumeSessionStateSchema } from "./resume-state";
import {
  harborAuthorizationSchema,
  harborStartRunSchema,
  triageRunRecordSchema,
  triageRunRequestSchema,
} from "./triage-schemas";
import { responseError, storageUploadResponseSchema } from "./validation";

test("preserves workflow access checks in Harbor authorization requests", () => {
  const workflowRequest = {
    permission: "read",
    workflowRunId: "triage-workflow",
  };

  assert.deepEqual(
    harborAuthorizationSchema.parse(workflowRequest),
    workflowRequest
  );

  for (const permission of ["start", "read"]) {
    assert.deepEqual(harborAuthorizationSchema.parse({ permission }), {
      permission,
    });
  }

  for (const invalid of [
    { ...workflowRequest, permission: "start" },
    { ...workflowRequest, workflowRunId: 42 },
    { ...workflowRequest, workflowRunId: null },
    { ...workflowRequest, permission: "other" },
  ]) {
    assert.equal(harborAuthorizationSchema.safeParse(invalid).success, false);
  }
});

test("rejects malformed triage options before they reach a workflow", () => {
  const valid = {
    harness: "codex",
    jiraKey: "DHIS2-12345",
    skipVerifier: false,
  };

  assert.deepEqual(triageRunRequestSchema.parse(valid), valid);

  for (const invalid of [
    null,
    [],
    { ...valid, harness: "other" },
    { ...valid, skipVerifier: "false" },
    { ...valid, rerunNote: "   " },
    { ...valid, sandboxName: "../sandbox" },
  ]) {
    assert.equal(triageRunRequestSchema.safeParse(invalid).success, false);
  }
});

test("validates nested Harbor snapshots instead of trusting object casts", () => {
  const valid = {
    harness: "codex",
    ticket: {
      jiraKey: "DHIS2-12345",
      jiraUrl: "https://example.test",
      summary: "Ticket",
    },
    ticketSnapshot: {
      affectedVersions: ["2.42"],
      comments: [{ author: "Member", body: "Comment" }],
      description: "Description",
      summary: "Ticket",
    },
    workflowCapabilityHash: "a".repeat(64),
  };

  assert.deepEqual(harborStartRunSchema.parse(valid), valid);
  assert.equal(
    harborStartRunSchema.safeParse({
      ...valid,
      ticketSnapshot: {
        ...valid.ticketSnapshot,
        comments: [{ author: "Member", body: 42 }],
      },
    }).success,
    false
  );
});

test("accepts absent Jira fields and validates nested ADF and attachments", () => {
  const issue = {
    fields: {
      comment: null,
      description: null,
      summary: "Ticket",
      versions: [],
    },
    key: "DHIS2-12345",
  };

  assert.deepEqual(jiraAgentIssueSchema.parse(issue), issue);
  assert.equal(
    jiraAgentIssueSchema.safeParse({
      ...issue,
      fields: {
        ...issue.fields,
        description: { content: [{ content: "invalid", type: "paragraph" }] },
      },
    }).success,
    false
  );
  assert.equal(
    jiraAgentIssueSchema.safeParse({
      ...issue,
      fields: {
        ...issue.fields,
        attachment: [
          {
            content: "https://example.test/file",
            filename: "file.txt",
            mimeType: "text/plain",
            size: "10",
          },
        ],
      },
    }).success,
    false
  );
  assert.equal(
    jiraIssueDetailsSchema.safeParse({
      fields: { created: "2026-09-05", reporter: null, summary: "Ticket" },
      key: issue.key,
      renderedFields: { description: null },
    }).success,
    true
  );
});

test("validates HTTP run records with the database model and removes private fields", () => {
  const record = {
    artifacts: [],
    run: {
      createdAt: 1,
      harness: "codex",
      id: "0b4c4c9e-8f0a-4f57-9d6e-2f6b9d1f2a01",
      skipVerifier: false,
      stages: {
        triage: { status: "pending" },
        verifier: { status: "pending" },
      },
      status: "queued",
      ticketId: "5a7d0c1e-3b2f-4c8a-9e61-7f0d2b3c4a02",
      ticketSnapshot: {
        affectedVersions: [],
        comments: [],
        description: "",
        summary: "Ticket",
      },
      workflowCapabilityHash: "private",
    },
  };

  const parsed = triageRunRecordSchema.parse(record);
  assert.equal("workflowCapabilityHash" in parsed.run, false);
  assert.equal(
    triageRunRecordSchema.safeParse({
      ...record,
      run: { ...record.run, status: "unknown" },
    }).success,
    false
  );
  assert.equal(
    triageRunRecordSchema.safeParse({ ...record, run: { status: "queued" } })
      .success,
    false
  );
});

test("rejects malformed upload responses and safely handles non-JSON errors", async () => {
  for (const payload of [null, {}, { storageId: 42 }, { storageId: "" }]) {
    assert.equal(storageUploadResponseSchema.safeParse(payload).success, false);
  }

  assert.equal(
    await responseError(Response.json({ error: "Upload failed" }), "Fallback"),
    "Upload failed"
  );
  assert.equal(
    await responseError(new Response("<html>bad gateway</html>"), "Fallback"),
    "Fallback"
  );
});

test("preserves opaque resume data while validating the SDK envelope", () => {
  const state = {
    continueFrom: {
      data: {},
      harnessId: "codex",
      pendingToolApprovals: [
        {
          approvalId: "approval-1",
          toolCallId: "tool-1",
          toolName: "bash",
          input: "{}",
          kind: "builtin",
        },
      ],
      specificationVersion: "harness-v1",
      type: "continue-turn",
    },
    data: { nested: [null, true, { value: 2 }], session: "session-1" },
    harnessId: "codex",
    specificationVersion: "harness-v1",
    type: "resume-session",
  };

  assert.deepEqual(resumeSessionStateSchema.parse(state), state);

  for (const invalid of [
    { ...state, specificationVersion: "harness-v2" },
    { ...state, data: undefined },
    {
      ...state,
      continueFrom: { ...state.continueFrom, pendingToolApprovals: [{}] },
    },
  ]) {
    assert.equal(resumeSessionStateSchema.safeParse(invalid).success, false);
  }
});
