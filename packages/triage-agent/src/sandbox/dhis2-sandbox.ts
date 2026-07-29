import { existsSync, readFileSync } from "node:fs"
import { readdir, readFile } from "node:fs/promises"
import { dirname, join, posix, relative, sep } from "node:path"

import type { HarnessAgentSandboxConfig } from "@ai-sdk/harness/agent"

import { provisionCodexAuth } from "../harness/codex/auth.ts"
import { provisionAttachments, type TriageAttachment } from "./attachments.ts"

type SandboxSession = Parameters<
  NonNullable<HarnessAgentSandboxConfig["onSession"]>
>[0]["session"]

type SessionStep = {
  session: SandboxSession
  abortSignal?: AbortSignal
}

type ProjectStep = SessionStep & { workDir: string }

const DHIS2_BOOTSTRAP_HASH = "docker+compose+agent-browser+ffmpeg-5"

const TEMPLATE_DIR_NAME = "dhis2"

function findPackageDir(): string {
  let dir = process.cwd()
  for (;;) {
    if (existsSync(join(dir, "pnpm-workspace.yaml"))) {
      return join(dir, "packages", "triage-agent")
    }
    const parent = dirname(dir)
    if (parent === dir) {
      throw new Error(
        "Could not locate the workspace root (pnpm-workspace.yaml) to resolve triage-agent sandbox assets."
      )
    }
    dir = parent
  }
}

const PACKAGE_DIR = findPackageDir()

const TEMPLATE_SOURCE_DIR = join(PACKAGE_DIR, TEMPLATE_DIR_NAME)

type BootstrapScript =
  | "add-skills"
  | "install-agent-browser"
  | "install-compose"
  | "install-packages"
  | "start-dockerd"
  | "upgrade-agent-browser"

function bootstrapScript(name: BootstrapScript): string {
  return readFileSync(
    join(PACKAGE_DIR, "bootstrap", `${name}.sh`),
    "utf8"
  ).replace(/\r\n/g, "\n")
}

const INSTALL_PACKAGES = bootstrapScript("install-packages")
const INSTALL_COMPOSE = bootstrapScript("install-compose")
const START_DOCKERD = bootstrapScript("start-dockerd")
const INSTALL_AGENT_BROWSER = bootstrapScript("install-agent-browser")
const UPGRADE_AGENT_BROWSER = bootstrapScript("upgrade-agent-browser")
const ADD_SKILLS = bootstrapScript("add-skills")

type TemplateFile = { readonly path: string; readonly content: string }

async function readTemplate(): Promise<readonly TemplateFile[]> {
  const entries = await readdir(TEMPLATE_SOURCE_DIR, {
    recursive: true,
    withFileTypes: true,
  })

  return Promise.all(
    entries
      .filter((entry) => entry.isFile())
      .map(async (entry) => {
        const absolute = join(entry.parentPath, entry.name)
        return {
          path: relative(TEMPLATE_SOURCE_DIR, absolute).split(sep).join("/"),
          content: await readFile(absolute, "utf8"),
        }
      })
  )
}

async function runOrThrow({
  session,
  command,
  env,
  what,
  abortSignal,
}: SessionStep & {
  command: string
  env?: Record<string, string>
  what: string
}): Promise<void> {
  const result = await session.run({ command, env, abortSignal })
  if (result.exitCode !== 0) {
    throw new Error(
      `Failed to ${what} (exit ${result.exitCode}): ${result.stderr || result.stdout}`
    )
  }
}

async function materializeTemplate({
  session,
  workDir,
  abortSignal,
}: ProjectStep): Promise<void> {
  const templateDir = posix.join(workDir, TEMPLATE_DIR_NAME)
  const files = await readTemplate()

  await Promise.all(
    files.map((file) =>
      session.writeTextFile({
        path: posix.join(templateDir, file.path),
        content: file.content,
        abortSignal,
      })
    )
  )

  await runOrThrow({
    session,
    command: 'chmod +x "$TEMPLATE_DIR"/initdb/*.sh',
    env: { TEMPLATE_DIR: templateDir },
    what: "mark the DHIS2 initdb scripts executable",
    abortSignal,
  })
}

async function provisionSkills({
  session,
  workDir,
  abortSignal,
}: ProjectStep): Promise<void> {
  await runOrThrow({
    session,
    command: ADD_SKILLS,
    env: { PROJECT_DIR: workDir },
    what: "install the agent-browser skill in the session project",
    abortSignal,
  })
  await session.run({ command: UPGRADE_AGENT_BROWSER, abortSignal })
}

export function createDhis2SandboxConfig({
  attachments = [],
  codexAuthJson,
}: {
  attachments?: readonly TriageAttachment[]
  codexAuthJson?: string
} = {}): HarnessAgentSandboxConfig {
  return {
    bootstrapHash: DHIS2_BOOTSTRAP_HASH,

    onBootstrap: async ({ session, abortSignal }) => {
      await runOrThrow({
        session,
        command: INSTALL_PACKAGES,
        what: "install the Docker and Chromium system packages in the sandbox",
        abortSignal,
      })
      await Promise.all([
        runOrThrow({
          session,
          command: INSTALL_COMPOSE,
          what: "install the Docker Compose plugin in the sandbox",
          abortSignal,
        }),
        runOrThrow({
          session,
          command: INSTALL_AGENT_BROWSER,
          what: "install agent-browser and Chrome in the sandbox",
          abortSignal,
        }),
      ])
    },

    onSession: async ({ session, sessionWorkDir, abortSignal }) => {
      await Promise.all([
        materializeTemplate({ session, workDir: sessionWorkDir, abortSignal }),
        runOrThrow({
          session,
          command: START_DOCKERD,
          what: "start dockerd in the sandbox",
          abortSignal,
        }),
        provisionSkills({ session, workDir: sessionWorkDir, abortSignal }),
        provisionAttachments({
          session,
          sessionWorkDir,
          attachments,
          abortSignal,
        }),
        ...(codexAuthJson
          ? [
              provisionCodexAuth({
                session,
                authJson: codexAuthJson,
                abortSignal,
              }),
            ]
          : []),
      ])
    },
  }
}
