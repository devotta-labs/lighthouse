import type { HarnessAgentSkill } from "@ai-sdk/harness/agent";

const AGENT_BROWSER_DESCRIPTION =
  "Browser automation CLI for AI agents. Use for web UI testing, screenshots, form interactions, and other browser-driven investigation.";

export const agentBrowserSkill: HarnessAgentSkill = {
  content: `# agent-browser

Fast browser automation CLI for AI agents. Chrome/Chromium is available through
CDP with accessibility-tree snapshots and compact element references.

Before running any agent-browser command, load the workflow content that matches
the installed CLI:

\`\`\`bash
agent-browser skills get core
\`\`\`

Use \`agent-browser skills get core --full\` when you need the full command
reference or troubleshooting guidance. The CLI-provided skill is authoritative
because it always matches the installed version.`,
  description: AGENT_BROWSER_DESCRIPTION,
  name: "agent-browser",
};
