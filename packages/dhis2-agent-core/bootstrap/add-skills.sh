#!/usr/bin/env bash
set -euo pipefail
cd "$PROJECT_DIR"
npx --yes skills add https://github.com/vercel-labs/agent-browser \
  --skill agent-browser --agent universal --agent claude-code --yes
test -f .agents/skills/agent-browser/SKILL.md
test -f .claude/skills/agent-browser/SKILL.md
