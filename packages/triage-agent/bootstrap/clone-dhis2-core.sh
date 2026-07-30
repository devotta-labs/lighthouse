#!/usr/bin/env bash
# Clone dhis2-core once into the snapshot. A blobless clone carries every branch
# ref but only the blobs a checkout needs, so the per-version worktrees the
# agent creates later cost a fetch of that version's blobs and nothing more.
set -euo pipefail

CORE_DIR="${DHIS2_CORE_DIR:-/opt/dhis2-core}"
SRC_DIR="${DHIS2_SRC_DIR:-/opt/dhis2-src}"

sudo mkdir -p "$CORE_DIR" "$SRC_DIR"
sudo chown -R "$(id -u):$(id -g)" "$CORE_DIR" "$SRC_DIR"

if [ ! -d "$CORE_DIR/.git" ]; then
  git clone --filter=blob:none https://github.com/dhis2/dhis2-core.git "$CORE_DIR"
fi

git -C "$CORE_DIR" fetch --quiet origin master 2.43 2.42 2.41
git -C "$CORE_DIR" log --oneline -1 origin/master
