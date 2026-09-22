# DHIS2 in the sandbox

A Docker Compose template for a throwaway DHIS2 instance. Nothing is running
when your session starts — bring it up only if you need it.

Docker and the Compose plugin are already installed and the daemon is already
running. Every `docker` command needs `sudo`.

```
compose.yml                  db-dump → db → web
dhis.conf                    DHIS2 config mounted into the web container
initdb/10-restore-dump.sh     restores the dump on first db start
```

## Start

```bash
cd dhis2
sudo docker compose up -d
until curl -fsS -u admin:district http://localhost:8080/api/system/info > /dev/null 2>&1; do sleep 5; done
```

**Start is about 3–5 minutes.** No images are cached, so the time goes on
pulling them, downloading the dump, restoring it, then Flyway migrations and
startup. Give the command a generous Bash timeout (up to 1800000 ms is allowed)
so it finishes in one call.

Poll from the sandbox rather than with `docker compose up --wait`. `--wait` only
covers `db`, because `dhis2/core-dev` images are distroless — no shell, no curl —
so `web` deliberately has no healthcheck. A `web` container reported as
`running` has not necessarily finished starting.

If it takes longer than expected, look rather than wait:

```bash
sudo docker compose ps
sudo docker compose logs --tail 50 web    # "All startup routines done" = up
```

Once it answers:

```bash
curl -fsS -u admin:district http://localhost:8080/api/system/info | head -40
```

Default credentials are whatever the dump ships with — `admin` / `district` for
the Sierra Leone database.

The browser reaches the same `http://localhost:8080` from inside the sandbox, so
`agent-browser open http://localhost:8080` works as soon as the poll above
returns. Log in through the UI with those credentials.

## Swapping versions, images and dumps

All three are environment overrides; nothing else needs editing. Put them in a
`.env` file next to `compose.yml` (Compose reads it automatically) or prefix the
command.

| Variable            | Default                                           | What it does             |
| ------------------- | ------------------------------------------------- | ------------------------ |
| `DHIS2_IMAGE`       | `dhis2/core-dev:master`                           | DHIS2 version            |
| `DHIS2_DB_DUMP_URL` | `…/sierra-leone/dev/dhis2-db-sierra-leone.sql.gz` | Database dump            |
| `DHIS2_DB_IMAGE`    | `ghcr.io/baosystems/postgis:18-3.6`               | Postgres/PostGIS version |
| `DHIS2_PORT`        | `8080`                                            | Host port                |
| `DHIS2_JAVA_OPTS`   | `-Xms1g -Xmx4g`                                   | JVM heap                 |

Nothing here is pinned; override freely.

Released versions live in `dhis2/core` and development builds in
`dhis2/core-dev` on Docker Hub — tags include `master`, `2.43`, `2.42`,
`2.41`, and exact patch versions. Dumps are at
`https://databases.dhis2.org/sierra-leone/<version>/dhis2-db-sierra-leone.sql.gz`
where `<version>` is `dev` or a release like `2.42.1`. The bucket has no
directory listing, so to find the newest dump on a line keep probing patch
versions upward with HEAD requests until one is missing — never stop at the
first hit — and use the newest that exists.

Pair the image and the dump sensibly: DHIS2 migrates a dump forward but never
backward, so the dump must not be newer than the image.

```bash
# a released 2.42 against its matching dump
DHIS2_IMAGE=dhis2/core:2.42 \
DHIS2_DB_DUMP_URL=https://databases.dhis2.org/sierra-leone/2.42.1/dhis2-db-sierra-leone.sql.gz \
  sudo docker compose up -d
```

## Switching to a different dump

The dump is cached in a volume and the database is only restored on a _fresh_
data directory, so changing `DHIS2_DB_DUMP_URL` alone has no effect on an
existing stack. Discard both volumes first:

```bash
sudo docker compose down --volumes
DHIS2_DB_DUMP_URL=… sudo docker compose up -d
```

Changing only `DHIS2_IMAGE` does _not_ need a reset — recreate `web` and let it
migrate the existing database:

```bash
DHIS2_IMAGE=dhis2/core-dev:2.43 sudo docker compose up -d web
```

## Web app versions: install the latest compatible release

Follow the web-app version procedure in your task instructions. In particular,
install the newest compatible stable App Hub release after every `web` start
or image swap, even when the app is bundled.

This repetition is required because the Compose template does not persist
`/opt/dhis2/files`; replacing the web container removes App Hub overrides from
the previous core version. The task instructions also cover 2.41's legacy app
registry behavior and the bundled-app fallback.

After every install or core swap, also reset the browser before testing: DHIS2
web apps register a service worker, and a browser that already loaded the old
build keeps serving it from cache even though `/api/apps` reports the new
version. Clearing CacheStorage alone can leave the old worker controlling the
page, and unregistering alone can leave cached responses, so the task
instructions require both operations followed by a reload.

## Stop

```bash
sudo docker compose down             # keep the restored database
sudo docker compose down --volumes   # discard everything
```

## Notes

- The sandbox has 32 GB of disk. A restored Sierra Leone database plus images is
  comfortable; several dumps side by side is not. `sudo docker system df` shows
  where it went.
- Analytics tables are **not** generated. If a query needs them, run
  `POST /api/resourceTables/analytics` and expect it to take a while.
- Containers do not inherit the sandbox proxy CA certificate. If HTTPS from
  inside a container fails TLS verification, mount
  `/etc/pki/ca-trust/source/anchors/vercel-proxy-ca.pem` into it.
