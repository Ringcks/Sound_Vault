# Operating SoundVault locally

## Trust boundary

The [shared workspace](WORKSPACE.md) uses invitation-only accounts. Treat Docker administrators as fully trusted. Keep the local stack on loopback until a separate deployment review.

Compose publishes only 127.0.0.1 ports 3000 and 5217. PostgreSQL stays on the Compose network. The API checks allowed hosts and browser origins. CORS does not authenticate local clients. Use one exact frontend origin, including scheme and port. Avoid browser extensions or local processes you do not trust.

The API validates names, sizes and WAV/MP3 headers, stores files under generated IDs outside the web root and serves bytes with a fixed media type. Header checks cannot guarantee decodability or detect malicious content. Use trusted clips. Monitor free space. The shared quota defaults to 3 GiB. Account requests and concurrent uploads have separate limits.

## Configuration and changes

- Follow the [first start guide](README.md#run-a-demo). Compose uses the PostgreSQL admin password only in the database service. [Initial SQL](backend/init.sql) creates a separate database owner with no superuser or role creation rights. The API and migration service receive only the app password through PGPASSWORD. These values are visible to local Docker administrators. Never publish expanded Compose configuration.
- Initialization runs only on an empty PostgreSQL volume. Editing the environment file will not rotate a stored password. Use a dedicated Compose project and avoid reusing an existing database or audio volume.
- [Native configuration](backend/README.md#postgresql-and-audio-storage) uses ConnectionStrings__SoundVault, AudioRoot and FrontendOrigin. Keep Next.js public variables free of secrets. Rebuild the web image after changing the API origin in .env.
- Before upgrades, stop writes and back up both volumes. Inspect migration SQL using the pinned EF tool in backend. Apply reviewed migrations explicitly with `docker compose run --build --rm migrate`, then `docker compose up --build -d api web`. Check `docker compose ps` and `docker compose logs api` if startup fails. Do not remove volumes to troubleshoot a failed startup.

## Consistent backup

Use a private, new directory outside the checkout. The examples use a POSIX shell with Docker Compose v2. Keep the same project name and working directory throughout backup. Stop on any error and retain the original volumes.

```sh
set -eu
umask 077
backup="$HOME/soundvault-$(date +%Y%m%d-%H%M%S)"
mkdir "$backup"
docker compose stop web api
docker compose exec -T db pg_dump -U postgres -d soundvault -Fc -f /tmp/library.dump
docker compose cp db:/tmp/library.dump "$backup/library.dump"
docker compose run --rm -T --no-deps --entrypoint tar api -C /library -cf - audio > "$backup/audio.tar"
docker compose exec -T db pg_restore --list /tmp/library.dump
tar -tf "$backup/audio.tar"
docker compose start api web
```

Keep both files together with the Git revision and separate secure access to configuration. Encrypt backups and test restore regularly. Archive listing alone cannot prove recoverability. This backup excludes browser data. Browser metadata export does not include audio.

## Recovery rehearsal

Use a **new, unused Compose project** with the same revision, fresh volumes and private configuration. Keep the original project stopped while the recovery stack uses its ports. Never restore over a working library. Set `backup` to the directory above. Only restore trusted archives.

```sh
set -eu
export COMPOSE_PROJECT_NAME="sv-recovery-$(date +%Y%m%d%H%M%S)"
docker compose up -d --wait db
docker compose build api web
docker compose cp "$backup/library.dump" db:/tmp/restore.dump
docker compose exec -T db pg_restore -U postgres -d soundvault --exit-on-error --single-transaction /tmp/restore.dump
docker compose run --rm -T --no-deps --entrypoint tar api -C /library -xf - < "$backup/audio.tar"
docker compose up -d api web
```

Verify the project list, asset counts and several streams including range seeking. If a file is missing, keep the metadata and inspect the matching archive. Stop the recovery project before returning to the original. Use a fresh terminal for the original project. PostgreSQL and file changes cannot commit atomically. See [failure behavior](backend/README.md#postgresql-and-audio-storage).

## Independent backup and restore

The dump contains Identity password hashes and the audio archive contains private media. Protect both. The audio archive deliberately excludes the separate key directory. Restoring with fresh keys invalidates sessions and pending codes. Issue replacement codes as needed. Do not share the running instance key directory with a recovery instance.

For each new pair, record the Git revision and hashes in the private backup directory. Use an independently administered encrypted repository, for example restic with a separate host or private object bucket. Provision it only after approval. Configure RESTIC_REPOSITORY and RESTIC_PASSWORD_FILE outside the checkout and keep an offline copy of the decryption secret. The following commands assume an initialized repository, a POSIX host with sha256sum and a new unused restore directory.

```sh
git rev-parse HEAD > "$backup/revision"
(cd "$backup" && sha256sum library.dump audio.tar revision > SHA256SUMS)
restic backup --tag soundvault "$backup"
restic snapshots --tag soundvault
restic check
restic restore "$snapshot_id" --target "$new_restore_directory"
```

Select an explicit snapshot ID. Locate its restored directory containing SHA256SUMS, set backup to that directory and run `(cd "$backup" && sha256sum -c SHA256SUMS)` before the recovery rehearsal above. Match the recorded revision. Compare original and restored counts, sign in, check member access, compare downloaded bytes and seek in a clip. Keep the original untouched. Resume service after any failed backup only after investigating the failure.

Plan daily snapshots during a write pause, failed-job alerts and monthly restore drills. Monitor repository size, free disk and egress. Retain the last verified copy and offline originals. No remote job or retention deletion is enabled. For proxy and launch checks see the [deployment gate](WORKSPACE.md#phase-97-gate).
