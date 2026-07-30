#!/usr/bin/env bash
# Start the database and one source-built DHIS2 version as a JVM process on this
# host.
#
#   ./start.sh 2.41
#   ./start.sh master
#
# Starting a different version against the same database is a version swap: the
# database migrates forward, so go oldest to newest. The script stops whichever
# version is running first.

set -euo pipefail

REF="${1:?usage: start.sh <git-ref>   (master, 2.43, 2.42, 2.41, a tag or a sha)}"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SRC_DIR="${DHIS2_SRC_DIR:-/opt/dhis2-src}/${REF}"
ARTIFACT="$("${HERE}/artifact.sh" "${REF}")"
PORT="${DHIS2_PORT:-8080}"
DEBUG_PORT="${DHIS2_DEBUG_PORT:-8081}"
JMX_PORT="${DHIS2_JMX_PORT:-9011}"
DHIS2_HOME_DIR="${HERE}/home/${REF}"
LOG="${HERE}/logs/${REF}.log"
PID_FILE="${HERE}/dhis2.pid"
TOMCAT_HOME="${TOMCAT_HOME:-/opt/tomcat}"

"${HERE}/stop.sh" > /dev/null 2>&1 || true

mkdir -p "${DHIS2_HOME_DIR}" "${HERE}/logs"
cp -n "${HERE}/dhis.conf" "${DHIS2_HOME_DIR}/dhis.conf"

sudo docker compose --file "${HERE}/compose.yml" up --detach --wait db

# JDWP and JMX are always on: attaching a debugger or a JMX client later must not
# need a restart, and neither agent changes behaviour until something connects.
JVM_OPTS="-Xms1g -Xmx6g"
JVM_OPTS="${JVM_OPTS} -agentlib:jdwp=transport=dt_socket,server=y,suspend=n,address=127.0.0.1:${DEBUG_PORT}"
JVM_OPTS="${JVM_OPTS} -Dcom.sun.management.jmxremote"
JVM_OPTS="${JVM_OPTS} -Dcom.sun.management.jmxremote.port=${JMX_PORT}"
JVM_OPTS="${JVM_OPTS} -Dcom.sun.management.jmxremote.rmi.port=${JMX_PORT}"
JVM_OPTS="${JVM_OPTS} -Dcom.sun.management.jmxremote.local.only=false"
JVM_OPTS="${JVM_OPTS} -Dcom.sun.management.jmxremote.authenticate=false"
JVM_OPTS="${JVM_OPTS} -Dcom.sun.management.jmxremote.ssl=false"
JVM_OPTS="${JVM_OPTS} -Dlog4j2.configurationFile=${HERE}/log4j2.xml"
JVM_OPTS="${JVM_OPTS} -Ddhis2.home=${DHIS2_HOME_DIR}"
JVM_OPTS="${JVM_OPTS} ${DHIS2_EXTRA_JAVA_OPTS:-}"

echo "starting ${REF} ($(git -C "${SRC_DIR}" rev-parse --short HEAD)) on port ${PORT}"

case "${ARTIFACT}" in
  */dhis-web-server/target/dhis.war)
    # 2.42+: an executable Spring Boot war with Tomcat embedded.
    # shellcheck disable=SC2086
    DHIS2_HOME="${DHIS2_HOME_DIR}" DHIS2_HTTP_PORT="${PORT}" \
      nohup java ${JVM_OPTS} "-Dserver.port=${PORT}" -jar "${ARTIFACT}" > "${LOG}" 2>&1 &
    echo $! > "${PID_FILE}"
    ;;
  *)
    # 2.41: a plain war, deployed as ROOT into a per-version Tomcat base.
    BASE="${HERE}/tomcat/${REF}"
    if [ ! -d "${BASE}/conf" ]; then
      mkdir -p "${BASE}/webapps" "${BASE}/logs" "${BASE}/temp" "${BASE}/work"
      cp -r "${TOMCAT_HOME}/conf" "${BASE}/conf"
      sed -i "s/port=\"8080\"/port=\"${PORT}\"/" "${BASE}/conf/server.xml"
    fi
    rm -rf "${BASE}/webapps/ROOT" "${BASE}/webapps/ROOT.war"
    cp "${ARTIFACT}" "${BASE}/webapps/ROOT.war"
    # catalina.sh run execs the JVM, so the pid it leaves behind is the JVM's.
    CATALINA_BASE="${BASE}" CATALINA_OPTS="${JVM_OPTS}" DHIS2_HOME="${DHIS2_HOME_DIR}" \
      nohup "${TOMCAT_HOME}/bin/catalina.sh" run > "${LOG}" 2>&1 &
    echo $! > "${PID_FILE}"
    ;;
esac

for _ in $(seq 1 240); do
  if ! kill -0 "$(cat "${PID_FILE}")" 2> /dev/null; then
    echo "DHIS2 exited during startup; last lines of ${LOG}:" >&2
    tail -40 "${LOG}" >&2
    exit 1
  fi
  if curl -fsS -u admin:district "http://localhost:${PORT}/api/system/info" > /dev/null 2>&1; then
    echo "DHIS2 ${REF} is up: http://localhost:${PORT} (log: ${LOG})"
    curl -fsS -u admin:district "http://localhost:${PORT}/api/system/info" |
      grep -oE '"(version|revision|buildTime)":"[^"]*"'
    exit 0
  fi
  sleep 5
done

echo "DHIS2 did not answer within 20 minutes; last lines of ${LOG}:" >&2
tail -40 "${LOG}" >&2
exit 1
