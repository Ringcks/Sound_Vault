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

## Getting Started

### Prerequisites

- Node.js 20.9.0 or later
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

Run these commands from the repository root.

| Command | Purpose |
| --- | --- |
| `npm run lint` | Check source files with ESLint |
| `npm run typecheck` | Generate Next.js route types and check TypeScript |
| `npm run build` | Create a production build |
| `npm test` | Run Playwright against the most recent production build |

### Browser regression tests

Install the test browser once with `npx playwright install chromium`. Run `npm run build` after source changes, then `npm test`. To use an installed Microsoft Edge instead, set `$env:PLAYWRIGHT_CHANNEL = "msedge"` in PowerShell before running the tests.

Playwright starts a temporary server at `127.0.0.1:3217`. Tests use isolated browser contexts and synthetic audio. They cover imports, reloads, project changes, targeted writes, failed transactions, stale tabs and recovery of older libraries.

## Storage and limitations

SoundVault currently stores audio assets and project information locally in the browser.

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

