#!/usr/bin/env bash
# Build one DHIS2 version from source into a runnable artifact.
#
#   ./build.sh 2.41        # first build of a version: worktree + full build
#   ./build.sh 2.41        # again after editing source: incremental, much faster
#   CLEAN=1 ./build.sh 2.41
#   MODULES=dhis-services/dhis-service-tracker ./build.sh 2.41
#
# MODULES limits the reactor to the modules you touched plus everything they
# need, which is the fast path after adding a log statement.

set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REF="${1:?usage: build.sh <git-ref>   (master, 2.43, 2.42, 2.41, a tag or a sha)}"
CORE_DIR="${DHIS2_CORE_DIR:-/opt/dhis2-core}"
SRC_DIR="${DHIS2_SRC_DIR:-/opt/dhis2-src}/${REF}"

if [ ! -d "${SRC_DIR}" ]; then
  echo "creating worktree ${SRC_DIR} for ${REF}"
  git -C "${CORE_DIR}" fetch --quiet origin "${REF}" || true
  git -C "${CORE_DIR}" worktree add -B "triage/${REF}" "${SRC_DIR}" "origin/${REF}"
fi

cd "${SRC_DIR}"

export MAVEN_OPTS="${MAVEN_OPTS:--Dmaven.wagon.http.retryHandler.class=standard -Dmaven.wagon.http.retryHandler.count=3 -Dmaven.wagon.httpconnectionManager.ttlSeconds=25}"

GOALS="package"
[ -n "${CLEAN:-}" ] && GOALS="clean package"

common_args=(
  --threads 1C --batch-mode --no-transfer-progress
  -DskipTests -Dmaven.test.skip=true -Dmaven.site.skip=true -Dmaven.javadoc.skip=true
)

# Dependency downloads through the sandbox proxy fail often enough that a single
# retry is the difference between a green build and a lost half hour. A retry is
# cheap: whatever succeeded is already in the local repository and in target/.
run_mvn() {
  for attempt in 1 2 3; do
    if mvn "$@"; then return 0; fi
    echo "maven attempt ${attempt} failed; retrying" >&2
    sleep 5
  done
  return 1
}

# The executable war carries provided-scope dependencies in WEB-INF/lib-provided,
# which the Spring Boot launcher does put on the classpath. Upstream only ever
# runs this war inside its own image, where the provided log4j-to-slf4j bridge is
# absent; standing it up directly dies at startup with "log4j-slf4j-impl cannot
# be present with log4j-to-slf4j". Dropping the bridge is what the image does.
drop_log4j_bridge() {
  python3 - "$1" <<'PY'
import shutil, sys, zipfile

war = sys.argv[1]
with zipfile.ZipFile(war) as archive:
    bridges = [
        item
        for item in archive.infolist()
        if item.filename.startswith("WEB-INF/lib-provided/log4j-to-slf4j")
    ]
    if not bridges:
        sys.exit(0)
    with zipfile.ZipFile(f"{war}.stripped", "w", zipfile.ZIP_STORED) as stripped:
        for item in archive.infolist():
            if item in bridges:
                continue
            stripped.writestr(item, archive.read(item))
shutil.move(f"{war}.stripped", war)
print(f"removed {', '.join(item.filename for item in bridges)} from the war")
PY
}

if [ -d "${SRC_DIR}/dhis-2/dhis-web-server" ]; then
  # 2.42+: one reactor, and the embedded profile repackages dhis-web-server as
  # an executable Spring Boot war. Only that profile — jibDockerBuild changes the
  # packaging to a jar that is not runnable on its own.
  PROJECTS="dhis-web-server"
  [ -n "${MODULES:-}" ] && PROJECTS="${MODULES},dhis-web-server"
  run_mvn ${GOALS} \
    --file dhis-2/pom.xml \
    --projects "${PROJECTS}" --also-make \
    --activate-profiles embedded \
    "${common_args[@]}"
else
  # 2.41: the core reactor installs into the local repository, then the separate
  # dhis-web reactor assembles the portal war that Tomcat serves. This mirrors
  # the branch's own dhis-2/build-dev.sh.
  CORE_GOALS="${GOALS/package/install}"
  if [ -n "${MODULES:-}" ]; then
    run_mvn ${CORE_GOALS} \
      --file dhis-2/pom.xml \
      --projects "${MODULES}" --also-make \
      "${common_args[@]}"
  else
    run_mvn ${CORE_GOALS} \
      --file dhis-2/pom.xml \
      --projects '-dhis-web-embedded-jetty,-dhis-test-integration,-dhis-test-coverage' \
      "${common_args[@]}"
  fi
  run_mvn ${CORE_GOALS} --file dhis-2/dhis-web/pom.xml "${common_args[@]}"
fi

ARTIFACT="$("${HERE}/artifact.sh" "${REF}")"
case "${ARTIFACT}" in
  */dhis-web-server/target/dhis.war) drop_log4j_bridge "${ARTIFACT}" ;;
esac
echo "built ${REF} at $(git -C "${SRC_DIR}" rev-parse --short HEAD) -> ${ARTIFACT}"
