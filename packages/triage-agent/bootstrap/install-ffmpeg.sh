#!/usr/bin/env bash
set -euo pipefail
FFMPEG_TAG="autobuild-2026-07-26-13-28"
FFMPEG_ARCHIVE="ffmpeg-n8.1.2-31-g8c9502e9b0-linux64-gpl-8.1.tar.xz"
FFMPEG_SHA256="00a4cce5118f477da5d6758630ecd70f71ac7601dca377d819b619613cb577a0"
if command -v ffmpeg > /dev/null 2>&1; then
  echo "ffmpeg already installed"
  exit 0
fi
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT
curl -fsSL \
  "https://github.com/BtbN/FFmpeg-Builds/releases/download/$FFMPEG_TAG/$FFMPEG_ARCHIVE" \
  -o "$TMP_DIR/ffmpeg.tar.xz"
echo "$FFMPEG_SHA256  $TMP_DIR/ffmpeg.tar.xz" | sha256sum -c -
tar -xf "$TMP_DIR/ffmpeg.tar.xz" -C "$TMP_DIR" \
  --strip-components=2 --wildcards '*/bin/ffmpeg'
sudo install -m 755 "$TMP_DIR/ffmpeg" /usr/local/bin/ffmpeg
command -v ffmpeg > /dev/null
ENCODERS="$(ffmpeg -hide_banner -encoders)"
grep -qw libvpx <<< "$ENCODERS"
grep -qw libx264 <<< "$ENCODERS"
ffmpeg -hide_banner -version | head -1
