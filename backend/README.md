# SoundVault project API

This local, single-user ASP.NET Core service manages an in-memory project catalog. Every server process owns its own catalog. Restarting the process clears it. There is no authentication, database, audio upload or synchronization with IndexedDB. Keep the API on loopback and use sample data.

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

## Contract

| Method | Path | Success |
| --- | --- | --- |
| GET | `/api/projects` | 200, array sorted by name |
| GET | `/api/projects/{id}` | 200, project |
| POST | `/api/projects` | 201, project and Location header |
| PATCH | `/api/projects/{id}` | 200, renamed project |
| DELETE | `/api/projects/{id}` | 204, empty response |

POST and PATCH accept a JSON object such as `{"name":"Forest ambience"}` with `Content-Type: application/json`. The name is required, limited to 100 characters before trimming and must contain no control characters. Names are unique ignoring case and surrounding whitespace. `Unassigned` is reserved.

Project responses contain a UUID `id`, `name` and UTC `createdAt` and `updatedAt` timestamps. Errors use Problem Details. Invalid requests return 400, missing IDs return 404 and name conflicts return 409. Validation responses include an `errors` dictionary.

The [controller](SoundVault.Api/Projects/ProjectsController.cs) handles HTTP responses. The [store](SoundVault.Api/Projects/ProjectStore.cs) checks uniqueness and writes under one lock, returning immutable snapshots. The [frontend client](../src/features/projects/projectApi.ts) uses a ten-second timeout. Refresh the catalog before retrying a timed-out write because the server might already have applied it.

## Verification

```sh
dotnet restore backend/SoundVault.slnx -p:NuGetAuditMode=all -warnaserror
dotnet build backend/SoundVault.slnx -c Release --no-restore -warnaserror
dotnet test backend/SoundVault.slnx -c Release --no-build
```

The xUnit tests use isolated application hosts. To also exercise the real API from a browser, install the [frontend prerequisites](../README.md#development-checks), build the backend as above and run these commands in PowerShell. Leave ports 3217 and 5217 free.

```powershell
$env:NEXT_PUBLIC_PROJECT_API_URL = "http://127.0.0.1:5217"
$env:SOUNDVAULT_TEST_API = "1"
npm run build
npm test
```

Playwright launches an isolated API process and a production Next.js server. It refuses to reuse existing servers. Without the test flag the browser suite excludes the live API tests. Use a fresh terminal and rebuild without the public URL for browser-only mode.
