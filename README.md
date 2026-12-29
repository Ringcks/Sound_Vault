# SoundVault

**A Game Audio Asset Management Tool**

SoundVault is a web-based application designed to help game developers and audio creators organize, preview, and manage their sound effect libraries.

Import a folder's worth of sound effects, tag clips by purpose, and preview them while choosing sounds for a game. Audio stays in your browser.

## Features

### Audio Asset Management
- Import multiple WAV and MP3 files directly from your computer.
- Preview audio files in the browser.
- Search and filter assets by name and category.
- Edit asset metadata, including names, categories, and tags.
- Delete individual assets or manage multiple assets at once.

### Bulk Management
- Select multiple audio assets.
- Change categories in bulk.
- Assign assets to game projects.
- Add tags to multiple assets.
- Remove a tag from selected assets.
- Delete selected assets.

### Game Project Organization
- Create, edit, and delete game projects.
- Organize audio assets by project.
- View project details and associated assets.
- Save project information between sessions.

### Dashboard
- View audio library statistics.
- Track asset categories and project organization.
- Access recently added assets.

### Settings and Export
- Switch between light and dark themes.
- Set default preview volume, playback speed, and looping.
- Export project names and asset metadata as JSON. The export excludes audio files and cannot be restored in the app.

## Technologies Used

- **Next.js** – React framework
- **React** – User interface development
- **TypeScript** – Type-safe application logic
- **Tailwind CSS** – Styling and responsive layout
- **IndexedDB** – Local storage for audio assets
- **LocalStorage** – Persistent game project data
- **ASP.NET Core 10** – Optional project and audio REST API with OpenAPI and xUnit tests
- **PostgreSQL and EF Core** – Persistent server metadata and relationships, with audio files on disk

## Getting Started

### Prerequisites

- Node.js 24.x for development and tests (the unit runner loads TypeScript directly)
- npm (included with Node.js)

### Installation

1. Clone the repository:

   ```bash
   git clone https://github.com/Ringcks/Sound_Vault.git
   ```

2. Navigate to the project directory:

   ```bash
   cd Sound_Vault
   ```

3. Install dependencies:

   ```bash
   npm ci
   ```

4. Start the development server:

   ```bash
   npm run dev
   ```

5. Open [http://localhost:3000](http://localhost:3000) in your browser.

## Optional server API

Browser-only mode remains the default. To try the [ASP.NET Core API](backend/README.md), install the .NET 10 SDK and start the server in one terminal from the repository root.

```sh
dotnet run --project backend/SoundVault.Api --no-launch-profile -- --urls http://127.0.0.1:5217
```

In a second PowerShell terminal, set the public API origin before starting Next.js. For production builds, set it before `npm run build`.

```powershell
$env:NEXT_PUBLIC_PROJECT_API_URL = "http://127.0.0.1:5217"
npm run dev
```

Open **Game Projects → Server projects** at [localhost:3000](http://localhost:3000). This separate list supports creating, renaming, refreshing and deleting projects. Without a database it resets when the API stops. Follow the [PostgreSQL setup](backend/README.md#postgresql-and-audio-storage) for persistent server projects and audio endpoints. The UI sends only server project names and IDs. Local projects, audio and browser preferences stay in the browser. Omit the variable and restart or rebuild to hide the server panel.

## Frontend architecture

The [workspace](src/app/page.tsx) switches between four views. It keeps the library and editing hooks mounted so search filters, selections and unsaved form values survive tab changes.

| Module | Responsibility |
| --- | --- |
| [Library](src/features/library) | Imports, search, asset forms, selection and bulk actions |
| [Projects](src/features/projects) | Project lists, details and assignment changes |
| [Dashboard](src/features/dashboard) | Library statistics and recent activity |
| [Settings](src/features/settings) | Theme, playback defaults and metadata export |
| [Shared components](src/components) | Sidebar navigation and audio previews |

Asset and project actions send changes to [useLibraryUpdates](src/features/library/useLibrary.ts). It timestamps edits, manages retries and publishes the saved library to the UI after [storage](src/features/library/storage.ts) confirms the write. Unchanged assets keep their object references so the storage layer can skip them.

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

[GitHub Actions](.github/workflows/ci.yml) runs on pushes, pull requests and manual dispatches. One Ubuntu job restores and audits NuGet dependencies, builds and tests the .NET API, checks both npm audit scopes, runs strict ESLint, type checking and unit coverage, builds the app and runs Playwright in Chromium against both servers. NuGet restore warnings and high or critical npm findings fail the job. Browser failures retain traces and screenshots for seven days. The workflow has read-only repository permissions and no deployment step. See [backend verification](backend/README.md#verification) for the integrated test commands.

### Coverage limits

The suite checks WAV playback and MP3 file selection. MP3 decoding, physical audio output, Firefox, Safari, real disk exhaustion and browser crashes are untested. An extension or MIME check cannot guarantee a file is playable. The preview reports decoding failures and keeps the record available. JSON export contains metadata only. Full library restoration is unavailable.

## Storage and limitations

The browser library is independent of server storage. The REST API can store audio, but the browser does not upload, migrate or synchronize existing libraries.

IndexedDB stores imported audio and asset metadata. Local storage holds the saved project list, theme, and playback preferences.

Libraries are specific to the browser profile and site address, including the port. Clearing site data can erase your library. Keep the original audio files. There is no server backup or cross-device sync.

Use a modern browser with IndexedDB, local storage and Web Locks on HTTPS or localhost. Close older versions of SoundVault before editing. The library waits for a successful read before enabling edits. Only new databases receive demo records.

If saving fails, keep the tab open and retry after addressing the error. Reloading discards the pending change. If another tab has saved changes, reload to see them before editing again. These checks coordinate tabs running this version of SoundVault.

Audio changes in a batch share one IndexedDB transaction. Project names are also stored in local storage, which cannot participate in that transaction. SoundVault restores the previous list on a reported write failure and includes project names found on assets when loading. A browser crash between writes can still leave the list out of sync. Unreadable project lists are backed up under a `soundvault-projects-backup-...` key before replacement.

## Project Background

SoundVault was developed as a personal portfolio project to explore web application development and create a practical tool for game development workflows.

The project combines my background in game development with my interest in audio organization and software development.

## Future Improvements

- Audio waveform visualization
- Advanced audio filtering and sorting
- Additional audio metadata tools
- Cloud storage and synchronization

## Author

**[David Teo](https://github.com/Ringcks)**

Game Development graduate from Universiti Tunku Abdul Rahman (UTAR) with six months of internship experience at Nimbus Games and an interest in full-stack software engineering.

