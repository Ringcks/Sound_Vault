# Operating SoundVault locally

## Trust boundary

This is a single-user tool for a trusted workstation. Anyone able to connect to the API can read, write and delete the server library. There are no accounts or per-user permissions. The host OS account and a private machine are the access boundary. Do not forward the ports, enable a public tunnel or run this on a shared host.

Compose publishes only 127.0.0.1 ports 3000 and 5217. PostgreSQL stays on the Compose network. The API checks allowed hosts and browser origins. CORS does not authenticate local clients. Use one exact frontend origin, including scheme and port. Avoid browser extensions or local processes you do not trust.

The API validates names, sizes and WAV/MP3 headers, stores files under generated IDs outside the web root and serves bytes with a fixed media type. Header checks cannot guarantee decodability or detect malicious content. Use trusted clips. Monitor free space. There is no total quota or rate limit.

## Configuration and changes

- Follow the [first start guide](README.md#run-a-demo). Compose uses the PostgreSQL admin password only in the database service. [Initial SQL](backend/init.sql) creates a separate database owner with no superuser or role creation rights. The API and migration service receive only the app password through PGPASSWORD. These values are visible to local Docker administrators. Never publish expanded Compose configuration.
- Initialization runs only on an empty PostgreSQL volume. Editing the environment file will not rotate a stored password. Use a dedicated Compose project and avoid reusing an existing database or audio volume.
- [Native configuration](backend/README.md#postgresql-and-audio-storage) uses ConnectionStrings__SoundVault, AudioRoot and FrontendOrigin. Keep Next.js public variables free of secrets. Rebuild the web image after changing the API URL in the Dockerfile.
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

## Hosting options

The lowest-cost demo runs locally with synthetic clips. [Render Free](https://render.com/docs/free) has an ephemeral web filesystem and its free PostgreSQL database expires after 30 days. That would put uploaded clips and metadata at risk. A small [DigitalOcean VM](https://www.digitalocean.com/pricing/droplets) offers a persistent disk for a monthly fee, with operating system maintenance and backups left to the operator. No hosting has been provisioned.

Before external access, require HTTPS and an established identity provider such as OpenID Connect with ASP.NET Core authentication. For multiple users, add owner IDs, scope every query and mutation including stream and bulk routes, test cross-account denial and apply request quotas. Plan a reviewed migration for existing records. Keep the database private and test encrypted off-host backups before relying on hosted storage.
