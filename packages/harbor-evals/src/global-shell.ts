type JsonRecord = Record<string, unknown>;

export interface GlobalShellExpectation {
  legacyVersions?: string[];
  modernVersions: string[];
}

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

function getVersionResult(
  results: Map<string, VersionResult>,
  version: string
): VersionResult {
  const result = results.get(version);
  if (!result) {
    throw new Error(`Missing evaluation result for DHIS2 ${version}`);
  }
  return result;
}

function record(value: unknown): JsonRecord | undefined {
  return typeof value === "object" && value !== null
    ? (value as JsonRecord)
    : undefined;
}

function shellOutput(value: unknown): string | undefined {
  const output = record(value);
  if (typeof output?.stdout === "string") {
    return output.stdout;
  }
  return typeof output?.output === "string" ? output.output : undefined;
}

export function extractShellActivities(transcript: unknown[]): ShellActivity[] {
  const activities: ShellActivity[] = [];

  for (const entry of transcript) {
    const item = record(entry);
    if (!item) {
      continue;
    }

    // Legacy harness transcript format.
    const legacyInput = record(item.input);
    if (
      item.type === "tool-call" &&
      (item.tool === "bash" || item.tool === "Monitor") &&
      typeof legacyInput?.command === "string"
    ) {
      activities.push({ command: legacyInput.command });
    }

    // AI SDK UIMessage transcript format.
    if (!Array.isArray(item.parts)) {
      continue;
    }
    for (const rawPart of item.parts) {
      const part = record(rawPart);
      const input = record(part?.input);
      const toolName =
        typeof part?.toolName === "string"
          ? part.toolName
          : typeof part?.type === "string" && part.type.startsWith("tool-")
            ? part.type.slice("tool-".length)
            : undefined;
      if (
        (toolName === "bash" || toolName === "Monitor") &&
        typeof input?.command === "string"
      ) {
        activities.push({
          command: input.command,
          stdout: shellOutput(part?.output),
        });
      }
    }
  }

  return activities;
}

function versionFromImageCommand(command: string): string | undefined {
  if (/\bdhis2\/core-dev:master\b/.test(command)) {
    return "2.44";
  }
  return command.match(/\bdhis2\/core:(2\.\d+)\b/)?.[1];
}

function versionFromSystemInfo(stdout: string | undefined): string | undefined {
  return stdout?.match(/"version"\s*:\s*"(2\.\d+)/)?.[1];
}

function browserInvocations(command: string) {
  const invocations: Array<{ args: string; prefix: string }> = [];
  const pattern = /\b(?:npx\s+)?agent-browser\s+([^;\n|&]+)/g;
  for (const match of command.matchAll(pattern)) {
    const args = match[1];
    if (!args) {
      continue;
    }
    invocations.push({
      args: args.trim(),
      prefix: command.slice(0, match.index),
    });
  }
  return invocations;
}

function sessionName(args: string, prefix: string): string {
  const argumentSession = args.match(/(?:^|\s)--session\s+([^\s]+)/)?.[1];
  if (argumentSession) {
    return argumentSession.replace(/^['"]|['"]$/g, "");
  }

  const environmentSessions = [
    ...prefix.matchAll(/\bAGENT_BROWSER_SESSION=(['"]?)([^'"\s;]+)\1/g),
  ];
  return environmentSessions.at(-1)?.[2] ?? "default";
}

function commandTokens(args: string): string[] {
  const withoutGlobalOptions = args
    .replace(/(?:^|\s)--session\s+([^\s]+)/, " ")
    .trim();
  return (withoutGlobalOptions.match(/"[^"]*"|'[^']*'|[^\s]+/g) ?? []).map(
    (token) => token.replace(/^['"]|['"]$/g, "")
  );
}

const commandName = (args: string): string | undefined =>
  commandTokens(args)[0];

function isModernAppOpen(args: string): boolean {
  if (commandName(args) !== "open") {
    return false;
  }
  return /https?:\/\/[^/\s'"]+(?:\/apps\/|\/api\/apps\/[^/\s'"]+\/index\.html|\/dhis-web-[^/\s'"]+)/.test(
    args
  );
}

const IFRAME_PIERCING_PATTERN =
  /contentDocument|contentWindow|querySelector\s*\(\s*['"`]iframe/;

const DOM_INTERACTION_PATTERN = /\.click\s*\(|dispatchEvent\s*\(/;

const FIND_ACTIONS = new Set(["click", "fill", "check", "hover", "text"]);

function findAction(tokens: string[]): string {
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
}

function isInteractiveCommand(args: string): boolean {
  const tokens = commandTokens(args);
  const name = tokens[0];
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
}

function hasInteractiveSnapshotFlag(args: string): boolean {
  return commandTokens(args)
    .slice(1)
    .some((token) => /^-[a-z]*i[a-z]*$/i.test(token));
}

export function evaluateGlobalShellProcess(
  expectation: GlobalShellExpectation,
  transcript: unknown[]
): ProcessComparison {
  const rows: string[] = [];
  const hardChecks = 1 + expectation.modernVersions.length;
  let hardMismatches = 0;
  const activities = extractShellActivities(transcript);
  const commands = activities.map(({ command }) => command).join("\n");
  const usedRedirectBypass = /[?&]redirect=false\b/i.test(commands);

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
          ? /iframe/i.test(activity.stdout)
          : state.mode === "awaiting-frame";
        state.everSawIframe = state.everSawIframe || state.iframeKnown;
      } else if (name === "frame") {
        if (/^frame\s+main\b/.test(invocation.args)) {
          state.mode = "main";
          state.iframeKnown = false;
        } else if (/^frame\s+@[^\s]+/.test(invocation.args)) {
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
}
