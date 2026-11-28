# Vespers

Presentation software for worship services, built for a Hungarian church that sings in Hungarian, Romanian and English. One control window on the laptop or PC drives two outputs:

- **Audience output**: lyrics only, no chords. Today this feeds all three TVs.
- **Stage output**: lyrics with chords, the next slide, a clock and private messages for singers and musicians. It is ready for the day the back TV gets its own cable.

"Vespers" is a placeholder name. See [Renaming the app](#renaming-the-app).

This is **phase 1**: the app shell, a small demo library and sending slides to fullscreen outputs on other monitors. The song editor, Bible and custom slides come in later phases.

---

## Setting up on Windows 11 (first time)

You need three free programs. Install them in this order and accept the default options unless a step says otherwise.

### 1. Install Git

1. Go to <https://git-scm.com/download/win> and download **64-bit Git for Windows Setup**.
2. Run the installer and keep clicking **Next**. The defaults are fine.

### 2. Install Node.js (LTS)

1. Go to <https://nodejs.org> and download the **LTS** version (version 22 or newer) for Windows.
2. Run the installer and keep the defaults. You do **not** need the "Tools for Native Modules" option; this project does not compile anything.

### 3. Install Visual Studio Code

1. Go to <https://code.visualstudio.com> and download it for Windows.
2. During setup, tick **Add "Open with Code" action to Windows Explorer** and **Add to PATH**.

Restart the computer after installing all three, so Windows picks up the new commands.

### 4. Check that everything works

Open **Windows Terminal** or **Command Prompt** (press the Windows key and type `cmd`) and run:

```
git --version
node --version
npm --version
```

Each line should print a version number. `node --version` should be `v22` or higher.

### 5. Download the project

In the same terminal, choose where the project should live (for example your Documents folder) and download it:

```
cd %USERPROFILE%\Documents
git clone https://github.com/Rolandescu05/Presentation-software.git
cd Presentation-software
```

> While phase 1 is still a pull request (not merged yet), switch to its branch after cloning:
>
> ```
> git checkout claude/project-thread-ujtfag
> ```

### 6. Install the project's packages

```
npm install
```

This downloads Electron, React and the other libraries into a `node_modules` folder. It takes a minute or two the first time and needs internet.

### 7. Start the app

```
npm run dev
```

The control window opens. Close it (or press `Ctrl+C` in the terminal) to stop. While `npm run dev` runs, saving a change to the code reloads the app automatically.

To open the project in VS Code, run `code .` in the project folder, or right-click the folder and choose **Open with Code**. VS Code has a built-in terminal (**Terminal › New Terminal**) where you can run the same commands.

### If something goes wrong

| What you see | What to do |
| --- | --- |
| `'git' is not recognized` or `'npm' is not recognized` | Restart the computer after installing, then open a new terminal. |
| In PowerShell: `npm.ps1 cannot be loaded because running scripts is disabled` | Use Command Prompt instead, or run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once in PowerShell and answer `Y`. |
| `npm install` fails with network errors | Check the internet connection and run `npm install` again. |
| `npm run dev` says `Error: Electron uninstall` | The Electron program itself was not downloaded. Get the latest code (`git pull`), then run `npm install` again, which now downloads it. You can also download it directly with `npx install-electron`. |
| The app opens but outputs stay "Off" | See [Connecting the TVs](#connecting-the-tvs). |

---

## Everyday commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the app in development mode, reloading on changes. |
| `npm test` | Run the automated tests. |
| `npm run build` | Check types and build the app into the `out` folder. |
| `npm start` | Run the built app from `out` (after `npm run build`). |
| `npm run dist:win` | Build a Windows installer into the `dist` folder (see below). |

To get the newest code later: `git pull`, then `npm install`, then `npm run dev`.

## Making a Windows installer

```
npm run dist:win
```

This creates `dist\Vespers-Setup-0.1.0.exe`. Copy it to the church PC and run it. Because the installer is not code-signed yet, Windows SmartScreen may warn the first time: choose **More info › Run anyway**. Signing and auto-update are planned for the "Polish and reliability" phase.

---

## Connecting the TVs

1. Connect the TV (or the splitter that feeds all three TVs) to the PC.
2. Press **Win+P** and choose **Extend**. Do not choose Duplicate: the audience must not see the control window.
3. In the app, open **Settings** (bottom of the left rail). It shows your monitors as Windows arranges them. Press **Identify monitors** to flash a number on each one.
4. Set **Audience output** to the TV. A fullscreen window opens there.

**Today's setup**: all three TVs get the same signal, so they all show the Audience output and the Stage output stays **Off**.

**Later, with a separate back TV**: connect the back TV to a second video port (HDMI or DisplayPort) so Windows sees it as its own monitor, then set **Stage output** to it. Nothing else changes.

**No TV at hand?** Choose **Test window on this screen** for either output. It opens a normal window you can resize, which is handy for trying things on a laptop.

The app remembers the assignment. If a TV is unplugged, its output closes and reopens by itself when the TV comes back.

## Running a service

In **Present**:

- Pick a song in the **Library** on the left. Its slides appear in the middle, coloured by section (Verse, Chorus, Bridge).
- **Click** a slide to see it in **Preview**. **Double-click** it, or press **Enter**, to send it live.
- The live slide has a gold frame, here and in the **Live** monitor on the right.
- Use **Quick text** on the right to show an announcement or a verse straight away. A blank line starts a new slide.
- Type a **message to the stage** (for example "Repeat chorus") and press **Show**. Only the Stage output shows it.

Keyboard shortcuts (they work whenever you are not typing in a field):

| Key | Action |
| --- | --- |
| `→` `↓` `Space` `Page Down` | Next slide |
| `←` `↑` `Page Up` | Previous slide |
| `Enter` | Send the previewed slide live |
| `Esc` | Clear the text, keep the background (press again to bring it back) |
| `Shift+Esc` | Clear everything |
| `B` | Black screen on/off |
| `L` | Logo / welcome screen on/off |

Presentation remotes (clickers) send Page Up and Page Down, so they work too.

If a song has more than one arrangement, pick it from the **Arrangement** list above the slides. **Edit song** opens it in the editor.

## Editing songs

**Right-click a song in the library** (in Present or in Songs) for everything you can do with it:

- **Edit lyrics and sections**, **Edit chords**, **Arrangements**, **Font size and background**, **Song details**: open the song editor on that tab.
- **Transpose** up or down, **Copy look** / **Paste look** (font size and background from one song to another), **Duplicate**, **Move to folder**, **Export** (ChordPro, OpenLyrics or plain text) and **Delete**.

Right-click a **folder** to add a song or import into it, make a subfolder, rename or delete it (its songs move up a level, nothing is lost). You can also drag a song onto a folder to move it.

The editor (**Songs** in the left rail) has five tabs, with a live preview of the audience and stage screens on the right:

| Tab | What it does |
| --- | --- |
| Lyrics | One box per section (Verse, Chorus, Bridge...), or the **whole song as text** with `[Verse 1]` style headings. A blank line starts a new slide. |
| Chords | Click a letter to put a chord above it, or pick a chord from the bar and click letters to stamp it. Transpose, change the key, and **copy chords from Verse 1** onto the other verses. Chords only appear on the Stage screen. |
| Arrangement | Named orders like "Sunday" or "Short". Drag the coloured chips, add sections, or start from "Chorus after every verse". The first one is the default. |
| Font and background | Font size, lines per slide, text colour, ALL CAPS, and a colour, gradient or picture behind this song. |
| Details | Title, authors, copyright, CCLI number, key, tempo, language, folder and tags. |

`Ctrl+S` saves, `Ctrl+Z` / `Ctrl+Y` undo and redo, `Ctrl+N` starts a new song. A dot on **Songs** in the rail means there are unsaved changes.

## Importing songs

Press **+** above the library, `Ctrl+I`, or just **drop files onto the library**. You see every song before it is saved: fix titles and languages, preview the sections, and choose what happens to songs that are already in the library. With **Sort into language folders**, Hungarian songs go to the Hungarian folder and so on.

| Format | Files |
| --- | --- |
| Plain text | `.txt`, or paste lyrics. Headings such as Verse 1, Chorus, Refren, Strofa 2, Versszak, Refrén are recognised; chords on their own line above the words are moved into place; without headings a repeated part becomes the Chorus. |
| ChordPro | `.cho`, `.chordpro`, `.chopro`, `.crd` |
| OpenLyrics | `.xml` from OpenLP, Quelea and others |
| OpenSong | song files from OpenSong (usually no extension) |
| ProPresenter 6 | `.pro6` (ProPresenter 7 files cannot be read: export them as text first) |
| SongSelect | `.usr` and `.txt` downloads from CCLI SongSelect |
| SongBeamer | `.sng` |

Old files saved in the Windows Central European code page are read correctly, and old-style letters are fixed on import (Romanian ş/ţ become ș/ț, Hungarian õ/û become ő/ű).

---

## Renaming the app

The name appears in three places. Change all three, then restart `npm run dev`:

1. `src/shared/app-info.ts`: `APP_NAME`
2. `package.json`: `"productName"` and `"build" › "productName"`
3. `src/renderer/index.html`: the `<title>` (only shown for a moment while loading)

If you also want the installer's internal id to change, edit `"build" › "appId"` in `package.json` and `app.setAppUserModelId(...)` in `src/main/index.ts`. Do this before the church starts using the app, because Windows stores settings by that id. Renaming also changes the data folder (`%APPDATA%\<name>`), so copy `library.sqlite` across if you rename after real songs are entered.

## Where the data lives

The library and settings are saved in a single SQLite file, `library.sqlite`, in `%APPDATA%\Vespers` (the exact folder is shown at the bottom of **Settings**). Background pictures are copied into the `media` folder next to it. Copy both to back up everything. On first start the app fills a small demo library: two short original demo songs in Hungarian and Romanian and *Amazing Grace* (public domain).

---

## How the code is organised

The stack is Electron, React, TypeScript and SQLite (`better-sqlite3`), built with `electron-vite`.

```
src/
  main/            Electron main process (Node.js)
    index.ts       Starts the app, creates the control window, IPC handlers
    outputs.ts     Opens Audience and Stage windows on the chosen monitors
    displays.ts    Lists monitors and finds them again after a reconnect
    live.ts        The live state: what is on the screens right now
    db/            SQLite: migrations, demo content, queries
  preload/         The safe bridge between the windows and the main process
  shared/          Code used everywhere: types, chord parsing, slide building
  renderer/        Everything you see (React)
    index.html     The control window
    output.html    Audience, Stage and "Identify" windows
    src/
      components/  Slide renderer, stage screen, shared UI pieces
      workspaces/  Present, Settings › Screens, and the later-phase placeholders
      styles/      Design tokens and CSS
      store.ts     Control window state (zustand)
tests/             Automated tests (vitest)
```

Key design decisions:

- **The main process owns the live state.** The control window sends changes; every output window receives the full state and only draws it. Outputs never decide anything on their own.
- **One renderer for every surface.** Thumbnails, Preview, Live and the real outputs all draw on the same 1920×1080 canvas, scaled to fit, so the preview is exactly what goes live.
- **Audience and Stage are separate windows**, so the Stage output can move to its own TV without code changes.
- **Chords live in the lyrics** in ChordPro style (`[G]Amazing [C]grace`). The Audience output strips them; the Stage output draws them above the syllable.
- **Fonts are bundled** (Schibsted Grotesk for the interface, Noto Sans for slides, Source Serif 4 for headings), so every Hungarian and Romanian letter (ő ű ă â î ș ț) renders the same on any PC, even offline.
- **better-sqlite3 13 ships ready-made Windows binaries**, so `npm install` needs no C++ compiler.
