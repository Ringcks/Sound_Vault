# SoundVault

SoundVault helps game developers find and audition sound effects while building a game. Import a set of clips, label them by category and project, then search for a detail like “stone” and preview the result without downloading the entire library.

**Built by [David Teo](https://github.com/Ringcks)** · Next.js, React, TypeScript, Tailwind CSS, ASP.NET Core 10, Entity Framework Core and PostgreSQL 17.

## Two ways to use it

| | Audio Library | Server Library |
| --- | --- | --- |
| Storage | IndexedDB for clips, localStorage for projects and preferences | PostgreSQL for metadata and a private directory for audio |
| Workflow | Import, preview, bulk edit, export metadata and view dashboard totals | Upload WAV or MP3, stream, seek, download, search, filter, edit and delete |
| Projects | Browser projects in Game Projects | Separate server projects in the same tab |
| Limits | Browser quota and site origin | 25 MiB per upload, 25 results per page, 3 GiB configurable shared quota |

The libraries are independent. Enabling the API never copies browser data. Only files explicitly selected in Server Library are uploaded. The dashboard and metadata export cover browser data only.

## Invitation-only workspace

One shared server library supports Owner, Editor and Viewer roles. Every member can preview and download every shared clip. Editors can upload and edit. Only the owner can delete or administer accounts. Read the [workspace guide](WORKSPACE.md) for permissions, codes and recovery. Public hosting is pending review.

## Run a demo

For a browser-only demo, install Node.js 24 and run these commands at the repository root with `NEXT_PUBLIC_PROJECT_API_URL` unset.

```sh
npm ci
npm run dev -- --hostname 127.0.0.1
```

Open [SoundVault](http://127.0.0.1:3000). Use the same hostname and port as your original installation to see existing browser data. New libraries start with sample metadata.

For the **full stack**, use Docker Compose v2 with Linux containers. Copy [.env.example](.env.example) to a new untracked `.env` if one does not already exist. Fill both fields with distinct, randomly generated alphanumeric passwords. Keep these values private and stable. For a fresh installation run:

```sh
docker compose config --quiet
docker compose run --build --rm migrate
docker compose up --build -d api web
docker compose run --rm api --bootstrap-owner
```

Visit [127.0.0.1:3000](http://127.0.0.1:3000). Open **Server Library → Use invitation or recovery code**, activate username `owner` with the private bootstrap code and choose a password. Create a server project in **Game Projects**, open **Server Library**, and upload two short WAV files you own. Select both, assign the project and tags, then filter by project. Seek in a preview. Run `docker compose restart api` and refresh once the API is ready to check persistence.

Use `docker compose stop` to pause the stack. Preserve both volumes. See the [operations guide](OPERATIONS.md) for upgrades, backup, recovery and hosting trade-offs. For native development follow the [API setup and database instructions](backend/README.md), then set the public API URL before starting Next.js.

```powershell
$env:NEXT_PUBLIC_PROJECT_API_URL = "http://127.0.0.1:5217"
npm run dev -- --hostname 127.0.0.1
```

Native development uses [127.0.0.1:3000](http://127.0.0.1:3000) as the allowed frontend origin. The public API URL is bundled at build time. Never put credentials in it.

## Architecture

```mermaid
flowchart LR
  Next[Next.js] -->|Serves UI| UI[React in the browser]
  UI -->|Local clips| IDB[(IndexedDB)]
  UI -->|Preferences and local projects| LS[(localStorage)]
  UI -->|Session cookie and REST| API[ASP.NET Core Identity and controllers]
  API -->|HTTP range playback| UI
  API -->|EF Core and Npgsql| PG[(PostgreSQL)]
  API -->|UUID file paths| Disk[(Private audio directory)]
```

- [Browser library](src/features/library) coordinates IndexedDB writes and guards against stale tabs. [Server Library](src/features/server) sends explicit requests without writing API results into local storage. Both use the [same player](src/components/AudioPreview.tsx).
- [API controllers](backend/SoundVault.Api) validate requests and return Problem Details. [OpenAPI](http://127.0.0.1:5217/openapi/v1.json) is available when running. See the [endpoint tables and examples](backend/README.md#project-contract).
- [Projects](backend/SoundVault.Api/Data/SoundVaultDb.cs) have many assets. Removing a project clears the reference while keeping its clips. The AssetTags join table links assets and tags. Categories are editable strings.
- Keeping bytes on disk lets the API serve ranges with bounded memory. The trade-off is coordinated backup and recovery. Bulk metadata changes use a database transaction. Multi-file uploads and deletes run one file at a time and may partially succeed. Refresh before retrying a failed batch.

## Development checks

Run these commands from the repository root after `npm ci`. Install the Chromium test browser once, then run the checks in sequence.

```sh
npx playwright install chromium
npm run lint -- --max-warnings=0
npm run typecheck
npm run build
npm test
```

Rebuild after editing application code. Browser tests start the latest production build. To use an installed Microsoft Edge instead of downloading Chromium, set `$env:PLAYWRIGHT_CHANNEL = "msedge"` in PowerShell before running the tests.

| Command | Purpose |
| --- | --- |
| `npm run lint` | Check source files with ESLint |
| `npm run typecheck` | Generate Next.js route types and check TypeScript |
| `npm run build` | Create a production build |
| `npm test` | Run unit tests followed by the browser suite |
| `npm run test:unit` | Run Node unit tests without a build or browser |
| `npm run test:coverage` | Run unit tests with Node's experimental V8 coverage report |
| `npm run test:browser` | Run browser integration and end-to-end tests |
| `npm audit` and `npm audit --omit=dev` | Check all dependencies and production dependencies separately |

### Testing strategy

- [Unit tests](tests/unit/assets.test.mjs) check search, filtering, metadata edits, file selection and ID collisions. Coverage reports only the source modules exercised by these tests. They exclude UI and browser storage paths.
- [Storage integration tests](tests/storage.spec.ts) use real browser storage, including malformed records, preference write failures and concurrent tabs.
- [Library workflows](tests/library.spec.ts) exercise imports, playback, editing, bulk actions, project management, export and recovery after storage errors. A muted, synthetic WAV verifies actual play and pause events without changing system volume.

Playwright uses one worker, fresh browser contexts and a dedicated server at `127.0.0.1:3217`. It refuses to reuse an existing server. Tests that simulate deletion or corrupt data operate only on disposable fixtures. For a failed run, open the trace with `npx playwright show-trace <path-to-trace.zip>` using the path printed by Playwright.

### Continuous integration

[GitHub Actions](.github/workflows/ci.yml) runs on pushes, pull requests and manual dispatches. One Ubuntu job restores and audits NuGet dependencies, builds and tests the .NET API, checks both npm audit scopes, runs strict ESLint, type checking and unit coverage, builds the app and runs Playwright in Chromium against both servers. NuGet restore warnings and high or critical npm findings fail the job. Browser failures retain traces and screenshots for seven days. A separate [full-stack test](tests/full-stack.spec.ts) exercises real Kestrel, PostgreSQL and disk storage. Separate [infrastructure checks](.github/scripts/rehearse.sh) run Compose on disposable native AMD64 and ARM64 runners. They verify container recreation, restore an encrypted Restic snapshot into a second project, compare synthetic audio bytes and [test automatic waveform playback](.github/scripts/check-waveform.mjs) in the restored production build. The snapshot stays on the runner and is discarded with it. The workflow has read-only repository permissions and no deployment step. See [backend verification](backend/README.md#verification) for the integrated test commands.

### Coverage limits

The suite checks WAV playback and MP3 file selection. MP3 decoding, physical audio output, Firefox, Safari, real disk exhaustion and browser crashes are untested. An extension or MIME check cannot guarantee a file is playable. The preview reports decoding failures and keeps the record available. JSON export contains metadata only. Full library restoration is unavailable.

## Storage and limitations

The browser library is independent of server storage. Server Library requires the API and PostgreSQL. A missing connection string prevents production API startup.

IndexedDB stores imported audio and asset metadata. Local storage holds the saved project list, theme, and playback preferences.

Libraries are specific to the browser profile and site address, including the port. Clearing site data can erase your library. Keep the original audio files. Browser clips have no automatic server backup or cross-device sync.

Use a modern browser with IndexedDB, local storage and Web Locks on HTTPS or localhost. Close older versions of SoundVault before editing. The library waits for a successful read before enabling edits. Only new databases receive demo records.

If saving fails, keep the tab open and retry after addressing the error. Reloading discards the pending change. If another tab has saved changes, reload to see them before editing again. These checks coordinate tabs running this version of SoundVault.

Audio changes in a batch share one IndexedDB transaction. Project names are also stored in local storage, which cannot participate in that transaction. SoundVault restores the previous list on a reported write failure and includes project names found on assets when loading. A browser crash between writes can still leave the list out of sync. Unreadable project lists are backed up under a `soundvault-projects-backup-...` key before replacement.

## Project Background

SoundVault was developed as a personal portfolio project to explore web application development and create a practical tool for game development workflows.

The project combines my background in game development with my interest in audio organization and software development.

## Next steps

- Rehearse independent recovery and complete the [deployment gate](WORKSPACE.md#phase-97-gate).
- Add a portable backup format including audio, with a validated restore preview.
- Extend playback testing across browsers and codecs.

## Author

**[David Teo](https://github.com/Ringcks)**

Game Development graduate from Universiti Tunku Abdul Rahman (UTAR) with six months of internship experience at Nimbus Games and an interest in full-stack software engineering.

