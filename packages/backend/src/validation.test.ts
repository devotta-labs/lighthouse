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
    jiraKey: "DHIS2-12345",
    harness: "codex",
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
    workflowCapabilityHash: "a".repeat(64),
    ticket: {
      jiraKey: "DHIS2-12345",
      summary: "Ticket",
      jiraUrl: "https://example.test",
    },
    ticketSnapshot: {
      summary: "Ticket",
      description: "Description",
      affectedVersions: ["2.42"],
      comments: [{ author: "Member", body: "Comment" }],
    },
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
    key: "DHIS2-12345",
    fields: {
      summary: "Ticket",
      description: null,
      versions: [],
      comment: null,
    },
  };
  assert.deepEqual(jiraAgentIssueSchema.parse(issue), issue);
  assert.equal(
    jiraAgentIssueSchema.safeParse({
      ...issue,
      fields: {
        ...issue.fields,
        description: { content: [{ type: "paragraph", content: "invalid" }] },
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
            filename: "file.txt",
            mimeType: "text/plain",
            size: "10",
            content: "https://example.test/file",
          },
        ],
      },
    }).success,
    false
  );
  assert.equal(
    jiraIssueDetailsSchema.safeParse({
      key: issue.key,
      fields: { summary: "Ticket", created: "2026-09-05", reporter: null },
      renderedFields: { description: null },
    }).success,
    true
  );
});

test("validates HTTP run records with the database model and removes private fields", () => {
  const record = {
    artifacts: [],
    run: {
      _id: "run-1",
      _creationTime: 1,
      ticketId: "ticket-1",
      ticketSnapshot: {
        summary: "Ticket",
        description: "",
        affectedVersions: [],
        comments: [],
      },
      harness: "codex",
      status: "queued",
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
    harnessId: "codex",
    specificationVersion: "harness-v1",
    type: "resume-session",
    data: { session: "session-1", nested: [null, true, { value: 2 }] },
    continueFrom: {
      harnessId: "codex",
      specificationVersion: "harness-v1",
      type: "continue-turn",
      data: {},
      pendingToolApprovals: [
        {
          approvalId: "approval-1",
          toolCallId: "tool-1",
          toolName: "bash",
          input: "{}",
          kind: "builtin",
        },
      ],
    },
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
