import {
  CURRENT_MEMBER,
  type HarnessId,
  NOW,
  type RunStatus,
  type Version,
} from "../fixture";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export const RUN = {
  databaseId: "sl-demo-43",
  harness: "claude-code" as HarnessId,
  id: "run-3",
  member: CURRENT_MEMBER,
  startedAt: NOW - 2 * HOUR,
  version: "43" as Version,
};

export type ActivityIconKey =
  | "browser"
  | "edit"
  | "file"
  | "search"
  | "terminal"
  | "upload";

export interface ActivityEntry {
  detail?: string;
  icon: ActivityIconKey;
  label: string;
  pending?: boolean;
}

export type TurnBlock =
  | { kind: "activity"; summary: string; entries: ActivityEntry[] }
  | { kind: "response"; text: string };

export interface RunTurn {
  blocks: TurnBlock[];
  id: string;
  prompt: string;
  startedAt: number;
  workedFor: string | null;
}

const TURN_ONE: RunTurn = {
  blocks: [
    {
      entries: [
        {
          icon: "edit",
          label: "Wrote dhis2/.env for DHIS2 2.43 · Sierra Leone demo",
        },
        {
          detail:
            "$ docker compose up -d\n[+] Running 2/2\n ✔ Container dhis2-db   Started\n ✔ Container dhis2-web  Started",
          icon: "terminal",
          label: "Started the DHIS2 stack",
        },
        {
          detail:
            "$ until curl -sf localhost:8080/api/system/info; do sleep 10; done\n… 22 attempts, 3m 41s",
          icon: "terminal",
          label: "Waited for DHIS2 to come up (3m 41s)",
        },
        { icon: "browser", label: "Logged in to DHIS2 as admin" },
        {
          detail: "$ curl -X POST localhost:8080/api/resourceTables/analytics",
          icon: "terminal",
          label: "Kicked off analytics table generation",
        },
        {
          icon: "terminal",
          label: "Polled the analytics job until it finished (2m 10s)",
        },
        { icon: "search", label: "Searched the Tomcat log for WARN" },
        { icon: "file", label: "Read the analytics job summary" },
        { icon: "upload", label: "Uploaded analytics-warnings.json" },
      ],
      kind: "activity",
      summary: "Booted DHIS2, ran analytics",
    },
    {
      kind: "response",
      text: "Analytics tables generate on this dump, but the org unit hierarchy warnings from 2.42 are back — three classes, 11 warnings in total:\n\n- **ORG_UNIT_LEVEL** — 4 org units have no `hierarchylevel` set, so they are skipped by the level-based aggregation.\n- **ORG_UNIT_PATH** — the same 4 units have a stale `path` that still points at their pre-merge parent.\n- **ORG_UNIT_GROUP** — 3 units belong to no org unit group set, which only warns.\n\nThe full list with UIDs is in `analytics-warnings.json`.",
    },
  ],
  id: "turn-1",
  prompt:
    "Check whether analytics tables generate on this dump without the org unit hierarchy warnings we saw on 2.42.",
  startedAt: NOW - 2 * HOUR,
  workedFor: "6m 12s",
};

const TURN_TWO: RunTurn = {
  blocks: [
    {
      entries: [
        {
          detail:
            '$ psql -c "select uid, name from organisationunit where hierarchylevel is null"\n uid         | name\n-------------+---------------------\n Xw2C4nJhkbW | Njandama MCHP\n kBP1UzZwvZj | Gbaiima CHC\n qtr8GGlm4gg | Mokanji CHP\n vELbGdEphPd | Sahn CHP',
          icon: "terminal",
          label: "Queried org units with a missing hierarchy level",
        },
        { icon: "file", label: "Read the affected organisationunit rows" },
        {
          icon: "browser",
          label: "Opened the org unit hierarchy in the Maintenance app",
        },
        { icon: "upload", label: "Uploaded maintenance-hierarchy.png" },
        { icon: "upload", label: "Uploaded orgunit-missing-levels.csv" },
      ],
      kind: "activity",
      summary: "Queried the database, browsed the Maintenance app",
    },
    {
      kind: "response",
      text: "Four org units are missing a level, and they are all facilities that were re-parented under **Bombali → Ngowahun** without a hierarchy rebuild:\n\n1. Njandama MCHP\n2. Gbaiima CHC\n3. Mokanji CHP\n4. Sahn CHP\n\nThe Maintenance app screenshot shows them sitting at the right place in the tree — only the persisted `hierarchylevel` and `path` columns are stale, so this is data damage in the dump, not a 2.43 regression. UIDs and current values are in `orgunit-missing-levels.csv`.",
    },
  ],
  id: "turn-2",
  prompt:
    "Dig into those ORG_UNIT_LEVEL warnings — which org units are missing a level? Screenshot the hierarchy in the Maintenance app for the report.",
  startedAt: NOW - HOUR,
  workedFor: "2m 40s",
};

const TURN_THREE: RunTurn = {
  blocks: [
    {
      entries: [
        {
          detail:
            '$ psql -c "update organisationunit set hierarchylevel = 4 where uid in (…)"\nUPDATE 4',
          icon: "terminal",
          label: "Fixed hierarchylevel and path for the 4 org units",
        },
        {
          icon: "terminal",
          label: "Re-ran analytics table generation",
        },
        {
          icon: "terminal",
          label: "Polled the analytics job until it finished (1m 55s)",
        },
        { icon: "search", label: "Searched the new job log for WARN" },
        { icon: "upload", label: "Uploaded analytics-rerun.log" },
      ],
      kind: "activity",
      summary: "Fixed the database, re-ran analytics",
    },
    {
      kind: "response",
      text: "Confirmed clean. After setting `hierarchylevel = 4` and rebuilding the paths for the four facilities, the analytics run completed with **0 hierarchy warnings** — only the pre-existing ORG_UNIT_GROUP notices remain, and those come from the dump itself.\n\nThe full job output is in `analytics-rerun.log`.",
    },
  ],
  id: "turn-3",
  prompt:
    "Fix the missing levels directly in the database, then re-run analytics and confirm the warnings are gone.",
  startedAt: NOW - 20 * MINUTE,
  workedFor: "3m 05s",
};

const TURN_THREE_IN_PROGRESS: RunTurn = {
  blocks: [
    {
      entries: [
        {
          detail:
            '$ psql -c "update organisationunit set hierarchylevel = 4 where uid in (…)"\nUPDATE 4',
          icon: "terminal",
          label: "Fixed hierarchylevel and path for the 4 org units",
        },
        {
          icon: "terminal",
          label: "Re-running analytics table generation",
          pending: true,
        },
      ],
      kind: "activity",
      summary: "Fixing the database, re-running analytics",
    },
  ],
  id: "turn-3",
  prompt:
    "Fix the missing levels directly in the database, then re-run analytics and confirm the warnings are gone.",
  startedAt: NOW - 4 * MINUTE,
  workedFor: null,
};

export const FAILURE_MESSAGE =
  "The sandbox stopped responding while analytics were rebuilding: the Docker daemon exited and the harness bridge lost its session. The run was marked failed and the sandbox destroyed.";

export function turnsForStatus(status: RunStatus): RunTurn[] {
  if (status === "running" || status === "failed") {
    return [TURN_ONE, TURN_TWO, TURN_THREE_IN_PROGRESS];
  }
  return [TURN_ONE, TURN_TWO, TURN_THREE];
}

export type ArtifactKind = "csv" | "image" | "json" | "log";

export interface RunArtifact {
  id: string;
  kind: ArtifactKind;
  name: string;
  size: string;
  turn: number;
}

const ARTIFACTS: RunArtifact[] = [
  {
    id: "artifact-1",
    kind: "json",
    name: "analytics-warnings.json",
    size: "4.1 KB",
    turn: 1,
  },
  {
    id: "artifact-2",
    kind: "csv",
    name: "orgunit-missing-levels.csv",
    size: "1.8 KB",
    turn: 2,
  },
  {
    id: "artifact-3",
    kind: "image",
    name: "maintenance-hierarchy.png",
    size: "312 KB",
    turn: 2,
  },
  {
    id: "artifact-4",
    kind: "log",
    name: "analytics-rerun.log",
    size: "18 KB",
    turn: 3,
  },
];

export function artifactsForStatus(status: RunStatus): RunArtifact[] {
  if (status === "running" || status === "failed") {
    return ARTIFACTS.filter((artifact) => artifact.turn < 3);
  }
  return ARTIFACTS;
}
