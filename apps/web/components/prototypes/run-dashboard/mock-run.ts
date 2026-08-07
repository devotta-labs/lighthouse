import { formatDuration } from "@/lib/format-duration";
import {
  type CheckVerdict,
  OVERALL_VERDICT_LABELS,
  type OverallVerdict,
} from "@/lib/triage/status";

export type StageStatus =
  | "pending"
  | "running"
  | "succeeded"
  | "failed"
  | "skipped";
export type StageKey = "verifier" | "triage";

export interface MockStage {
  error?: string;
  finishedAt?: number;
  startedAt?: number;
  status: StageStatus;
}

export interface MockDuplicate {
  confidence: "high" | "medium" | "low";
  rationale: string;
  snippet?: string;
  source: "jira" | "community";
  title: string;
  url: string;
}

export interface MockVerdict {
  duplicateCandidates: MockDuplicate[];
  gate: "passed" | "failed";
  rationale: string;
  sources: Array<{ title: string; url: string }>;
  summary: string;
}

export interface MockCheck {
  apps: Array<{ id: string; version: string }>;
  details: string;
  dhis2Version: string;
  verdict: CheckVerdict;
}

export interface MockResult {
  checks: MockCheck[];
  overallVerdict: OverallVerdict;
  summary: string;
}

export interface MockArtifact {
  displayName: string;
  kind: "image" | "file";
}

export interface MockRun {
  artifacts: MockArtifact[];
  createdAt: number;
  finishedAt?: number;
  harness: "claude-code" | "codex";
  rerunNote?: string;
  result?: MockResult;
  runNumber: number;
  skipVerifier?: boolean;
  stages: Record<StageKey, MockStage>;
  startedAt?: number;
  status: "queued" | "running" | "succeeded" | "failed";
  verifierVerdict?: MockVerdict;
}

const MINUTE = 60_000;
const SECOND = 1000;
const QUEUE_DELAY = 6 * SECOND;

const PASSED_VERDICT: MockVerdict = {
  duplicateCandidates: [
    {
      confidence: "low",
      rationale: "Similar symptom but scoped to Android offline sync.",
      source: "jira",
      title: "DHIS2-16241 — Tracker events lost when org unit closes mid-sync",
      url: "https://dhis2.atlassian.net/browse/DHIS2-16241",
    },
  ],
  gate: "passed",
  rationale:
    "The report names the affected version, lists numbered steps with expected versus actual behaviour, and attaches a screenshot. The closest Jira ticket describes a different root cause on Android offline sync.",
  sources: [
    {
      title: "Tracker deployment guide — sync architecture",
      url: "https://docs.dhis2.org/en/implement/tracker-deployment",
    },
    {
      title: "Data visualizer — legend configuration",
      url: "https://docs.dhis2.org/en/use/data-visualizer",
    },
  ],
  summary: "Clear reproduction steps against 2.41.1; no convincing duplicates.",
};

const GATED_VERDICT: MockVerdict = {
  duplicateCandidates: [
    {
      confidence: "high",
      rationale:
        "Same widget and the same blank-legend symptom, reported two weeks earlier.",
      snippet:
        "After upgrading to 2.41 the legend labels on all dashboard bar charts show as empty boxes.",
      source: "jira",
      title: "DHIS2-15207 — Dashboard chart legends render blank after upgrade",
      url: "https://dhis2.atlassian.net/browse/DHIS2-15207",
    },
    {
      confidence: "medium",
      rationale:
        "Matching screenshots; the thread has a workaround but no fix.",
      source: "community",
      title: "Legends missing on dashboards after 2.41 upgrade",
      url: "https://community.dhis2.org/t/legends-missing/58211",
    },
  ],
  gate: "failed",
  rationale:
    "The description is a single sentence with no version, instance type, or steps to reproduce. Two existing reports likely cover the same defect.",
  sources: [
    {
      title: "Data visualizer — legend configuration",
      url: "https://docs.dhis2.org/en/use/data-visualizer",
    },
    {
      title: "CoP: Legends missing after upgrade",
      url: "https://community.dhis2.org/t/legends-missing/58211",
    },
  ],
  summary:
    "No DHIS2 version, no reproduction steps — not enough to attempt triage.",
};

const REPRODUCED_RESULT: MockResult = {
  checks: [
    {
      apps: [{ id: "data-visualizer", version: "101.0.3" }],
      details:
        "Created a bar chart using the reporter's legend set with custom colour codes. Legend labels render as empty boxes on every dashboard view. Removing the custom colours restores the labels.",
      dhis2Version: "2.40.7",
      verdict: "reproduced",
    },
    {
      apps: [{ id: "data-visualizer", version: "102.1.0" }],
      details:
        "Same behaviour as 2.40.7 — empty legend boxes whenever the legend set defines custom colour codes.",
      dhis2Version: "2.41.1",
      verdict: "reproduced",
    },
    {
      apps: [],
      details:
        "Labels render correctly on the dev build; the fix from DHIS2-17420 appears to cover this.",
      dhis2Version: "dev",
      verdict: "notReproduced",
    },
  ],
  overallVerdict: "reproduced",
  summary:
    "Reproduced on 2.40.7 and 2.41.1: bar-chart legend labels render as empty boxes whenever the legend set uses custom colour codes. Fixed on dev.",
};

const NOT_REPRODUCIBLE_RESULT: MockResult = {
  checks: [
    {
      apps: [{ id: "data-visualizer", version: "101.0.3" }],
      details:
        "Imported the reporter's legend set from the Jira attachment; labels render correctly on all chart types.",
      dhis2Version: "2.40.7",
      verdict: "notReproduced",
    },
    {
      apps: [{ id: "data-visualizer", version: "102.1.0" }],
      details: "Labels render correctly after importing the legend set.",
      dhis2Version: "2.41.1",
      verdict: "notReproduced",
    },
  ],
  overallVerdict: "notReproducible",
  summary:
    "Could not reproduce on 2.40.7 or 2.41.1: legend labels render correctly after importing the reporter's legend set.",
};

const RUN_ARTIFACTS: MockArtifact[] = [
  { displayName: "legend-2.40.7.png", kind: "image" },
  { displayName: "legend-2.41.1.png", kind: "image" },
  { displayName: "network-log.har", kind: "file" },
];

export const SCENARIO_KEYS = [
  "queued",
  "verifying",
  "triaging",
  "succeeded",
  "gated",
  "failed",
  "skip-verifier",
] as const;

export type ScenarioKey = (typeof SCENARIO_KEYS)[number];

export const SCENARIO_LABELS: Record<ScenarioKey, string> = {
  failed: "Failed",
  gated: "Gated",
  queued: "Queued",
  "skip-verifier": "Skip verifier",
  succeeded: "Succeeded",
  triaging: "Triaging",
  verifying: "Verifying",
};

export const buildScenario = (key: ScenarioKey, now: number): MockRun => {
  switch (key) {
    case "queued":
      return {
        artifacts: [],
        createdAt: now - 45 * SECOND,
        harness: "claude-code",
        runNumber: 4,
        stages: {
          triage: { status: "pending" },
          verifier: { status: "pending" },
        },
        status: "queued",
      };
    case "verifying":
      return {
        artifacts: [],
        createdAt: now - 83 * SECOND - QUEUE_DELAY,
        harness: "claude-code",
        runNumber: 4,
        stages: {
          triage: { status: "pending" },
          verifier: { startedAt: now - 83 * SECOND, status: "running" },
        },
        startedAt: now - 83 * SECOND,
        status: "running",
      };
    case "triaging":
      return {
        artifacts: [{ displayName: "legend-2.40.7.png", kind: "image" }],
        createdAt: now - 6.5 * MINUTE - QUEUE_DELAY,
        harness: "claude-code",
        runNumber: 4,
        stages: {
          triage: { startedAt: now - 4.3 * MINUTE, status: "running" },
          verifier: {
            finishedAt: now - 4.3 * MINUTE,
            startedAt: now - 6.5 * MINUTE,
            status: "succeeded",
          },
        },
        startedAt: now - 6.5 * MINUTE,
        status: "running",
        verifierVerdict: PASSED_VERDICT,
      };
    case "succeeded":
      return {
        artifacts: RUN_ARTIFACTS,
        createdAt: now - 42 * MINUTE - QUEUE_DELAY,
        finishedAt: now - 24 * MINUTE,
        harness: "claude-code",
        result: REPRODUCED_RESULT,
        runNumber: 4,
        stages: {
          triage: {
            finishedAt: now - 24 * MINUTE,
            startedAt: now - 40 * MINUTE,
            status: "succeeded",
          },
          verifier: {
            finishedAt: now - 40 * MINUTE,
            startedAt: now - 42 * MINUTE,
            status: "succeeded",
          },
        },
        startedAt: now - 42 * MINUTE,
        status: "succeeded",
        verifierVerdict: PASSED_VERDICT,
      };
    case "gated":
      return {
        artifacts: [],
        createdAt: now - 180 * MINUTE - QUEUE_DELAY,
        finishedAt: now - 178 * MINUTE,
        harness: "codex",
        runNumber: 4,
        stages: {
          triage: { status: "skipped" },
          verifier: {
            finishedAt: now - 178 * MINUTE,
            startedAt: now - 180 * MINUTE,
            status: "succeeded",
          },
        },
        startedAt: now - 180 * MINUTE,
        status: "succeeded",
        verifierVerdict: GATED_VERDICT,
      };
    case "failed":
      return {
        artifacts: [{ displayName: "legend-2.40.7.png", kind: "image" }],
        createdAt: now - 60 * MINUTE - QUEUE_DELAY,
        finishedAt: now - 51 * MINUTE,
        harness: "claude-code",
        runNumber: 4,
        stages: {
          triage: {
            error:
              "Sandbox provisioning failed: DHIS2 2.41.1 image pull timed out after 300s",
            finishedAt: now - 51 * MINUTE,
            startedAt: now - 58 * MINUTE,
            status: "failed",
          },
          verifier: {
            finishedAt: now - 58 * MINUTE,
            startedAt: now - 60 * MINUTE,
            status: "succeeded",
          },
        },
        startedAt: now - 60 * MINUTE,
        status: "failed",
        verifierVerdict: PASSED_VERDICT,
      };
    default:
      return {
        artifacts: RUN_ARTIFACTS,
        createdAt: now - 26 * MINUTE - QUEUE_DELAY,
        finishedAt: now - 9 * MINUTE,
        harness: "claude-code",
        rerunNote:
          "Reporter added steps and a screenshot in Jira comments — the ticket now has everything triage needs.",
        result: NOT_REPRODUCIBLE_RESULT,
        runNumber: 5,
        skipVerifier: true,
        stages: {
          triage: {
            finishedAt: now - 9 * MINUTE,
            startedAt: now - 26 * MINUTE,
            status: "succeeded",
          },
          verifier: { status: "skipped" },
        },
        startedAt: now - 26 * MINUTE,
        status: "succeeded",
      };
  }
};

export type OutcomeTone = "plain" | "muted" | "amber" | "red";

export interface Outcome {
  label: string;
  summary: string;
  tone: OutcomeTone;
}

export const TONE_TEXT: Record<OutcomeTone, string> = {
  amber: "text-amber-700 dark:text-amber-500",
  muted: "text-muted-foreground",
  plain: "text-foreground",
  red: "text-red-700 dark:text-red-500",
};

export const TONE_DOT: Record<OutcomeTone, string> = {
  amber: "bg-amber-600",
  muted: "bg-muted-foreground/50",
  plain: "bg-foreground",
  red: "bg-red-600",
};

export const isGated = (run: MockRun): boolean =>
  run.verifierVerdict?.gate === "failed" &&
  run.stages.triage.status === "skipped";

export const STAGE_TITLES: Record<StageKey, string> = {
  triage: "Reproducing ticket",
  verifier: "Checking ticket quality",
};

export const STAGE_ACTIVITY: Record<StageKey, string> = {
  triage: "Trying to reproduce the ticket across DHIS2 versions",
  verifier: "Reading the ticket, searching for duplicates and context",
};

export const stageDuration = (stage: MockStage, now: number): string | null => {
  if (stage.startedAt === undefined) {
    return null;
  }
  return formatDuration((stage.finishedAt ?? now) - stage.startedAt);
};

export const runOutcome = (run: MockRun): Outcome | null => {
  if (run.status === "queued" || run.status === "running") {
    return null;
  }
  if (run.status === "failed") {
    const failedStage =
      run.stages.verifier.status === "failed"
        ? run.stages.verifier
        : run.stages.triage;
    return {
      label: "Something went wrong",
      summary:
        failedStage.error ?? "The run failed without reporting an error.",
      tone: "red",
    };
  }
  if (isGated(run)) {
    return {
      label: "Needs more information",
      summary: run.verifierVerdict?.summary ?? "",
      tone: "amber",
    };
  }
  const verdict = run.result?.overallVerdict ?? "needsHuman";
  const tone = (): OutcomeTone => {
    if (verdict === "needsHuman") {
      return "amber";
    }
    if (verdict === "notReproducible") {
      return "muted";
    }
    return "plain";
  };
  return {
    label: OVERALL_VERDICT_LABELS[verdict],
    summary: run.result?.summary ?? "",
    tone: tone(),
  };
};
