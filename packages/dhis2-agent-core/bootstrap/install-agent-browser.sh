#!/usr/bin/env bash
set -euo pipefail
npm install --global agent-browser@latest ffmpeg-static@5.3.0
FFMPEG_STATIC_BINARY="$(npm root --global)/ffmpeg-static/ffmpeg"
test -x "$FFMPEG_STATIC_BINARY"
sudo ln -sfn "$FFMPEG_STATIC_BINARY" /usr/local/bin/ffmpeg
command -v ffmpeg > /dev/null
ffmpeg -version
agent-browser install
agent-browser doctor
npx --yes skills --version
