#!/usr/bin/env bash
set -uo pipefail
agent-browser upgrade ||
  echo "agent-browser upgrade skipped; keeping the snapshot version" >&2
