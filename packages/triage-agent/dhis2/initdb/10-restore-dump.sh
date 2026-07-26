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
echo "restore complete"
