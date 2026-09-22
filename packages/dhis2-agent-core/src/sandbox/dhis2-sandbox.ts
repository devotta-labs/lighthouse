import { readFileSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import nodePath from "node:path";

import type { HarnessAgentSandboxConfig } from "@ai-sdk/harness/agent";

import { PACKAGE_DIR } from "../package-dir.ts";
import type { Dhis2Attachment } from "./attachments.ts";
import { provisionAttachments } from "./attachments.ts";
import { createCodexAuthSandboxConfig } from "./codex-auth.ts";

const { join, posix, relative, sep } = nodePath;

type SandboxSession = Parameters<
  NonNullable<HarnessAgentSandboxConfig["onSession"]>
>[0]["session"];

interface SessionStep {
  abortSignal?: AbortSignal;
  session: SandboxSession;
}

type ProjectStep = SessionStep & { workDir: string };

const DHIS2_BOOTSTRAP_HASH = "docker+compose+agent-browser+ffmpeg-6";

const TEMPLATE_DIR_NAME = "dhis2";

const TEMPLATE_SOURCE_DIR = join(PACKAGE_DIR, TEMPLATE_DIR_NAME);

type BootstrapScript =
  | "add-skills"
  | "install-agent-browser"
  | "install-compose"
  | "install-packages"
  | "start-dockerd"
  | "upgrade-agent-browser";

const bootstrapScript = (name: BootstrapScript): string =>
  readFileSync(
    join(PACKAGE_DIR, "bootstrap", `${name}.sh`),
    "utf-8"
  ).replaceAll("\r\n", "\n");

const INSTALL_PACKAGES = bootstrapScript("install-packages");

const INSTALL_COMPOSE = bootstrapScript("install-compose");

const START_DOCKERD = bootstrapScript("start-dockerd");

const INSTALL_AGENT_BROWSER = bootstrapScript("install-agent-browser");

const UPGRADE_AGENT_BROWSER = bootstrapScript("upgrade-agent-browser");

const ADD_SKILLS = bootstrapScript("add-skills");

interface TemplateFile {
  readonly content: string;
  readonly path: string;
}

const readTemplate = async (): Promise<readonly TemplateFile[]> => {
  const entries = await readdir(TEMPLATE_SOURCE_DIR, {
    recursive: true,
    withFileTypes: true,
  });

  return Promise.all(
    entries.flatMap((entry) => {
      if (!entry.isFile()) {
        return [];
      }

      return [
        (async () => {
          const absolute = join(entry.parentPath, entry.name);

          return {
            content: await readFile(absolute, "utf-8"),
            path: relative(TEMPLATE_SOURCE_DIR, absolute).split(sep).join("/"),
          };
        })(),
      ];
    })
  );
};

const runOrThrow = async ({
  session,
  command,
  env,
  what,
  abortSignal,
}: SessionStep & {
  command: string;
  env?: Record<string, string>;
  what: string;
}): Promise<void> => {
  const result = await session.run({ abortSignal, command, env });

  if (result.exitCode !== 0) {
    throw new Error(
      `Failed to ${what} (exit ${result.exitCode}): ${result.stderr || result.stdout}`
    );
  }
};

const materializeTemplate = async ({
  session,
  workDir,
  abortSignal,
}: ProjectStep): Promise<void> => {
  const templateDir = posix.join(workDir, TEMPLATE_DIR_NAME);
  const files = await readTemplate();

  await Promise.all(
    files.map((file) =>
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
};

const provisionSkills = async ({
  session,
  workDir,
  abortSignal,
}: ProjectStep): Promise<void> => {
  await runOrThrow({
    abortSignal,
    command: ADD_SKILLS,
    env: { PROJECT_DIR: workDir },
    session,
    what: "install the agent-browser skill in the session project",
  });
  await session.run({ abortSignal, command: UPGRADE_AGENT_BROWSER });
};

export const createDhis2SandboxConfig = ({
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
} = {}): HarnessAgentSandboxConfig => {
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
};
