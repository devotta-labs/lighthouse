import { readFileSync } from "node:fs";
import { posix, resolve } from "node:path";

import type { HarnessAgentSandboxConfig } from "@ai-sdk/harness/agent";

import { type Dhis2Attachment, provisionAttachments } from "./attachments.ts";
import { createCodexAuthSandboxConfig } from "./codex-auth.ts";

type SandboxSession = Parameters<
  NonNullable<HarnessAgentSandboxConfig["onSession"]>
>[0]["session"];

interface SessionStep {
  abortSignal?: AbortSignal;
  session: SandboxSession;
}

type ProjectStep = SessionStep & { workDir: string };

const DHIS2_BOOTSTRAP_HASH = "docker+compose+agent-browser+ffmpeg-5";

const TEMPLATE_DIR_NAME = "dhis2";

const INSTALL_PACKAGES = readFileSync(
  resolve(
    process.cwd(),
    "../../packages/dhis2-agent-core/bootstrap/install-packages.sh"
  ),
  "utf8"
).replace(/\r\n/g, "\n");
const INSTALL_COMPOSE = readFileSync(
  resolve(
    process.cwd(),
    "../../packages/dhis2-agent-core/bootstrap/install-compose.sh"
  ),
  "utf8"
).replace(/\r\n/g, "\n");
const START_DOCKERD = readFileSync(
  resolve(
    process.cwd(),
    "../../packages/dhis2-agent-core/bootstrap/start-dockerd.sh"
  ),
  "utf8"
).replace(/\r\n/g, "\n");
const INSTALL_AGENT_BROWSER = readFileSync(
  resolve(
    process.cwd(),
    "../../packages/dhis2-agent-core/bootstrap/install-agent-browser.sh"
  ),
  "utf8"
).replace(/\r\n/g, "\n");
const UPGRADE_AGENT_BROWSER = readFileSync(
  resolve(
    process.cwd(),
    "../../packages/dhis2-agent-core/bootstrap/upgrade-agent-browser.sh"
  ),
  "utf8"
).replace(/\r\n/g, "\n");
const ADD_SKILLS = readFileSync(
  resolve(
    process.cwd(),
    "../../packages/dhis2-agent-core/bootstrap/add-skills.sh"
  ),
  "utf8"
).replace(/\r\n/g, "\n");

interface TemplateFile {
  readonly content: string;
  readonly path: string;
}

const TEMPLATE_FILES: readonly TemplateFile[] = [
  {
    content: readFileSync(
      resolve(process.cwd(), "../../packages/dhis2-agent-core/dhis2/README.md"),
      "utf8"
    ),
    path: "README.md",
  },
  {
    content: readFileSync(
      resolve(
        process.cwd(),
        "../../packages/dhis2-agent-core/dhis2/compose.yml"
      ),
      "utf8"
    ),
    path: "compose.yml",
  },
  {
    content: readFileSync(
      resolve(process.cwd(), "../../packages/dhis2-agent-core/dhis2/dhis.conf"),
      "utf8"
    ),
    path: "dhis.conf",
  },
  {
    content: readFileSync(
      resolve(
        process.cwd(),
        "../../packages/dhis2-agent-core/dhis2/initdb/10-restore-dump.sh"
      ),
      "utf8"
    ),
    path: "initdb/10-restore-dump.sh",
  },
];

async function runOrThrow({
  session,
  command,
  env,
  what,
  abortSignal,
}: SessionStep & {
  command: string;
  env?: Record<string, string>;
  what: string;
}): Promise<void> {
  const result = await session.run({ abortSignal, command, env });
  if (result.exitCode !== 0) {
    throw new Error(
      `Failed to ${what} (exit ${result.exitCode}): ${result.stderr || result.stdout}`
    );
  }
}

async function materializeTemplate({
  session,
  workDir,
  abortSignal,
}: ProjectStep): Promise<void> {
  const templateDir = posix.join(workDir, TEMPLATE_DIR_NAME);

  await Promise.all(
    TEMPLATE_FILES.map((file) =>
      session.writeTextFile({
        abortSignal,
        content: file.content,
        path: posix.join(templateDir, file.path),
      })
    )
  );

  await runOrThrow({
    abortSignal,
    command: 'chmod +x "$TEMPLATE_DIR"/initdb/*.sh',
    env: { TEMPLATE_DIR: templateDir },
    session,
    what: "mark the DHIS2 initdb scripts executable",
  });
}

async function provisionSkills({
  session,
  workDir,
  abortSignal,
}: ProjectStep): Promise<void> {
  await runOrThrow({
    abortSignal,
    command: ADD_SKILLS,
    env: { PROJECT_DIR: workDir },
    session,
    what: "install the agent-browser skill in the session project",
  });
  await session.run({ abortSignal, command: UPGRADE_AGENT_BROWSER });
}

export function createDhis2SandboxConfig({
  attachments = [],
  codexAuthJson,
  dumpUrl,
  image,
  overwriteCodexAuth = false,
}: {
  attachments?: readonly Dhis2Attachment[];
  codexAuthJson?: string;
  dumpUrl?: string;
  image?: string;
  overwriteCodexAuth?: boolean;
} = {}): HarnessAgentSandboxConfig {
  const codexAuthConfig = createCodexAuthSandboxConfig(
    codexAuthJson,
    overwriteCodexAuth
  );

  return {
    bootstrapHash: DHIS2_BOOTSTRAP_HASH,

    onBootstrap: async ({ session, abortSignal }) => {
      await runOrThrow({
        abortSignal,
        command: INSTALL_PACKAGES,
        session,
        what: "install the Docker and Chromium system packages in the sandbox",
      });
      await Promise.all([
        runOrThrow({
          abortSignal,
          command: INSTALL_COMPOSE,
          session,
          what: "install the Docker Compose plugin in the sandbox",
        }),
        runOrThrow({
          abortSignal,
          command: INSTALL_AGENT_BROWSER,
          session,
          what: "install agent-browser and Chrome in the sandbox",
        }),
      ]);
    },

    onSession: async (sessionOptions) => {
      const { session, sessionWorkDir, abortSignal } = sessionOptions;
      const codexAuthProvisioning = codexAuthConfig.onSession?.(sessionOptions);

      await materializeTemplate({
        abortSignal,
        session,
        workDir: sessionWorkDir,
      });

      const environment = [
        image ? `DHIS2_IMAGE=${image}` : null,
        dumpUrl ? `DHIS2_DB_DUMP_URL=${dumpUrl}` : null,
      ].filter((line): line is string => line !== null);
      if (environment.length > 0) {
        await session.writeTextFile({
          abortSignal,
          content: `${environment.join("\n")}\n`,
          path: posix.join(sessionWorkDir, TEMPLATE_DIR_NAME, ".env"),
        });
      }

      await Promise.all([
        runOrThrow({
          abortSignal,
          command: START_DOCKERD,
          session,
          what: "start dockerd in the sandbox",
        }),
        provisionSkills({ abortSignal, session, workDir: sessionWorkDir }),
        provisionAttachments({
          abortSignal,
          attachments,
          session,
          sessionWorkDir,
        }),
        ...(codexAuthProvisioning ? [codexAuthProvisioning] : []),
      ]);
    },
  };
}
