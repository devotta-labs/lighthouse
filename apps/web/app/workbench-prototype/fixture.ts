export const VERSIONS = ["dev", "43", "42", "41"] as const;
export type Version = (typeof VERSIONS)[number];

const VERSION_RANK: Record<Version, number> = {
  "41": 41,
  "42": 42,
  "43": 43,
  dev: 44,
};

export const versionLabel = (version: Version): string =>
  version === "dev" ? "dev" : `2.${version}`;

export interface Database {
  baseVersion: Version;
  dumpUrl: string;
  id: string;
  name: string;
}

export const DATABASES: Database[] = [
  {
    baseVersion: "43",
    dumpUrl:
      "https://databases.dhis2.org/sierra-leone/2.43/dhis2-db-sierra-leone.sql.gz",
    id: "sl-demo-43",
    name: "Sierra Leone demo",
  },
  {
    baseVersion: "41",
    dumpUrl:
      "https://databases.dhis2.org/sierra-leone/2.41/dhis2-db-sierra-leone.sql.gz",
    id: "sl-demo-41",
    name: "Sierra Leone demo (2.41)",
  },
  {
    baseVersion: "42",
    dumpUrl: "https://databases.dhis2.org/empty/2.42/dhis2-db-empty.sql.gz",
    id: "empty-42",
    name: "Empty database",
  },
  {
    baseVersion: "42",
    dumpUrl: "https://example.org/dumps/tracker-load-2.42.sql.gz",
    id: "tracker-load-42",
    name: "Tracker load test",
  },
];

export const DEFAULT_DATABASE_ID = "sl-demo-43";

export function databaseById(id: string): Database {
  const match = DATABASES.find((database) => database.id === id);
  if (!match) {
    throw new Error(`Unknown database ${id}`);
  }
  return match;
}

export const supportsVersion = (database: Database, version: Version) =>
  VERSION_RANK[version] >= VERSION_RANK[database.baseVersion];

export const HARNESSES = [
  { id: "claude-code", name: "Claude Code" },
  { id: "codex", name: "Codex" },
] as const;
export type HarnessId = (typeof HARNESSES)[number]["id"];

export const harnessName = (id: HarnessId): string =>
  HARNESSES.find((harness) => harness.id === id)?.name ?? id;

export type RunStatus = "running" | "idle" | "ended" | "failed";

export const STATUS_LABEL: Record<RunStatus, string> = {
  ended: "Ended",
  failed: "Failed",
  idle: "Idle",
  running: "Running",
};

export const STATUS_PILL: Record<RunStatus, string> = {
  ended: "bg-muted text-muted-foreground",
  failed: "bg-red-500/10 text-red-600",
  idle: "bg-emerald-500/10 text-emerald-600",
  running: "bg-blue-500/10 text-blue-600",
};

export const STATUS_DOT: Record<RunStatus, string> = {
  ended: "bg-muted-foreground/40",
  failed: "bg-red-500",
  idle: "bg-emerald-500",
  running: "bg-blue-500",
};

export interface Member {
  initials: string;
  name: string;
}

export const CURRENT_MEMBER: Member = {
  initials: "EH",
  name: "Eirik Haugstulen",
};

const MEMBERS = {
  ana: { initials: "AO", name: "Ana Lucía Ortiz" },
  eirik: CURRENT_MEMBER,
  kofi: { initials: "KM", name: "Kofi Mensah" },
  mira: { initials: "MH", name: "Mira Haddad" },
} satisfies Record<string, Member>;

export interface WorkbenchRun {
  artifacts: number;
  databaseId: string;
  harness: HarnessId;
  id: string;
  member: Member;
  prompt: string;
  startedAt: number;
  status: RunStatus;
  turns: number;
  version: Version;
}

export const NOW = Date.UTC(2026, 7, 30, 14, 0);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export const RUNS: WorkbenchRun[] = [
  {
    artifacts: 0,
    databaseId: "sl-demo-43",
    harness: "claude-code",
    id: "run-1",
    member: MEMBERS.ana,
    prompt:
      "Reproduce DHIS2-17842: saving a tracked entity with a future enrollment date should be rejected by the tracker importer but goes through.",
    startedAt: NOW - 12 * MINUTE,
    status: "running",
    turns: 1,
    version: "43",
  },
  {
    artifacts: 1,
    databaseId: "empty-42",
    harness: "codex",
    id: "run-2",
    member: MEMBERS.eirik,
    prompt:
      "Create a tracker program with two stages and one repeatable stage, enroll 20 TEIs with generated data, then export the program as metadata JSON.",
    startedAt: NOW - 38 * MINUTE,
    status: "running",
    turns: 3,
    version: "dev",
  },
  {
    artifacts: 2,
    databaseId: "sl-demo-43",
    harness: "claude-code",
    id: "run-3",
    member: MEMBERS.kofi,
    prompt:
      "Check whether analytics tables generate on this dump without the org unit hierarchy warnings we saw on 2.42.",
    startedAt: NOW - 2 * HOUR,
    status: "idle",
    turns: 2,
    version: "43",
  },
  {
    artifacts: 6,
    databaseId: "sl-demo-41",
    harness: "claude-code",
    id: "run-4",
    member: MEMBERS.eirik,
    prompt:
      "Walk through the Capture app: register a child in Child Programme, fill the Birth stage, and screenshot every validation message.",
    startedAt: NOW - 5 * HOUR,
    status: "idle",
    turns: 4,
    version: "42",
  },
  {
    artifacts: 0,
    databaseId: "sl-demo-41",
    harness: "claude-code",
    id: "run-5",
    member: MEMBERS.mira,
    prompt:
      "Import the attached metadata package and report every conflict together with the object it collides with.",
    startedAt: NOW - DAY - 3 * HOUR,
    status: "failed",
    turns: 1,
    version: "41",
  },
  {
    artifacts: 3,
    databaseId: "tracker-load-42",
    harness: "codex",
    id: "run-6",
    member: MEMBERS.kofi,
    prompt:
      "Benchmark /api/tracker/trackedEntities with 50 concurrent requests against the load-test data and chart p50 / p95.",
    startedAt: NOW - DAY - 9 * HOUR,
    status: "ended",
    turns: 5,
    version: "43",
  },
  {
    artifacts: 1,
    databaseId: "sl-demo-41",
    harness: "claude-code",
    id: "run-7",
    member: MEMBERS.ana,
    prompt:
      "Does Line Listing still time out when 'Last 12 months' is combined with a 50-org-unit selection? Try it and capture the network trace.",
    startedAt: NOW - 2 * DAY - 4 * HOUR,
    status: "ended",
    turns: 2,
    version: "42",
  },
  {
    artifacts: 4,
    databaseId: "sl-demo-43",
    harness: "codex",
    id: "run-8",
    member: MEMBERS.eirik,
    prompt:
      "Set up a dashboard with three pivot tables and one map, then export it as an app bundle we can use in the demo.",
    startedAt: NOW - 3 * DAY,
    status: "ended",
    turns: 6,
    version: "dev",
  },
  {
    artifacts: 1,
    databaseId: "sl-demo-41",
    harness: "claude-code",
    id: "run-9",
    member: MEMBERS.mira,
    prompt:
      "Upgrade smoke test: start on 2.41 with the 2.41 dump, swap the image to 2.43 and log every Flyway migration that fails.",
    startedAt: NOW - 6 * DAY,
    status: "failed",
    turns: 1,
    version: "41",
  },
];

export function formatRelative(timestamp: number): string {
  const elapsed = NOW - timestamp;
  if (elapsed < HOUR) {
    return `${Math.max(1, Math.round(elapsed / MINUTE))}m ago`;
  }
  if (elapsed < DAY) {
    return `${Math.round(elapsed / HOUR)}h ago`;
  }
  return `${Math.round(elapsed / DAY)}d ago`;
}

export const SUGGESTIONS = [
  "Reproduce DHIS2-17842 on 2.43 with the Sierra Leone demo",
  "Create a tracker program with a repeatable stage and 20 enrollments",
  "Generate analytics tables and report every warning",
];
