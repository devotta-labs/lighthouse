#!/usr/bin/env bash
set -uo pipefail

DUMP=/dump/dump.sql.gz

if [ ! -s "${DUMP}" ]; then
    echo "no dump at ${DUMP} — starting with an empty dhis2 database"
    exit 0
fi

echo "restoring ${DUMP} into ${POSTGRES_DB}"
gunzip -c "${DUMP}" |
    psql --username "${POSTGRES_USER}" --dbname "${POSTGRES_DB}" --set ON_ERROR_STOP=0 --quiet
echo "restore complete"
