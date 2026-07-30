#!/usr/bin/env bash
# Print the runnable artifact a version's build produced.
#
# 2.42 and newer package dhis-web-server as an executable Spring Boot war.
# 2.41 packages dhis-web/dhis-web-portal as a plain war for Tomcat, which is
# what start.sh deploys for that line.
set -euo pipefail

REF="${1:?usage: artifact.sh <git-ref>}"
SRC_DIR="${DHIS2_SRC_DIR:-/opt/dhis2-src}/${REF}"

for candidate in \
  "${SRC_DIR}/dhis-2/dhis-web-server/target/dhis.war" \
  "${SRC_DIR}/dhis-2/dhis-web/dhis-web-portal/target/dhis.war"; do
  if [ -s "${candidate}" ]; then
    echo "${candidate}"
    exit 0
  fi
done

echo "no runnable artifact under ${SRC_DIR}; run ./build.sh ${REF} first" >&2
exit 1
