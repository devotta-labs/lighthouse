#!/usr/bin/env bash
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
