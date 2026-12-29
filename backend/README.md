# SoundVault project and audio API

This local, single-user ASP.NET Core service has two modes. Without a connection string it preserves the temporary project catalog and returns 503 for audio endpoints. With PostgreSQL it persists projects and asset metadata, and streams audio from disk. It has no authentication or synchronization with IndexedDB. Keep the API on loopback and use sample data.

## Run

Use the .NET 10 SDK. Run commands from the repository root.

Check `dotnet --version` first. If you use the optional per-user Windows SDK under `%LOCALAPPDATA%\SoundVault\dotnet`, select it in each PowerShell terminal that runs .NET or the integrated tests. Skip this step for a system installation of .NET 10.

```powershell
$env:DOTNET_ROOT = "$env:LOCALAPPDATA\SoundVault\dotnet"
$env:Path = "$env:DOTNET_ROOT;$env:Path"
```

Start the service with the following command.

```sh
dotnet run --project backend/SoundVault.Api --no-launch-profile -- --urls http://127.0.0.1:5217
```

The generated [OpenAPI document](http://127.0.0.1:5217/openapi/v1.json) describes the operations and response schemas. The default browser origin is `http://localhost:3000`. Set `FrontendOrigin` in the server process to change it to another exact origin without a trailing slash. CORS controls browser access and does not authenticate clients.

## PostgreSQL and audio storage

Use a dedicated empty PostgreSQL database (tested with version 17) and a role with schema creation rights. Set the Npgsql connection string in the API process only. Use a secure local provider for credentials. Do not commit credentials or expose them in a Next.js public variable.

Example for a local role configured through a PostgreSQL password file, from the repository root in PowerShell:

```powershell
$env:ConnectionStrings__SoundVault = "Host=127.0.0.1;Database=soundvault;Username=soundvault"
dotnet run --project backend/SoundVault.Api --no-launch-profile -- --migrate
dotnet run --project backend/SoundVault.Api --no-launch-profile -- --urls http://127.0.0.1:5217
```

The explicit migration command runs pending EF migrations and exits. Normal startup never migrates data. To review migration SQL first, run `dotnet tool restore` and `dotnet ef migrations script --project SoundVault.Api` from `backend/`. Back up an existing database before applying schema changes.

The [database model](SoundVault.Api/Data/SoundVaultDb.cs) links projects to assets through a nullable foreign key. Deleting a project sets that key to null. A unique index prevents conflicting project names. Assets and tags have a many-to-many relationship through `AssetTags`. Audio lives under `backend/SoundVault.Api/App_Data/audio` by default. Set `AudioRoot` to choose a private directory outside the web root. Paths use server-generated UUIDs. Use a separate directory per database and keep it unchanged across restarts.

**Recovery limits.** Stop writes before backing up the database and matching audio directory together. Failed uploads roll back metadata and attempt to remove partial files. Deletion commits metadata first. A crash, ambiguous database commit or cleanup error may leave an orphan file. Inspect logs and compare against asset IDs before manual cleanup. A missing file returns 404 without deleting its metadata.

## Project contract

| Method | Path | Success |
| --- | --- | --- |
| GET | `/api/projects` | 200, array sorted by name |
| GET | `/api/projects/{id}` | 200, project |
| POST | `/api/projects` | 201, project and Location header |
| PATCH | `/api/projects/{id}` | 200, renamed project |
| DELETE | `/api/projects/{id}` | 204, empty response |

POST and PATCH accept a JSON object such as `{"name":"Forest ambience"}` with `Content-Type: application/json`. The name is required, limited to 100 characters before trimming and must contain no control characters. Names are unique ignoring case and surrounding whitespace. `Unassigned` is reserved.

Project responses contain a UUID `id`, `name` and UTC `createdAt` and `updatedAt` timestamps. Errors use Problem Details. Invalid requests return 400, missing IDs return 404 and name conflicts return 409. Validation responses include an `errors` dictionary.

The [controller](SoundVault.Api/Projects/ProjectsController.cs) uses either a [PostgreSQL store](SoundVault.Api/Projects/PostgresProjectStore.cs) or a [temporary store](SoundVault.Api/Projects/ProjectStore.cs). The [frontend client](../src/features/projects/projectApi.ts) uses a ten-second timeout. Refresh the catalog before retrying a timed-out write because the server might already have applied it.

## Audio contract

| Method | Path | Result |
| --- | --- | --- |
| POST | `/api/assets` | Multipart upload of one `file` with optional metadata, 201 and Location |
| GET | `/api/assets` | Page with `items`, `total`, `page` and `pageSize` |
| GET | `/api/assets/{id}` | Metadata including file size, content type and tags |
| GET | `/api/assets/{id}/audio` | File bytes, 206 for a valid range |
| PATCH | `/api/assets/{id}` | Partial metadata update |
| PATCH | `/api/assets/bulk` | Atomic updates for 1–100 IDs |
| DELETE | `/api/assets/{id}` | Delete the server copy, 204 |

Uploads accept nonempty WAV or MP3 files up to 25 MiB. The server checks the filename and audio headers, not the complete decoded stream. Supply `name`, `category`, `notes`, `projectId` and repeated `tags` fields as needed. For example, with your own sample:

```sh
curl -F "file=@sample.wav" -F "category=Foley" -F "tags=wood" http://127.0.0.1:5217/api/assets
curl "http://127.0.0.1:5217/api/assets?search=wood&category=Foley&page=1&pageSize=25"
```

Search covers names, filenames, categories, projects, notes and tags. Combine with exact `category`, `projectId` or `tag` filters. Pages start at 1 with 25 results by default and at most 100. Results are newest first with a stable ID tie-breaker.

PATCH accepts JSON. Omitted fields remain unchanged. Use `{"unassign":true}` to clear a project or `{"tags":[]}` to clear tags. A bulk request has the shape `{"ids":["<uuid>"],"changes":{"category":"Impact","tags":["metal"]}}`. The entire request fails if any asset is missing. Errors include 400 for invalid fields, 413 for oversized uploads, 415 for unsupported audio and 503 for unavailable storage.

## Verification

```sh
dotnet restore backend/SoundVault.slnx -p:NuGetAuditMode=all -warnaserror
dotnet build backend/SoundVault.slnx -c Release --no-restore -warnaserror
dotnet test backend/SoundVault.slnx -c Release --no-build
```

The PostgreSQL tests are skipped unless `SOUNDVAULT_TEST_POSTGRES` points to a **disposable loopback PostgreSQL instance** with permission to create databases. Set this variable before `dotnet test`. The fixture uses the `postgres` maintenance database to create and drop a uniquely named test database, plus a temporary directory for synthetic audio. GitHub Actions provisions a PostgreSQL 17 service for this suite.

The project compatibility tests and Playwright explicitly disable the normal application connection string. To exercise the API from a browser, install the [frontend prerequisites](../README.md#development-checks), build the backend as above and run these commands in PowerShell. Leave ports 3217 and 5217 free.

```powershell
$env:NEXT_PUBLIC_PROJECT_API_URL = "http://127.0.0.1:5217"
$env:SOUNDVAULT_TEST_API = "1"
npm run build
npm test
```

Playwright launches an isolated API process and a production Next.js server. It refuses to reuse existing servers. Without the test flag the browser suite excludes the live API tests. Use a fresh terminal and rebuild without the public URL for browser-only mode.

### Full-stack browser fixture

After the integrated build above, set `SOUNDVAULT_TEST_POSTGRES` to a disposable local instance with database creation rights. Keep the same Next.js build and Playwright installation. Run the following from the repository root with ports 3217 and 5217 free.

```powershell
$env:SOUNDVAULT_FULL_STACK = "1"
dotnet test backend/SoundVault.slnx -c Release --no-build --filter FullyQualifiedName~BrowserTests
Remove-Item Env:SOUNDVAULT_FULL_STACK
```

The xUnit fixture starts Kestrel against a unique PostgreSQL database and temporary audio folder. It runs Playwright against the production UI, checks playback, seeking, filtering, updates and deletion, then disposes the test resources. The regular API suite separately verifies persistence across API restarts. The browser fixture is opt-in so the API suite can run before Next.js is built.
