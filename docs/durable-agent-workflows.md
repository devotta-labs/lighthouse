# Durable Agent Workflows and UI Streaming

Status: architecture exploration note. This document records how durable agent
execution works in this repository and how it can extend to sequential agents
with separate frontend streams. It is not an ADR.

## Executive summary

The agent package does not make an agent durable by itself. It constructs a
`HarnessAgent`, selects its coding harness, and configures its sandbox,
instructions, skills, and tools. The web application owns the durable Workflow
DevKit boundary.

Our code declares durability with `"use workflow"`, starts the transformed
workflow with `start()`, and wraps agent execution in `"use step"` functions.
`@ai-sdk/workflow-harness` supplies the serializable agent state machine and the
helpers that run bounded slices. Workflow DevKit persists each completed step
and replays its recorded result when a workflow resumes.

A sequential pipeline can run Agent 1 to completion and then run Agent 2. If
the same workflow run resumes while Agent 2 is executing, completed Agent 1
steps do not execute again. Starting a completely new workflow run does not
inherit those checkpoints.

For separate frontend pages, each agent should write AI SDK UI-message chunks
to a different named workflow stream. Page 1 consumes Agent 1's namespace, and
Page 2 consumes Agent 2's namespace. Streams are persistent and resumable, so
Agent 2 can run with no page open and Page 2 can replay its earlier chunks when
the user arrives.

`useChat` is only the frontend stream consumer. It converts AI SDK stream chunks
into React message state. It must not control pipeline transitions or start the
next agent.

## Current ownership boundaries

Before the shared-runtime extraction, the repository divides responsibility as
follows.

### Agent package

`packages/triage-agent` constructs and configures the triage agent. Important
responsibilities include:

- Creating the provider-neutral `HarnessAgent`.
- Selecting the Claude Code or Codex adapter.
- Creating and configuring the Vercel Sandbox provider.
- Supplying triage instructions, skills, and custom tools.
- Preparing DHIS2-specific sandbox content.
- Providing Jira, run-persistence, and workflow-client support.

The primary agent factory is:

```text
packages/triage-agent/src/agent/triage-agent.ts
```

Constructing this agent does not create a durable workflow run.

### Web application

The web application owns the Workflow DevKit integration:

| Responsibility | File before extraction |
| --- | --- |
| Durable workflow entry | `apps/web/workflows/triage/workflow.ts` |
| One durable harness slice | `apps/web/workflows/triage/run-slice-step.ts` |
| Usage compatibility around the slice runner | `apps/web/workflows/triage/run-harness-time-slice.ts` |
| Start a workflow run | `apps/web/lib/triage/start-run.ts` |
| Start API | `apps/web/app/api/triage/runs/route.ts` |
| Reconnectable stream API | `apps/web/app/api/triage/runs/[runId]/stream/route.ts` |
| Final workflow result API | `apps/web/app/api/triage/runs/[runId]/result/route.ts` |

The actual directive is in the exported workflow function:

```ts
export async function triageWorkflow(input: TriageWorkflowInput) {
  "use workflow";

  // Durable orchestration.
}
```

Our server-side code initiates it:

```ts
const run = await start(triageWorkflow, [input]);
```

The package does not insert or initiate `"use workflow"` on our behalf. The
Workflow DevKit compiler transforms our directive-bearing function and attaches
the metadata that `start()` needs.

### Postgres

Postgres stores product-facing state such as tickets, triage runs, statuses,
results, artifacts, and credential leases. This is separate from Workflow
DevKit's execution log and persistent output stream.

For a multi-agent pipeline, a product database should remain the control plane:
it tells the UI which stage exists and its status. Workflow DevKit remains the
execution and stream plane.

## What `@ai-sdk/workflow-harness` provides

The installed workflow-harness package provides plain helpers and a serializable
state machine. Its own README explicitly leaves the thin `"use workflow"` and
`"use step"` wrappers to the consuming application.

The central state is conceptually:

```ts
interface HarnessWorkflowState {
  sessionId: string;
  prompt: HarnessV1Prompt;
  status:
    | "not_started"
    | "ready_for_next_step"
    | "awaiting_tool_approval"
    | "finished"
    | "failed";
  resumeFrom?: HarnessV1ResumeSessionState;
  continueFrom?: HarnessV1ContinueTurnState;
  streamContext?: HarnessWorkflowStreamContext;
  finalResult?: HarnessWorkflowFinalResult;
  error?: string;
}
```

The two continuation fields have different purposes:

- `continueFrom` resumes an unfinished turn after a time-slice or semantic-step
  boundary. The prompt is not sent again.
- `resumeFrom` reconnects a later user turn to an existing agent conversation
  and sandbox session.

`runHarnessAgentTimeSlice()` runs one bounded part of an agent turn. Its default
wall-clock budget is 750 seconds, leaving a buffer before a Vercel Fluid Compute
instance is normally recycled. If the turn remains unfinished, it returns a
state with `status: "ready_for_next_step"` and a serializable continuation.

The application returns that state from a `"use step"` function. Workflow
DevKit persists the return value as the step checkpoint.

## How the current durable loop works

The workflow creates the initial state and repeatedly awaits durable slice
steps:

```ts
let state = createHarnessWorkflowState({
  prompt: input.prompt,
  sessionId: input.sessionId,
});

do {
  state = await runTriageSlice({ input, state });
} while (state.status === "ready_for_next_step");

return finalizeHarnessWorkflow(state);
```

The slice function has a `"use step"` directive. It reconstructs the agent and
resumes it from the serializable state. An in-memory `HarnessAgent` instance is
not held across function invocations.

The workflow-harness documentation recommends dynamically importing the agent
inside the step. This keeps the agent, sandbox provider, and other Node-heavy
dependencies outside the compiled workflow bundle.

## Durability semantics

Workflow durability applies at completed step boundaries.

- If the worker disappears after Agent 1's step completes, the recorded step
  result is replayed when the same workflow run resumes.
- If Agent 2 is in progress when the worker disappears, its current durable
  state determines whether that slice retries or the next slice resumes.
- Completed Agent 1 steps do not execute again during replay of the same run.
- Starting a brand-new workflow run starts from its initial inputs. It does not
  automatically inherit another run's checkpoints.
- If Agent 2 reaches a terminal failure after its retries are exhausted, an
  operational "restart Agent 2 only" feature needs either recovery of the same
  run or separately persisted pipeline phase and Agent 1 output.

External writes in a step still need careful semantics. Durable replay prevents
a completed step from normally executing twice, but integrations should use
stable identifiers or idempotent mutations where duplicate delivery would be
harmful.

## Sequential multi-agent orchestration

A parent workflow can await Agent 1 and then Agent 2:

```ts
export async function pipelineWorkflow(input: PipelineInput) {
  "use workflow";

  let agent1State = createHarnessWorkflowState({
    prompt: input.agent1Prompt,
    sessionId: `${input.pipelineId}-agent-1`,
  });

  do {
    agent1State = await runAgent1Slice(agent1State);
  } while (agent1State.status === "ready_for_next_step");

  const agent1Result = finalizeHarnessWorkflow(agent1State);

  let agent2State = createHarnessWorkflowState({
    prompt: buildAgent2Prompt(agent1Result),
    sessionId: `${input.pipelineId}-agent-2`,
  });

  do {
    agent2State = await runAgent2Slice(agent2State);
  } while (agent2State.status === "ready_for_next_step");

  return {
    agent1: agent1Result,
    agent2: finalizeHarnessWorkflow(agent2State),
  };
}
```

This pseudocode shows the orchestration shape, not the complete data handoff.
The current `HarnessWorkflowFinalResult` contains the session ID, finish reason,
and usage. It does not contain the complete assistant transcript.

If Agent 2 needs Agent 1's conclusion, Agent 1 must also produce a durable data
result. Options include:

- A custom structured-result tool that writes to the product database.
- An explicit application sink invoked from an agent tool.
- Another durable result-capture mechanism outside the UI stream.

The workflow function cannot read a workflow stream directly. Workflow streams
bypass the deterministic event log, so stream reads and writes are only valid
inside steps. A UI transcript should not be treated as the pipeline's data API.

## Why the agents need separate streams

By default, `runHarnessAgentTimeSlice()` resolves the workflow's default
writable stream. When an agent finishes, the workflow-harness implementation
writes the terminal `finish` chunk and closes that writable stream.

Consequently, two completed agents cannot safely use the same default stream in
sequence. Agent 1 would close it before Agent 2 writes.

Workflow DevKit supports named stream namespaces. Each agent should receive a
different writable:

```ts
export async function runAgent1Slice(
  state: HarnessWorkflowState
): Promise<HarnessWorkflowState> {
  "use step";

  const { createAgent1 } = await import("./agent-1");
  const writable = getWritable<HarnessWorkflowChunk>({
    namespace: "agent-1",
  });

  return runHarnessAgentTimeSlice({
    agent: createAgent1(),
    state,
    writable,
  });
}
```

Agent 2 uses `namespace: "agent-2"`. When Agent 1 finishes, it closes only its
own namespace. The parent workflow can then start Agent 2 against its still-open
namespace.

## Recommended control-plane data

The frontend needs metadata before it connects to a stream. A compact pipeline
record could look like this:

```ts
interface PipelineRun {
  id: string;
  workflowRunId: string;
  status: "running" | "finished" | "failed";
  currentStage: "agent-1" | "agent-2" | null;
  stages: Array<{
    id: "agent-1" | "agent-2";
    order: number;
    sessionId: string;
    streamNamespace: "agent-1" | "agent-2";
    status: "pending" | "running" | "finished" | "failed";
    startedAt?: number;
    finishedAt?: number;
    error?: string;
  }>;
}
```

The database record answers control questions:

- Which agent is active?
- Has Agent 1 finished?
- Is Agent 2 available yet?
- Which workflow run and namespace should a page consume?
- Did a stage fail without producing a terminal UI chunk?

The stream carries presentation events. It should not be the only source of
stage status.

## Exposing named streams to the frontend

The server reconnect route selects both the workflow run and stream namespace:

```ts
const run = getRun(workflowRunId);
const readable = run.getReadable<InferUIMessageChunk<PipelineUIMessage>>({
  namespace: stage,
  startIndex,
});
const tailIndex = await readable.getTailIndex();

return createUIMessageStreamResponse({
  headers: {
    "x-workflow-run-id": workflowRunId,
    "x-workflow-stream-tail-index": String(tailIndex),
  },
  stream: readable,
});
```

Possible routes are:

```text
GET /api/pipelines/agent-1/:workflowRunId/stream?startIndex=0
GET /api/pipelines/agent-2/:workflowRunId/stream?startIndex=0
```

Using the stage in the path works naturally with `WorkflowChatTransport`, which
constructs a reconnect URL by adding `/:chatId/stream` to its configured API
base.

Workflow streams persist independently of connected browsers. A late consumer
can read from index `0` to replay the full transcript and then continue live.
An existing consumer can reconnect from its last known index. The stream route
returns `x-workflow-stream-tail-index` so negative or resumed ranges can be
resolved correctly.

## Where `useChat` fits

The current transcript component is:

```text
apps/web/components/run-transcript.tsx
```

It creates a `WorkflowChatTransport` for `/api/triage/runs` and passes it to
`useChat`:

```ts
const { messages, status, error } = useChat<TriageUIMessage>({
  id: workflowRunId,
  resume: true,
  throttle: 100,
  transport: connection.transport,
});
```

With `resume: true`, `useChat` asks the transport to reconnect to the existing
workflow stream. The current transport requests:

```text
GET /api/triage/runs/:workflowRunId/stream?startIndex=0
```

The API route reads Workflow DevKit's persistent stream and wraps it with
`createUIMessageStreamResponse()`. `WorkflowChatTransport` parses that response,
handles reconnects, and supplies UI-message chunks to `useChat`.

`useChat` then exposes React state such as:

```ts
{
  messages: UIMessage[];
  status: "ready" | "submitted" | "streaming" | "error";
  error?: Error;
}
```

The incremental chunks become message parts such as reasoning, text, and tool
activity. The namespace routes the chunks to the correct page, so each chunk
does not also need an agent identifier.

A reusable stage transcript could be shaped as follows:

```tsx
function AgentTranscript({
  workflowRunId,
  stage,
}: {
  workflowRunId: string;
  stage: "agent-1" | "agent-2";
}) {
  const transport = useMemo(
    () =>
      new WorkflowChatTransport<PipelineUIMessage>({
        api: `/api/pipelines/${stage}`,
      }),
    [stage]
  );

  const { messages, status, error } = useChat<PipelineUIMessage>({
    id: workflowRunId,
    resume: true,
    transport,
  });

  return (
    <Transcript messages={messages} status={status} error={error} />
  );
}
```

`useChat` has no orchestration responsibility. In particular:

- It must not start Agent 2 when Agent 1 emits `finish`.
- It must not be required to stay mounted for the workflow to continue.
- Its abort controller should cancel only the HTTP stream reader, not the
  workflow run.
- Product status should come from the pipeline record, not only from local chat
  status.

The durable parent workflow owns the transition from Agent 1 to Agent 2. This
prevents navigation, refreshes, duplicate tabs, and network failures from
changing execution order.

## Page lifecycle

The intended two-page experience is:

1. The server starts the parent pipeline workflow and stores its workflow run
   ID.
2. The workflow marks Agent 1 as running.
3. Page 1 loads the pipeline record and mounts `useChat` for `agent-1`.
4. Agent 1 writes chunks to the `agent-1` namespace.
5. Agent 1 writes `finish` and closes that namespace.
6. The parent workflow records Agent 1 as finished.
7. The parent workflow starts Agent 2 without waiting for Page 2.
8. The user navigates away. Unmounting Page 1 aborts only its fetch.
9. Agent 2 writes to the `agent-2` namespace in the background.
10. Page 2 loads later and mounts `useChat` for `agent-2`.
11. Page 2 replays stored chunks and continues live if Agent 2 is still active.

If Page 2 opens before Agent 2 starts, the UI can use the control-plane status
to show a pending state. It can connect when the stage becomes running, or it
can connect to the open namespace and wait for the first chunk if that behavior
is desirable.

## One parent run versus child workflow runs

There are two valid models.

### One parent workflow with named streams

Use one workflow run, one durable event log, separate agent session IDs, and a
named stream per stage.

Advantages:

- Simple sequential orchestration.
- Agent 1 completion and Agent 2 start share one durable history.
- One top-level workflow run identifies the pipeline.
- Named streams cleanly support separate pages.

Trade-offs:

- Cancellation and retry are naturally pipeline-scoped.
- Restarting only a terminally failed Agent 2 needs explicit phase recovery.

This is the recommended starting model for a single sequential pipeline.

### Independent child workflow per agent

A parent starts each agent as its own workflow run. Each child has its own
default stream, run ID, event log, cancellation, and result.

Advantages:

- Strong isolation and independent observability.
- Natural per-agent cancellation, retry, retention, and permissions.
- Each page maps directly to a child workflow run.

Trade-offs:

- The parent must durably store child run IDs.
- Waiting for a child and transferring its result require more orchestration.
- Pipeline and child status can drift unless updates are idempotent.

Use child workflows when independent agent operations become a product
requirement, rather than only a UI presentation requirement.

## Shared-runtime extraction boundary

A shared package such as `@workspace/agent-runtime` can own generic runtime
mechanics:

- Harness adapter contracts and provider configuration.
- Claude Code and optional future provider adapters.
- Generic Vercel Sandbox creation.
- Sandbox environment injection and bridged-port handling.
- Codex auth checkpoint mechanics if Codex is supported later.
- The generic time-slice usage compatibility wrapper.
- Shared types used by agent factories and workflow steps.

Agent packages should own identity and domain behavior:

- Agent instructions.
- Agent-specific skills and custom tools.
- Domain sandbox bootstrap.
- Product-specific inputs and structured outputs.

The web application should continue to own:

- Functions bearing `"use workflow"` and `"use step"`.
- Starting, sequencing, and finalizing workflows.
- Authentication and API routes.
- Stream namespace routing.
- Product persistence integration.

The reason to keep workflow directives in the web application is not that the
workflow helpers are web-specific. It is that Workflow DevKit compiles those
directives in the configured deployment application. The shared runtime can
remove duplicate mechanics without taking ownership of product orchestration.

## Application to the Validation Agent prototype

The Validation Agent requirements discussed alongside this architecture are:

- Claude only for the first version.
- No custom AI SDK tools.
- No explicit skills.
- Claude's built-in shell and file capabilities remain available.
- A minimal Vercel Sandbox with bridged ports allowed.
- Default sandbox compute resources.
- No DHIS2 bootstrap and no Docker setup.
- One fixed smoke-test prompt.
- The smoke test reports its working directory and Node version, creates a
  marker file, reads it back, and finishes with `VALIDATION_AGENT_OK`.
- No UI changes are required for the first prototype.
- A permanent CLI is not required; a temporary caller can trigger a stable
  TypeScript or API entry point when manual validation is needed.

If the prototype must validate durability rather than only Claude and sandbox
execution, it still needs a thin web workflow and a non-UI trigger. Constructing
the Validation Agent directly from a temporary script proves the harness and
sandbox, but it does not prove Workflow DevKit time slicing or resumption.

## Recommended invariants

The following rules keep the architecture predictable:

1. Agent factories do not start workflows.
2. Workflow functions orchestrate only serializable state and durable steps.
3. Steps reconstruct agents instead of retaining in-memory instances.
4. Each concurrent or sequential UI-visible agent owns a distinct stream
   namespace or workflow run.
5. The workflow, never `useChat`, controls stage transitions.
6. The product database owns stage status and structured results.
7. Workflow streams own resumable presentation events.
8. A complete UI transcript is not assumed to be a structured agent result.
9. Same-run replay may reuse completed checkpoints; a new run starts fresh
   unless product state explicitly selects a later phase.
10. A browser disconnect must not cancel background agent execution.
