# DHIS2 from source in the sandbox

DHIS2 runs here as a JVM process you build yourself from the `dhis2/dhis2-core`
source, with Postgres in Docker. Nothing is running when your session starts.

```
build.sh      build one version from source into a runnable boot war
start.sh      start Postgres and one built version, wait until the API answers
stop.sh       stop the JVM (and optionally Postgres)
compose.yml   Postgres/PostGIS plus the dump download; no DHIS2 container
dhis.conf     DHIS2 config, copied into ./home on first start
log4j2.xml    log configuration, reloaded every 10s while DHIS2 runs
logs/<ref>.log  everything DHIS2 wrote to stdout/stderr
```

The source lives in `/opt/dhis2-core` (a clone of `dhis2/dhis2-core`, every
supported branch fetched). `build.sh` gives each version its own worktree under
`/opt/dhis2-src/<ref>` on a local branch `triage/<ref>`, so versions do not
fight over one checkout and each keeps its own compiled `target/` directories.
Edit the source in that worktree; it is yours for the session.

Docker is installed and the daemon is running. Every `docker` command needs
`sudo`.

## Build and start a version

```bash
cd dhis2-source
./build.sh 2.41
./start.sh 2.41
```

`master` is usually already built in the snapshot, so it starts immediately.
Another version's first build compiles that line from a warm dependency cache;
budget roughly 10–20 minutes and give the command a generous Bash timeout (up to
1800000 ms is allowed) so it finishes in one call. Rebuilds after your own edits
are far cheaper — Maven only recompiles what changed.

`start.sh` prints the version and revision it started and returns once
`/api/system/info` answers on `http://localhost:8080`. The Sierra Leone dump logs
in as `admin`/`district`. The browser reaches the same URL from inside the
sandbox.

If startup is slower than expected, look rather than wait:

```bash
tail -50 logs/2.41.log        # "All startup routines done" = up
```

## Swap versions

DHIS2 migrates a database forward but never backward, so go oldest to newest.
One database serves the whole matrix:

```bash
./build.sh 2.42 && ./start.sh 2.42     # stops 2.41, migrates the same database
```

`start.sh` stops whatever is running before it starts the next version. Postgres
keeps running between swaps, and each version keeps its own `dhis2.home`
subdirectory, so App Hub installs from a previous version do not leak into the
next one.

Overrides, as environment variables (no file editing needed):

| Variable                    | Default                                            | What it does                    |
| --------------------------- | -------------------------------------------------- | ------------------------------- |
| `DHIS2_PORT`                | `8080`                                             | DHIS2 HTTP port                 |
| `DHIS2_DEBUG_PORT`          | `8081`                                             | JDWP port                       |
| `DHIS2_JMX_PORT`            | `9011`                                             | JMX port                        |
| `DHIS2_EXTRA_JAVA_OPTS`     | –                                                  | extra JVM flags                 |
| `DHIS2_DB_DUMP_URL`         | `…/sierra-leone/2.41/dhis2-db-sierra-leone.sql.gz` | database dump                   |
| `DHIS2_DB_IMAGE`            | `ghcr.io/baosystems/postgis:18-3.6`                | Postgres/PostGIS version        |
| `DHIS2_DB_LOG_STATEMENT`    | `none`                                             | Postgres statement logging      |
| `DHIS2_DB_LOG_MIN_DURATION` | `-1`                                               | log statements slower than N ms |

The dump is restored only into a fresh data directory, so switching dumps means
discarding the volumes first:

```bash
./stop.sh --volumes
DHIS2_DB_DUMP_URL=… ./start.sh 2.41
```

Pair the dump and the version sensibly: DHIS2 migrates a database forward but
never backward, so a dump newer than the version you start fails during Flyway
migration. The default is the 2.41 dump, which every version in the matrix can
migrate. Other dumps are at
`https://databases.dhis2.org/sierra-leone/<version>/dhis2-db-sierra-leone.sql.gz`,
where `<version>` is `dev` or a release like `2.42.1`.

## Understanding what the server is doing

Running from source is the point of this environment: when a UI or API
observation is ambiguous, you can look inside the running server instead of
guessing.

**Turn up logging without a restart.** `log4j2.xml` is watched, so adding a
logger takes effect within ten seconds:

```xml
<Logger name="org.hisp.dhis.tracker" level="DEBUG"/>
<Logger name="org.hibernate.SQL" level="DEBUG"/>
<Logger name="org.hibernate.orm.jdbc.bind" level="TRACE"/>
```

Then watch the request you care about: `tail -f logs/<ref>.log`.

**Read the code that produced the message you saw.** Error codes are constants
in the source, so grep for them and read the branch that emits them:

```bash
grep -rn "E1007" /opt/dhis2-src/2.41/dhis-2 --include=*.java | head
```

**Add temporary instrumentation.** Add a log statement, a counter, or a
`Thread.dumpStack()` where the code decides something, then rebuild only what
you touched and restart:

```bash
MODULES=dhis-services/dhis-service-tracker ./build.sh 2.41 && ./start.sh 2.41
```

**Attach a debugger.** JDWP is always listening on `127.0.0.1:8081`. `jdb` is
installed:

```bash
jdb -attach 127.0.0.1:8081
> stop in org.hisp.dhis.tracker.imports.validation.validator.FileResourceValidator.validate
> cont
```

Breakpoints suspend a request thread, so set them for a request you are about to
send and `cont` when you are done — a suspended thread also stalls the browser.

**Inspect the live JVM.** `jcmd`, `jstack`, `jmap` and `jfr` are on the path:

```bash
jcmd $(cat dhis2.pid) Thread.print                       # what is running now
jcmd $(cat dhis2.pid) JFR.start name=t settings=profile  # record, then JFR.dump
```

**Watch the SQL DHIS2 sends.** Either through Hibernate (loggers above) or from
Postgres itself:

```bash
./stop.sh --db
DHIS2_DB_LOG_STATEMENT=all ./start.sh 2.41
sudo docker compose logs -f db
```

**Query the database directly.**

```bash
sudo docker compose exec db psql -U dhis dhis2 -c "select count(*) from trackedentity"
```

Instrumentation is for understanding, not for producing verdicts: your task
instructions say which observations a verdict may rest on.

## Web app versions

Follow the web-app version procedure in your task instructions: install the
newest compatible stable App Hub release after every start or version swap, even
when the app is bundled, and reset the browser's service worker and caches
before drawing conclusions from the UI.

Each version has its own `dhis2.home`, so an install done on one version is not
present on the next one.

## Notes

- The sandbox has 32 GB of disk. Worktrees plus their `target/` directories and
  the Maven cache add up; `du -sh /opt/dhis2-src/*` and `sudo docker system df`
  show where it went. `mvn clean` in a version you are done with frees a few GB.
- Analytics tables are **not** generated. If a query needs them, run
  `POST /api/resourceTables/analytics` and expect it to take a while.
- Maven downloads through the sandbox proxy. `MAVEN_OPTS` in `build.sh` already
  disables connection reuse, which is what makes large downloads reliable here.
