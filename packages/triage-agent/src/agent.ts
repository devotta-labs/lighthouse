import { HarnessAgent } from "@ai-sdk/harness/agent"
import { createClaudeCode } from "@ai-sdk/harness-claude-code"
import { createVercelSandbox } from "@ai-sdk/sandbox-vercel"

import { dhis2SandboxConfig } from "./dhis2-sandbox.ts"

const TRIAGE_INSTRUCTIONS = `You are a triage agent for DHIS2 repositories.

Your job is to investigate an issue or a failing check and report what you find.
- Read before you write. Prefer targeted greps over broad file dumps.
- State findings as file:line references so they can be verified.
- Do not push, open PRs, or otherwise change anything outside the sandbox.
- When you are unsure, say so explicitly instead of guessing.

A DHIS2 instance is available when you need to reproduce behaviour against a
live server. It is not started for you: read ./dhis2/README.md, which covers
starting the stack and swapping the DHIS2 version, the database dump and the
Postgres version. Starting it takes a few minutes and it then serves on
http://localhost:8080.`

// Pro plan ceilings are 8 vCPU / 16 GB and 24h. DHIS2 needs the headroom:
// Tomcat and Postgres run side by side, and Flyway migrations against a full
// demo database are memory-hungry.
const SANDBOX_VCPUS = 8
const SANDBOX_TIMEOUT_MS = 4 * 60 * 60 * 1_000

export function createTriageAgent(oauthToken: string) {
  return new HarnessAgent({
    id: "dhis2-triage",
    harness: createClaudeCode({
      model: "claude-opus-5",
      /*
       * Pin the resolver to an empty direct-auth object. This skips the AI
       * Gateway branch and leaves every Anthropic field undefined, so the
       * bridge starts with no injected key — required, because
       * `ANTHROPIC_API_KEY` overrides a subscription login even when the CLI
       * is otherwise authenticated.
       */
      auth: { anthropic: {} },
    }),
    sandbox: createVercelSandbox({
      // 4000: the Claude Code bridge binds this inside the sandbox and the
      // adapter reaches it over a sandbox-proxied WebSocket.
      // 8080: DHIS2, when the agent starts it.
      ports: [4000, 8080],
      runtime: "node24",
      resources: { vcpus: SANDBOX_VCPUS },
      timeout: SANDBOX_TIMEOUT_MS,
      /*
       * Sandbox-wide defaults, inherited by every command the harness runs —
       * including the bridge, and so the `claude` CLI it spawns. Neither knob
       * has a harness setting: the adapter's auth resolver only emits
       * `ANTHROPIC_API_KEY` / `ANTHROPIC_AUTH_TOKEN` / `ANTHROPIC_BASE_URL` or
       * the AI Gateway pair, and its Claude Agent SDK query options carry no
       * effort field.
       */
      env: {
        CLAUDE_CODE_OAUTH_TOKEN: oauthToken,
        // low | medium | high | xhigh | max. Opus 5 defaults to high. Sets the
        // depth of the adaptive thinking the adapter enables by default.
        CLAUDE_CODE_EFFORT_LEVEL: "low",
      },
    }),
    // Installs Docker into the template snapshot; drops the DHIS2 Compose
    // template into each session and starts dockerd.
    sandboxConfig: dhis2SandboxConfig,
    instructions: TRIAGE_INSTRUCTIONS,
    /*
     * Docker needs Bash, and both `allow-reads` and `allow-edits` route every
     * Bash call through an approval prompt. Triage still only inspects — that
     * is enforced by the instructions, not by the permission mode.
     */
    permissionMode: "allow-all",
  })
}
