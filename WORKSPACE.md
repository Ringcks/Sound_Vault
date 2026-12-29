# Private shared workspace

SoundVault has one invitation-only server library. All existing server clips, including unassigned clips, and all projects become visible to every admitted account. Review them before inviting anyone. For a clean pilot choose a fresh Compose project. Browser storage stays tied to its original site and profile. Signing out leaves local clips in that profile, so use separate device profiles on a shared computer.

## Start locally

Use the [Compose setup](README.md#run-a-demo) with two unique local database passwords. Keep the frontend and API on the same hostname, including when using different ports. Use 127.0.0.1 consistently. The local HTTP exception is only for loopback development.

1. For an existing installation, stop writes and take the [paired backup](OPERATIONS.md#consistent-backup) before upgrading. Review the forward migration. It creates Identity tables without rewriting assets or projects. Do not roll back by dropping those tables.
2. Run `docker compose run --build --rm migrate` and `docker compose up --build -d api web`. Use `docker compose run --rm api --bootstrap-owner` privately once. Protect terminal history and output. A fresh account has username `owner` and no password until activation.
3. Open Server Library, select **Use invitation or recovery code**, enter the username, paste the private code and choose a password. Use 12–256 characters with uppercase, lowercase, digits and a symbol. Sign-in uses a session cookie. No public registration or email service is required.
4. Under **Members**, choose Viewer or Editor, enter a unique username and create an invitation. Send the username and code privately, separately from the site address. The code is single-use and expires after 24 hours. No token goes into URLs or localStorage.
5. **New code** immediately suspends a member's current password and sessions. **Revoke** permanently disables the account without deleting shared content. Re-invite under another username. For owner recovery, a trusted server administrator can run `docker compose run --rm api --recover-owner`. The previous owner credentials stop working upon successful activation. Protect host access as carefully as the workspace.

| Operation | Viewer | Editor | Owner |
| --- | --- | --- | --- |
| Browse, search, preview, download | Yes | Yes | Yes |
| Upload, create projects, edit and bulk update | No | Yes | Yes |
| Delete assets and projects, administer accounts | No | No | Yes |

## API boundaries

ASP.NET Core Identity stores password hashes and account state in PostgreSQL. The API validates the security stamp and access on authenticated requests. Removal prevents future requests. It cannot recall downloads or buffered bytes. The session ticket lifetime is 12 hours with sliding renewal. Five failed password attempts trigger Identity lockout. Login and activation share 30 attempts per minute per API instance. Upload concurrency is two per account per instance.

Use credentialed requests and send `X-SoundVault: 1` on all writes, including multipart uploads. Browser preflight permits only the configured exact frontend origin. Authentication cookies are HTTP-only and SameSite Strict. Never allow arbitrary credentialed CORS. The only unauthenticated operations are liveness, login and code activation.

| Method | Path under /api/account | Input |
| --- | --- | --- |
| POST | /login | name, password |
| POST | /activate | name, password, code |
| POST | /logout | Empty |
| GET | /session | Returns name, role, used and quota in bytes |
| GET | /members | Owner only |
| POST | /invite | Owner supplies name and role |
| POST | /{id}/reset | Owner issues replacement code |
| DELETE | /{id} | Owner revokes member |

`GET /api/assets/{id}/download` returns an attachment. Preview uses the range-enabled audio route. A PostgreSQL transaction advisory lock serializes upload reservations across API processes. Quota counts original audio bytes from committed metadata. Reducing the limit below existing usage blocks uploads and preserves current clips. Monitor filesystem capacity separately for logs, orphan files and temporary uploads. No per-user allocation. Responses include 401 for missing sessions, 403 for denied operations, 409 for quota conflicts and 429 for throttling.

## Phase 9.7 gate

No public service is configured. Before a separately approved launch:

- Verify provider quotas, location, backup destination, architecture support and cost. Build and run on the intended CPU architecture. Rehearse recovery first.
- Configure a host firewall and restrict management access. Publish only HTTPS and ACME/redirect HTTP. Leave Compose bindings on loopback and PostgreSQL internal. Use a maintained host reverse proxy such as [this Caddy template](Caddyfile.example). Set SV_SITE_HOST in the proxy service to the bare hostname.
- Set both SV_FRONTEND_ORIGIN and SV_API_ORIGIN to the exact HTTPS origin without a trailing slash. Set SV_ALLOWED_HOSTS to the bare hostname. Rebuild the frontend when changing the public origin. Keep secrets out of build arguments. Keep ASPNETCORE_ENVIRONMENT in Production.
- Keep the database, audio and private Data Protection key directory persistent. Restrict filesystem access and encrypt host disks. Use distinct deployment credentials and review splitting migration and runtime database roles. The current app role owns its database.
- Check certificate renewal, proxy request limits, streaming ranges, account lockout and anonymous denial from another device. Confirm persistent files and sessions after restart. Test Safari and Android playback before inviting the group.
- Enable off-host backup monitoring, disk and quota alerts, patching, restore rehearsals and service restart supervision. Verify CI on the approved revision. No automatic deployment is configured.
