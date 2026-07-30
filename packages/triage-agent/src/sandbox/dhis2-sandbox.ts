import { existsSync, readFileSync } from "node:fs"
import { readdir, readFile } from "node:fs/promises"
import { dirname, join, posix, relative, sep } from "node:path"

import type { HarnessAgentSandboxConfig } from "@ai-sdk/harness/agent"

import { provisionCodexAuth } from "../harness/codex/auth.ts"
import { provisionAttachments, type TriageAttachment } from "./attachments.ts"
import {
  dhis2SandboxEnvironment,
  resolveDhis2Environment,
  type Dhis2Environment,
} from "./environment.ts"

type SandboxSession = Parameters<
  NonNullable<HarnessAgentSandboxConfig["onSession"]>
>[0]["session"]

type SessionStep = {
  session: SandboxSession
  abortSignal?: AbortSignal
}

type ProjectStep = SessionStep & { workDir: string }

// The hash keys the reusable sandbox snapshot, so it has to change whenever the
// bootstrap does. Each environment gets its own snapshot: the source one carries
// a JDK, Maven, Tomcat, a dhis2-core checkout and a warm Maven repository.
const DHIS2_BOOTSTRAP_HASH: Record<Dhis2Environment, string> = {
  image: "docker+compose+agent-browser+ffmpeg-5",
  source:
    "docker+compose+agent-browser+ffmpeg+jdk17+maven+tomcat9+dhis2-core-1",
}

const TEMPLATE_DIR_NAME: Record<Dhis2Environment, string> = {
  image: "dhis2",
  source: "dhis2-source",
}

// writeTextFile drops the executable bit, so the template's scripts get it back
// after materialization.
const TEMPLATE_EXECUTABLES: Record<Dhis2Environment, string> = {
  image: 'chmod +x "$TEMPLATE_DIR"/initdb/*.sh',
  source: 'chmod +x "$TEMPLATE_DIR"/*.sh "$TEMPLATE_DIR"/initdb/*.sh',
}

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

type BootstrapScript =
  | "add-skills"
  | "clone-dhis2-core"
  | "install-agent-browser"
  | "install-compose"
  | "install-jdk-maven"
  | "install-packages"
  | "start-dockerd"
  | "upgrade-agent-browser"
  | "warm-maven-cache"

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
const INSTALL_JDK_MAVEN = bootstrapScript("install-jdk-maven")
const CLONE_DHIS2_CORE = bootstrapScript("clone-dhis2-core")
const WARM_MAVEN_CACHE = bootstrapScript("warm-maven-cache")

type TemplateFile = { readonly path: string; readonly content: string }

async function readTemplate(
  templateSourceDir: string
): Promise<readonly TemplateFile[]> {
  const entries = await readdir(templateSourceDir, {
    recursive: true,
    withFileTypes: true,
  })

  return Promise.all(
    entries
      .filter((entry) => entry.isFile())
      .map(async (entry) => {
        const absolute = join(entry.parentPath, entry.name)
        return {
          path: relative(templateSourceDir, absolute).split(sep).join("/"),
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
  environment,
  abortSignal,
}: ProjectStep & { environment: Dhis2Environment }): Promise<void> {
  const templateDirName = TEMPLATE_DIR_NAME[environment]
  const templateDir = posix.join(workDir, templateDirName)
  const files = await readTemplate(join(PACKAGE_DIR, templateDirName))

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
    command: TEMPLATE_EXECUTABLES[environment],
    env: { TEMPLATE_DIR: templateDir },
    what: "mark the DHIS2 template scripts executable",
    abortSignal,
  })
}

/**
 * Everything the source environment needs baked into the snapshot: a JDK, Maven,
 * Tomcat, a dhis2-core checkout, and a warm Maven repository from building
 * master. The warm-up is best effort — without it the agent's first build pays
 * for the downloads.
 */
async function provisionSource({
  session,
  env,
  abortSignal,
}: SessionStep & { env: Record<string, string> }): Promise<void> {
  await Promise.all([
    runOrThrow({
      session,
      command: INSTALL_JDK_MAVEN,
      env,
      what: "install the JDK, Maven and Tomcat in the sandbox",
      abortSignal,
    }),
    runOrThrow({
      session,
      command: CLONE_DHIS2_CORE,
      env,
      what: "clone dhis2-core into the sandbox",
      abortSignal,
    }),
  ])
  await session.run({ command: WARM_MAVEN_CACHE, env, abortSignal })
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
  environment = resolveDhis2Environment(),
}: {
  attachments?: readonly TriageAttachment[]
  codexAuthJson?: string
  environment?: Dhis2Environment
} = {}): HarnessAgentSandboxConfig {
  const sourceEnv = dhis2SandboxEnvironment(environment)

  return {
    bootstrapHash: DHIS2_BOOTSTRAP_HASH[environment],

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
        ...(environment === "source"
          ? [
              provisionSource({
                session,
                env: sourceEnv,
                abortSignal,
              }),
            ]
          : []),
      ])
    },

    onSession: async ({ session, sessionWorkDir, abortSignal }) => {
      await Promise.all([
        materializeTemplate({
          session,
          workDir: sessionWorkDir,
          environment,
          abortSignal,
        }),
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
