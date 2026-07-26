#!/usr/bin/env bash
set -euo pipefail
npm install --global agent-browser@latest
agent-browser install
agent-browser doctor
npx --yes skills --version
