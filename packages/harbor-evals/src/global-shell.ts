import type { GlobalShellExpectation } from "./expectation.ts";
import { parseToolCalls } from "./transcript.ts";

export type { GlobalShellExpectation } from "./expectation.ts";

export interface ProcessComparison {
  hardChecks: number;
  hardMismatches: number;
  rows: string[];
}

interface ShellActivity {
  command: string;
  stdout?: string;
}

interface FrameState {
  everSawIframe: boolean;
  iframeKnown: boolean;
  mode: "main" | "awaiting-frame" | "app";
  openedApp: boolean;
}

interface VersionResult {
  enteredApps: number;
  violations: string[];
}

const getVersionResult = (
  results: Map<string, VersionResult>,
  version: string
): VersionResult => {
  const result = results.get(version);

  if (!result) {
    throw new Error(`Missing evaluation result for DHIS2 ${version}`);
  }

  return result;
};

export const extractShellActivities = (
  transcript: readonly unknown[]
): ShellActivity[] =>
  parseToolCalls(transcript).flatMap((call) => {
    const command = call.input?.command;

    if (
      (call.name !== "bash" && call.name !== "Monitor") ||
      command === undefined
    ) {
      return [];
    }

    return [{ command, stdout: call.output?.stdout ?? call.output?.output }];
  });

const versionFromImageCommand = (command: string): string | undefined => {
  if (/\bdhis2\/core-dev:master\b/u.test(command)) {
    return "2.44";
  }

  return command.match(/\bdhis2\/core:(?<version>2\.\d+)\b/u)?.[1];
};

const versionFromSystemInfo = (
  stdout: string | undefined
): string | undefined =>
  stdout?.match(/"version"\s*:\s*"(?<version>2\.\d+)/u)?.[1];

const browserInvocations = (command: string) => {
  const invocations: { args: string; prefix: string }[] = [];
  const pattern = /\b(?:npx\s+)?agent-browser\s+(?<args>[^;\n|&]+)/gu;

  for (const match of command.matchAll(pattern)) {
    const [, args] = match;

    if (!args) {
      continue;
    }

    invocations.push({
      args: args.trim(),
      prefix: command.slice(0, match.index),
    });
  }

  return invocations;
};

const sessionName = (args: string, prefix: string): string => {
  const argumentSession = args.match(
    /(?:^|\s)--session\s+(?<session>[^\s]+)/u
  )?.[1];

  if (argumentSession) {
    return argumentSession.replaceAll(/^['"]|['"]$/gu, "");
  }

  const environmentSessions = [
    ...prefix.matchAll(
      /\bAGENT_BROWSER_SESSION=(?<quote>['"]?)(?<session>[^'"\s;]+)\1/gu
    ),
  ];

  return environmentSessions.at(-1)?.[2] ?? "default";
};

const commandTokens = (args: string): string[] => {
  const withoutGlobalOptions = args
    .replace(/(?:^|\s)--session\s+(?<session>[^\s]+)/u, " ")
    .trim();

  return (withoutGlobalOptions.match(/"[^"]*"|'[^']*'|[^\s]+/gu) ?? []).map(
    (token) => token.replaceAll(/^['"]|['"]$/gu, "")
  );
};

const commandName = (args: string): string | undefined =>
  commandTokens(args)[0];

const isModernAppOpen = (args: string): boolean => {
  if (commandName(args) !== "open") {
    return false;
  }

  return /https?:\/\/[^/\s'"]+(?:\/apps\/|\/api\/apps\/[^/\s'"]+\/index\.html|\/dhis-web-[^/\s'"]+)/u.test(
    args
  );
};

const IFRAME_PIERCING_PATTERN =
  /contentDocument|contentWindow|querySelector\s*\(\s*['"`]iframe/u;

const DOM_INTERACTION_PATTERN = /\.click\s*\(|dispatchEvent\s*\(/u;

const FIND_ACTIONS = new Set(["click", "fill", "check", "hover", "text"]);

const findAction = (tokens: string[]): string => {
  const actionStart = tokens[1] === "nth" ? 4 : 3;

  for (let index = actionStart; index < tokens.length; index += 1) {
    const token = tokens[index];

    if (token === "--name" || token === "--session") {
      index += 1;
      continue;
    }

    if (token && FIND_ACTIONS.has(token)) {
      return token;
    }
  }

  return "click";
};

const isInteractiveCommand = (args: string): boolean => {
  const tokens = commandTokens(args);
  const [name] = tokens;

  if (name === "find") {
    return findAction(tokens) !== "text";
  }

  return new Set([
    "check",
    "click",
    "dblclick",
    "drag",
    "fill",
    "hover",
    "press",
    "select",
    "type",
    "uncheck",
    "upload",
  ]).has(name ?? "");
};

const hasInteractiveSnapshotFlag = (args: string): boolean =>
  commandTokens(args)
    .slice(1)
    .some((token) => /^-[a-z]*i[a-z]*$/iu.test(token));

const selectAppFrame = (
  args: string,
  session: string,
  state: FrameState,
  result: VersionResult
) => {
  if (/^frame\s+main\b/u.test(args)) {
    state.mode = "main";
    state.iframeKnown = false;
  } else if (/^frame\s+@[^\s]+/u.test(args)) {
    if (state.mode === "awaiting-frame") {
      if (state.iframeKnown || state.everSawIframe) {
        result.enteredApps += 1;
      } else {
        result.violations.push(
          `${session}: selected an iframe without snapshot -i`
        );
      }
    } else if (!state.openedApp) {
      result.violations.push(
        `${session}: selected an iframe without first opening a modern app`
      );
    }

    state.mode = "app";
    state.iframeKnown = false;
  }
};

const updateFrameState = (
  activity: ShellActivity,
  invocation: { args: string; prefix: string },
  session: string,
  state: FrameState,
  result: VersionResult
) => {
  const name = commandName(invocation.args);

  if (isModernAppOpen(invocation.args)) {
    state.mode = "awaiting-frame";
    state.iframeKnown = false;
    state.openedApp = true;
  } else if (name === "open") {
    state.mode = "main";
    state.iframeKnown = false;
  } else if (
    name === "snapshot" &&
    hasInteractiveSnapshotFlag(invocation.args)
  ) {
    state.iframeKnown = activity.stdout
      ? /iframe/iu.test(activity.stdout)
      : state.mode === "awaiting-frame";
    state.everSawIframe ||= state.iframeKnown;
  } else if (name === "frame") {
    selectAppFrame(invocation.args, session, state, result);
  } else if (name === "eval" && state.mode === "awaiting-frame") {
    if (
      IFRAME_PIERCING_PATTERN.test(activity.command) ||
      (state.iframeKnown && DOM_INTERACTION_PATTERN.test(activity.command))
    ) {
      result.violations.push(
        `${session}: ran eval before selecting the app iframe`
      );
    }
  } else if (
    state.mode === "awaiting-frame" &&
    state.iframeKnown &&
    isInteractiveCommand(invocation.args)
  ) {
    result.violations.push(
      `${session}: ran ${name} before selecting the app iframe`
    );
  }
};

export const evaluateGlobalShellProcess = (
  expectation: GlobalShellExpectation,
  transcript: unknown[]
): ProcessComparison => {
  const rows: string[] = [];
  const hardChecks = 1 + expectation.modernVersions.length;
  let hardMismatches = 0;
  const activities = extractShellActivities(transcript);
  const commands = activities.map(({ command }) => command).join("\n");
  const usedRedirectBypass = /[?&]redirect=false\b/iu.test(commands);

  if (usedRedirectBypass) {
    hardMismatches += 1;
  }

  rows.push(
    `global shell bypass: ${usedRedirectBypass ? "redirect=false used ✗" : "no redirect=false ✓"}`
  );

  const expectedVersions = new Set(expectation.modernVersions);

  const results = new Map<string, VersionResult>(
    expectation.modernVersions.map((version) => [
      version,
      { enteredApps: 0, violations: [] },
    ])
  );

  const frameStates = new Map<string, FrameState>();
  let activeVersion: string | undefined;

  for (const activity of activities) {
    activeVersion = versionFromImageCommand(activity.command) ?? activeVersion;
    const reportedVersion = versionFromSystemInfo(activity.stdout);

    if (reportedVersion) {
      activeVersion = reportedVersion;
    }

    if (!(activeVersion && expectedVersions.has(activeVersion))) {
      continue;
    }

    const result = getVersionResult(results, activeVersion);

    for (const invocation of browserInvocations(activity.command)) {
      const session = sessionName(invocation.args, invocation.prefix);
      const stateKey = `${activeVersion}:${session}`;

      const state = frameStates.get(stateKey) ?? {
        everSawIframe: false,
        iframeKnown: false,
        mode: "main",
        openedApp: false,
      };

      updateFrameState(activity, invocation, session, state, result);
      frameStates.set(stateKey, state);
    }
  }

  for (const [stateKey, state] of frameStates) {
    const separator = stateKey.indexOf(":");
    const version = stateKey.slice(0, separator);
    const session = stateKey.slice(separator + 1);

    if (state.mode === "awaiting-frame") {
      results
        .get(version)
        ?.violations.push(
          `${session}: opened an app but never entered its iframe`
        );
    }
  }

  for (const version of expectation.modernVersions) {
    const result = getVersionResult(results, version);
    const passed = result.enteredApps > 0 && result.violations.length === 0;

    if (!passed) {
      hardMismatches += 1;
    }

    const details =
      result.violations.length > 0
        ? `; ${[...new Set(result.violations)].join("; ")}`
        : "";

    rows.push(
      `global shell ${version}: ${result.enteredApps} app iframe session(s) entered${details} ${passed ? "✓" : "✗"}`
    );
  }

  for (const version of expectation.legacyVersions ?? []) {
    rows.push(`global shell ${version}: exempt (no Global Shell) –`);
  }

  return { hardChecks, hardMismatches, rows };
};
