#!/usr/bin/env bash
# Stop the running DHIS2 process. The database keeps running unless you ask for
# more:
#
#   ./stop.sh              stop DHIS2 only
#   ./stop.sh --db         also stop Postgres
#   ./stop.sh --reset-db   also throw the database away, keeping the downloaded
#                          dump, so the next start restores it from scratch
#   ./stop.sh --volumes    also discard the database and the downloaded dump

set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PID_FILE="${HERE}/dhis2.pid"
compose=(sudo docker compose --file "${HERE}/compose.yml")

if [ -s "${PID_FILE}" ]; then
  PID="$(cat "${PID_FILE}")"
  if kill -0 "${PID}" 2> /dev/null; then
    kill "${PID}"
    for _ in $(seq 1 60); do
      kill -0 "${PID}" 2> /dev/null || break
      sleep 1
    done
    kill -9 "${PID}" 2> /dev/null || true
    echo "stopped DHIS2 (pid ${PID})"
  fi
  rm -f "${PID_FILE}"
fi

case "${1:-}" in
  --db)
    "${compose[@]}" down
    ;;
  --reset-db)
    # DHIS2 only migrates a database forward, so going back to an older version
    # needs an empty database. Dropping the db volume alone keeps the dump
    # download, which is the slow part.
    "${compose[@]}" down
    # compose.yml fixes the project name, which prefixes the volume names.
    project="$(sed -n 's/^name: *//p' "${HERE}/compose.yml" | head -1)"
    sudo docker volume rm "${project}_db" > /dev/null && echo "database reset; the dump will be restored on next start"
    ;;
  --volumes)
    "${compose[@]}" down --volumes
    ;;
esac
