#!/usr/bin/env bash
# Runs once, inside the db container, on an empty data directory.
set -uo pipefail

DUMP=/dump/dump.sql.gz

if [ ! -s "${DUMP}" ]; then
    echo "no dump at ${DUMP} — starting with an empty dhis2 database"
    exit 0
fi

echo "restoring ${DUMP} into ${POSTGRES_DB}"
# ON_ERROR_STOP=0: published DHIS2 dumps re-create objects the postgis image
# already provisioned (extensions, roles). Those errors are expected.
gunzip -c "${DUMP}" |
    psql --username "${POSTGRES_USER}" --dbname "${POSTGRES_DB}" --set ON_ERROR_STOP=0 --quiet
status=("${PIPESTATUS[@]}")

# gunzip's status is checked even though psql's is deliberately ignored: the
# ON_ERROR_STOP=0 above makes psql tolerate the expected errors, which would
# otherwise mask a truncated archive and leave a half-restored database that
# still reports healthy. Failing here aborts initdb, so `db` never goes healthy.
if [ "${status[0]}" -ne 0 ]; then
    echo "dump ${DUMP} is not a complete gzip archive (gunzip exit ${status[0]})" >&2
    echo "discard it and re-download: docker compose down --volumes" >&2
    exit 1
fi
echo "restore complete"
