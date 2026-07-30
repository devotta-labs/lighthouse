#!/usr/bin/env bash
# Build master in the snapshot. This downloads the ~1 GB of dependencies every
# supported line shares, so the agent's first build of any version compiles
# instead of downloading, and master itself is already runnable.
#
# Best effort: a failure here only makes the first in-session build slower.
set -uo pipefail

CORE_DIR="${DHIS2_CORE_DIR:-/opt/dhis2-core}"
SRC_DIR="${DHIS2_SRC_DIR:-/opt/dhis2-src}/master"

export JAVA_HOME="${JAVA_HOME:-/opt/java}"
export MAVEN_OPTS="-Dhttp.keepAlive=false -Dmaven.wagon.http.pool=false -Dmaven.wagon.http.retryHandler.class=standard -Dmaven.wagon.http.retryHandler.count=3"

if [ ! -d "$SRC_DIR" ]; then
  git -C "$CORE_DIR" worktree add -B triage/master "$SRC_DIR" origin/master || exit 0
fi

timeout 25m mvn package \
  --file "$SRC_DIR/dhis-2/pom.xml" \
  --projects dhis-web-server --also-make \
  --activate-profiles embedded \
  --threads 1C --batch-mode --no-transfer-progress \
  -DskipTests -Dmaven.test.skip=true -Dmaven.site.skip=true -Dmaven.javadoc.skip=true ||
  echo "warm-up build did not finish; the first in-session build will pay for it" >&2

test -s "$SRC_DIR/dhis-2/dhis-web-server/target/dhis.war" &&
  echo "master war prebuilt in the snapshot"
exit 0
