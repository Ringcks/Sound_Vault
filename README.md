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

## Development checks

Run these commands from the repository root.

| Command | Purpose |
| --- | --- |
| `npm run lint` | Check source files with ESLint |
| `npm run typecheck` | Generate Next.js route types and check TypeScript |
| `npm run build` | Create a production build |

## Storage and limitations

SoundVault currently stores audio assets and project information locally in the browser.

IndexedDB stores imported audio and asset metadata. Local storage holds the saved project list, theme, and playback preferences.

Libraries are specific to the browser profile and site address, including the port. Clearing site data can erase your library. Keep the original audio files. There is no server backup or cross-device sync.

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

