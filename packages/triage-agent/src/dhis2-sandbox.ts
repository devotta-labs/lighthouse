import { readdir, readFile } from "node:fs/promises"
import { join, posix, relative, sep } from "node:path"
import { fileURLToPath } from "node:url"

import type { HarnessAgentSandboxConfig } from "@ai-sdk/harness/agent"

/**
 * Derived rather than imported from `@ai-sdk/provider-utils`, which is only a
 * transitive dependency here.
 */
type SandboxSession = Parameters<
  NonNullable<HarnessAgentSandboxConfig["onSession"]>
>[0]["session"]

/**
 * Bump whenever the bootstrap changes — including the default images in
 * `dhis2/compose.yml`, which the bootstrap pre-pulls. It keys the reusable
 * sandbox template snapshot, so a stale value means sessions keep forking a
 * snapshot built by the previous version of the bootstrap.
 */
const DHIS2_BOOTSTRAP_HASH = "docker+compose+images-1"

/** Directory the template is materialized into, relative to the work dir. */
const TEMPLATE_DIR_NAME = "dhis2"

/** Host-side source of truth, committed next to `src/`. */
const TEMPLATE_SOURCE_DIR = fileURLToPath(
  new URL(`../${TEMPLATE_DIR_NAME}`, import.meta.url)
)

/**
 * Amazon Linux 2023 ships neither Docker nor the Compose plugin.
 */
const INSTALL_DOCKER = `
set -euo pipefail
sudo dnf install --assumeyes docker
sudo mkdir -p /usr/local/lib/docker/cli-plugins
sudo curl -fsSL \\
  https://github.com/docker/compose/releases/latest/download/docker-compose-linux-x86_64 \\
  -o /usr/local/lib/docker/cli-plugins/docker-compose
sudo chmod +x /usr/local/lib/docker/cli-plugins/docker-compose
sudo docker compose version
`

/**
 * There is no systemd in the sandbox, hence `nohup dockerd` rather than
 * `systemctl start docker`.
 */
const START_DOCKERD = `
set -uo pipefail
if sudo docker info > /dev/null 2>&1; then
  echo "dockerd already running"
  exit 0
fi
sudo nohup dockerd > /tmp/dockerd.log 2>&1 &
for _ in $(seq 1 60); do
  if sudo docker info > /dev/null 2>&1; then
    echo "dockerd ready"
    exit 0
  fi
  sleep 1
done
echo "dockerd failed to become ready within 60s" >&2
tail -20 /tmp/dockerd.log >&2
exit 1
`

/**
 * Quiesces the daemon so the image layers are fully on disk before the provider
 * snapshots the template. Best-effort: a lingering daemon is not worth failing
 * the whole bootstrap over.
 */
const STOP_DOCKERD = `
set -uo pipefail
if ! pgrep -x dockerd > /dev/null 2>&1; then
  echo "dockerd not running"
else
  sudo pkill -TERM dockerd || true
  for _ in $(seq 1 30); do
    if ! pgrep -x dockerd > /dev/null 2>&1; then break; fi
    sleep 1
  done
  pgrep -x dockerd > /dev/null 2>&1 && echo "warning: dockerd still running" >&2
fi
sudo sync
echo "quiesced"
`

/**
 * Pre-pulls the images `compose.yml` defaults to, so the common case starts in
 * about a minute instead of four. Driven through Compose rather than a hardcoded
 * image list so the defaults are declared in exactly one place. Any other
 * version the agent selects simply pulls on demand.
 */
const PULL_DEFAULT_IMAGES = `
set -euo pipefail
cd "$TEMPLATE_DIR"
sudo docker compose pull --quiet
sudo docker images --format '{{.Repository}}:{{.Tag}} {{.Size}}'
`

type TemplateFile = { readonly path: string; readonly content: string }

/** Reads the committed template, preserving its directory layout. */
async function readTemplate(): Promise<TemplateFile[]> {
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
          // Sandbox paths are POSIX regardless of the host platform.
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
}: {
  session: SandboxSession
  command: string
  env?: Record<string, string>
  what: string
  abortSignal?: AbortSignal
}): Promise<string> {
  const result = await session.run({ command, env, abortSignal })
  if (result.exitCode !== 0) {
    throw new Error(
      `Failed to ${what} (exit ${result.exitCode}): ${result.stderr || result.stdout}`
    )
  }
  return result.stdout
}

/** Writes `dhis2/` into `workDir` and returns its absolute path. */
async function materializeTemplate({
  session,
  workDir,
  abortSignal,
}: {
  session: SandboxSession
  workDir: string
  abortSignal?: AbortSignal
}): Promise<string> {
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

  // `writeTextFile` cannot set a mode. Postgres sources non-executable init
  // scripts into its entrypoint shell instead of running them, which would leak
  // the script's `set -u` into the entrypoint.
  await runOrThrow({
    session,
    command: 'chmod +x "$TEMPLATE_DIR"/initdb/*.sh',
    env: { TEMPLATE_DIR: templateDir },
    what: "mark the DHIS2 initdb scripts executable",
    abortSignal,
  })

  return templateDir
}

/**
 * Bakes Docker, the Compose plugin and the default DHIS2 images into the
 * template snapshot, then drops the Compose template into every session and
 * starts the daemon. Nothing is launched: bringing the stack up is the agent's
 * call, per `dhis2/README.md`.
 */
export const dhis2SandboxConfig: HarnessAgentSandboxConfig = {
  bootstrapHash: DHIS2_BOOTSTRAP_HASH,

  onBootstrap: async ({ session, workDir, abortSignal }) => {
    await runOrThrow({
      session,
      command: INSTALL_DOCKER,
      what: "install Docker in the sandbox",
      abortSignal,
    })

    const templateDir = await materializeTemplate({
      session,
      workDir,
      abortSignal,
    })

    await runOrThrow({
      session,
      command: START_DOCKERD,
      what: "start dockerd during bootstrap",
      abortSignal,
    })
    await runOrThrow({
      session,
      command: PULL_DEFAULT_IMAGES,
      env: { TEMPLATE_DIR: templateDir },
      what: "pre-pull the default DHIS2 images",
      abortSignal,
    })
    // Deliberately not thrown on: see STOP_DOCKERD.
    await session.run({ command: STOP_DOCKERD, abortSignal })
  },

  onSession: async ({ session, sessionWorkDir, abortSignal }) => {
    await materializeTemplate({
      session,
      workDir: sessionWorkDir,
      abortSignal,
    })
    await runOrThrow({
      session,
      command: START_DOCKERD,
      what: "start dockerd in the sandbox",
      abortSignal,
    })
  },
}
