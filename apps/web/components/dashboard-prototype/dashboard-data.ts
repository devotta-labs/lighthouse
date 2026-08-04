import type { api } from "@workspace/backend/convex/_generated/api";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import type { FunctionReturnType } from "convex/server";

export type DashboardData = NonNullable<
  FunctionReturnType<typeof api.prototype.dashboardData>
>;
export type DashboardRun = DashboardData["runs"][number];
export type JiraMeta = FunctionReturnType<typeof api.jira.issueMetadata>;

export const PROTOTYPE_STATES = ["real", "running", "failed", "empty"] as const;
export type PrototypeState = (typeof PROTOTYPE_STATES)[number];

export function parsePrototypeState(value: string | null): PrototypeState {
  return PROTOTYPE_STATES.find((state) => state === value) ?? "real";
}

export function latestFinishedRun(
  runs: DashboardRun[]
): DashboardRun | undefined {
  return runs.find((run) => run.result !== undefined);
}

const RUNNING_ELAPSED_MS = 4 * 60_000 + 23_000;
const FAILED_ELAPSED_MS = 11 * 60_000;
const SYNTHETIC_ERROR =
  "Sandbox provisioning failed: the DHIS2 2.42 web container never became healthy (Flyway migration V2_42_28 aborted during startup). Gave up after 3 attempts.";

function syntheticRun(
  data: DashboardData,
  state: "running" | "failed"
): DashboardRun {
  const template = data.runs.at(0);
  const now = Date.now();
  const startedAt =
    now - (state === "running" ? RUNNING_ELAPSED_MS : FAILED_ELAPSED_MS);
  return {
    _creationTime: startedAt - 40_000,
    _id: `prototype-${state}-run` as Id<"triageRuns">,
    artifacts: [],
    error: state === "failed" ? SYNTHETIC_ERROR : undefined,
    feedback: [],
    finishedAt: state === "failed" ? now - 90_000 : undefined,
    harness: template?.harness ?? "claude-code",
    startedAt,
    status: state,
    ticketId: data.ticket._id,
    ticketSnapshot: template?.ticketSnapshot ?? {
      affectedVersions: [],
      comments: [],
      description: "",
      summary: data.ticket.summary,
    },
    workflowCapabilityHash: undefined,
    workflowRunId: template?.workflowRunId,
  };
}

export function applyStateOverride(
  data: DashboardData,
  state: PrototypeState
): DashboardData {
  if (state === "empty") {
    return {
      runs: [],
      ticket: { ...data.ticket, latestRunId: undefined, status: "open" },
    };
  }
  if (state === "running") {
    const run = syntheticRun(data, "running");
    return {
      runs: [run, ...data.runs],
      ticket: { ...data.ticket, latestRunId: run._id, status: "triaging" },
    };
  }
  if (state === "failed") {
    const run = syntheticRun(data, "failed");
    return {
      runs: [run, ...data.runs],
      ticket: { ...data.ticket, latestRunId: run._id, status: "failed" },
    };
  }
  return data;
}
