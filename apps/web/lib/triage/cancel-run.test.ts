import assert from "node:assert/strict";
import test from "node:test";

import { teardownTriageRun } from "./cancel-run";

test("tears down workflow before sandbox", async () => {
  const calls: string[] = [];
  await teardownTriageRun(
    "run-1",
    { externalSandboxName: null, started: true, workflowRunId: "workflow-1" },
    {
      cancelWorkflow: async () => {
        calls.push("workflow");
      },
      destroySandbox: async (id) => {
        calls.push(`sandbox:${id}`);
      },
      stopExternalSandbox: async () => {
        calls.push("external");
      },
    }
  );
  assert.deepEqual(calls, ["workflow", "sandbox:triage-run-1"]);
});

test("tolerates already-gone resources", async () => {
  await teardownTriageRun(
    "run-1",
    {
      externalSandboxName: "sandbox-1",
      started: true,
      workflowRunId: "workflow-1",
    },
    {
      cancelWorkflow: async () => {
        throw new Error("404 not found");
      },
      destroySandbox: async () => {
        throw new Error("not found");
      },
      stopExternalSandbox: async () => {
        throw new Error("already stopped");
      },
    }
  );
});

test("stops externally owned sandboxes without destroying them", async () => {
  const calls: string[] = [];
  await teardownTriageRun(
    "run-1",
    { externalSandboxName: "sandbox-1", started: false, workflowRunId: null },
    {
      cancelWorkflow: async () => {
        calls.push("workflow");
      },
      destroySandbox: async () => {
        calls.push("destroy");
      },
      stopExternalSandbox: async (name) => {
        calls.push(`stop:${name}`);
      },
    }
  );
  assert.deepEqual(calls, ["stop:sandbox-1"]);
});

test("does not destroy an app sandbox for a never-started run", async () => {
  const calls: string[] = [];
  await teardownTriageRun(
    "run-1",
    { externalSandboxName: null, started: false, workflowRunId: null },
    {
      cancelWorkflow: async () => {
        calls.push("workflow");
      },
      destroySandbox: async () => {
        calls.push("destroy");
      },
      stopExternalSandbox: async () => {
        calls.push("external");
      },
    }
  );
  assert.deepEqual(calls, []);
});

test("tolerates structured missing-resource errors but not configuration errors", async () => {
  await teardownTriageRun(
    "run-1",
    { externalSandboxName: null, started: true, workflowRunId: "workflow-1" },
    {
      cancelWorkflow: async () => {
        const error = new Error("workflow run missing");
        error.name = "WorkflowRunNotFoundError";
        throw error;
      },
      destroySandbox: async () => {},
      stopExternalSandbox: async () => {},
    }
  );

  await assert.rejects(
    teardownTriageRun(
      "run-1",
      { externalSandboxName: null, started: true, workflowRunId: null },
      {
        cancelWorkflow: async () => {},
        destroySandbox: async () => {
          const error = new Error(
            "Could not get credentials from OIDC context"
          );

          error.name = "LocalOidcContextError";
          throw error;
        },
        stopExternalSandbox: async () => {},
      }
    ),
    /Could not get credentials/u
  );
});

test("checks all missing-resource signals", async () => {
  await teardownTriageRun(
    "run-1",
    { externalSandboxName: null, started: true, workflowRunId: "workflow-1" },
    {
      cancelWorkflow: async () => {
        const error = new Error("unexpected status");
        error.name = "WorkflowRunNotFoundError";
        Object.assign(error, { status: 500 });
        throw error;
      },
      destroySandbox: async () => {},
      stopExternalSandbox: async () => {},
    }
  );

  await teardownTriageRun(
    "run-1",
    { externalSandboxName: null, started: true, workflowRunId: null },
    {
      cancelWorkflow: async () => {},
      destroySandbox: async () => {
        throw Object.assign(new Error("resource not found"), { code: "other" });
      },
      stopExternalSandbox: async () => {},
    }
  );
});

test("propagates real teardown failures", async () => {
  await assert.rejects(
    teardownTriageRun(
      "run-1",
      { externalSandboxName: null, started: true, workflowRunId: "workflow-1" },
      {
        cancelWorkflow: async () => {
          throw new Error("permission denied");
        },
        destroySandbox: async () => {},
        stopExternalSandbox: async () => {},
      }
    ),
    /permission denied/u
  );
});
