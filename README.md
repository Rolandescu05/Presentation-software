# Vespers

Presentation software for worship services. One control window on the laptop or PC drives two outputs:

- **Audience output**: lyrics only, no chords. Today this feeds all three TVs.
- **Stage output**: lyrics with chords, the next slide, a clock and private messages for singers and musicians. It is ready for the day the back TV gets its own cable.

"Vespers" is a placeholder name. See [Renaming the app](#renaming-the-app).

This is **phase 1**: the app shell, a small demo library and sending slides to fullscreen outputs on other monitors, plus the **Bible**: importing translations and showing verses in up to three languages side by side. Since then the song editor, the service, and custom slides with PowerPoint import and audio have been added; see the sections below.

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

- Click an item in the **Service** on the right. Its slides appear in the middle, coloured by section (Verse, Chorus, Bridge). Songs are added to the service from **Songs**.
- **Click** a slide to see it in **Preview**. **Double-click** it, or press **Enter**, to send it live.
- The live slide has a gold frame, here and in the **Live** monitor on the right.
- Use **Quick text** on the right to show an announcement or a verse straight away. A blank line starts a new slide.
- Type a **message to the stage** (for example "Repeat chorus") and press **Show**, or click one of the quick messages under the box. Only the Stage output shows it, and it flashes when it appears. Change the quick messages in **Settings › Look**.
- **Backgrounds** under the slides: click a picture or video to put it behind the text on the TVs, with a cross-fade. Drop files on the strip (or press **Add…**) to add them; right-click one to rename or remove it. Videos loop without sound. A song with its own background (Songs › Font and background) shows that one while it is live; yours comes back after it.
- **Countdown**: a number of minutes, or until a time (for example 10:00), shown big on the audience screen with a line above it. Sending a slide live ends it.
- **Sermon timer**: shown on the Stage output next to the clock. Give it a length to count down; it turns gold in the last two minutes and red, counting up, once the time is over. Without a length it counts up.

Keyboard shortcuts (they work whenever you are not typing in a field):

| Key | Action |
| --- | --- |
| `→` `↓` `Space` `Page Down` | Next slide |
| `←` `↑` `Page Up` | Previous slide |
| `Enter` | Send the previewed slide live |
| `Esc` or `F2` | Clear the text, keep the background (press again to bring it back) |
| `F3` | Clear the background, keep the text on black (press again to bring it back) |
| `Shift+Esc` or `F1` | Clear everything: text, background, countdown, logo |
| `Ctrl+↓` `Ctrl+↑` | Next / previous item of the service, on the grid |
| `B` | Black screen on/off |
| `L` or `F4` | Logo screen on/off |

`F1` to `F4` work even while you are typing in a box.

Presentation remotes (clickers) send Page Up and Page Down, so they work too.

If a song has more than one arrangement, pick it from the **Arrangement** list above the slides. **Edit song** opens it in the editor.

## Planning the service

The **Service** panel is the right-hand column of every workspace except Settings, so you can build the service while you browse songs or the Bible. It holds the order of the meeting, top to bottom, and saves itself after every change. The **›** button folds it away to a thin strip when you need the room.

Adding things:

- In **Songs**, **drag a song** from the Library into the Service, between any two items. Clicking a song in the Service while in Songs opens it in the editor.
- Or **right-click a song** and choose **Add to service**. The **Add to service** button above the slides adds whatever is on the grid.
- **Bible passages:** in **Bible**, pick the verses and press **Add to service** above the slides. The passage is kept as it looks then, in every translation shown.
- **Custom slides** (announcements, a prayer list): the **+** button in the Service panel. A blank line starts a new slide. Quick text also has an **Add to service** button.
- **Headings** such as *Worship*, *Sermon* or *Communion* group the order. They have no slides.

Running it:

- **Click** an item to put its slides on the grid. **Double-click** it, or press **Enter** on it, to send its first slide live. The live item has a gold bar.
- At the last slide of an item, **→** carries straight on with the next item, so a clicker can run the whole service. **←** at the first slide goes back to the previous one.
- **Ctrl+↓** and **Ctrl+↑** show the next or previous item on the grid without sending anything live.
- Drag items to reorder them, or use **Alt+↑** and **Alt+↓**. **Delete** removes the selected item.
- Right-click an item for the rest: arrangement for a song, a note for the operator, rename, duplicate, insert above, remove.

Songs in the service are read from the library each time, so a correction made in the editor shows up in the service too.

The **⋯** button holds **New service**, **Open service** (every saved service, newest first), **Save to file** and **Open from file**. A `.vservice` file contains the order and every song it uses, so it opens on another computer even if that library does not have the songs yet: they are added to it.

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

### Importing a whole songbook

Printed songbooks (Gyülekezeti énekeskönyv, Dicsérem Neved 1 to 5 and others) come in as a folder or zip of ChordPro files, one song per file. Each file says its book and number:

```
{title: Jó vagy hozzám}
{meta: songbook DN5}
{meta: number 113}
```

Press **+** above the library and choose **Import songbook…**, then **Choose a folder…** (or **Choose a zip…**). Each book gets its own folder in the library, in book order, and every song shows its number (`DN5 113`). Search finds songs by number: `DN5 113`, `Gy 85`, `DN 113` (every Dicsérem Neved edition) or just `113`.

- **Numbers are kept in their own tables**, not in the titles: a song can be in several books, and each edition of Dicsérem Neved has its own numbers.
- **Refrains are stored once.** A songbook prints the refrain once after verse 1; the singing order repeats it after every verse. Change the order on the song's **Arrangement** tab.
- **Review notes**: if the folder or zip has `review-GYE.txt`, `review-DN5.txt` and so on (lines like `GYE 74: check the book`), those songs are listed after the import and marked **Check** in the library.
- **Importing again** makes no copies. Songs already imported are left as they are, unless you tick **Replace the words and chords…**; then the corrected text replaces the old one and the song's look and folder stay.
- Every computer that imports the same book gives its songs the same ids, so the libraries of several computers can be kept in step with a server later.

---

## Renaming the app

The name appears in three places. Change all three, then restart `npm run dev`:

1. `src/shared/app-info.ts`: `APP_NAME`
2. `package.json`: `"productName"` and `"build" › "productName"`
3. `src/renderer/index.html`: the `<title>` (only shown for a moment while loading)

If you also want the installer's internal id to change, edit `"build" › "appId"` in `package.json` and `app.setAppUserModelId(...)` in `src/main/index.ts`. Do this before the church starts using the app, because Windows stores settings by that id. Renaming also changes the data folder (`%APPDATA%\<name>`), so copy `library.sqlite` across if you rename after real songs are entered.

## The Bible

Open **Bible** in the left rail.

### Importing a translation

The app does not come with any Bible text. Import the translations your church uses:

1. Press **Import…** (or drop the file anywhere on the Bible screen).
2. Choose the file. The app reads it and shows the number of books and verses and a sample verse. Check that the sample's accents look right (ő, ű, ă, ș, ț).
3. Fix the name, the short abbreviation shown on slides (for example `KÁR`, `COR`, `KJV`) and the language if needed, then press **Import**.

Supported formats:

| Format | Files | Where it is common |
| --- | --- | --- |
| Zefania XML | one `.xml` file | Most free Bible downloads for presentation software |
| OSIS XML | one `.xml` or `.osis` file | CrossWire / SWORD project |
| USFM | one `.usfm` / `.sfm` file per book, or the whole `.zip` | eBible.org, Paratext, Digital Bible Library |
| OpenSong | one Bible `.xml` file | OpenSong |

Older files saved in the Central European Windows encoding (Windows-1250) are read correctly too. Footnotes, cross-references and section headings are left out, so only the verse text reaches the screen.

**Copyright.** Many translations, including most modern Hungarian and Romanian ones, are under copyright. Import only texts the church may use: public domain editions (for example the 1908 Károli revision, the original 1924 Cornilescu, the King James Version), openly licensed ones, or ones you hold a licence for. Check the licence that comes with each file. The app never downloads or shares text.

To rename or remove a translation, press **⋯** next to it.

### Showing verses

- Tick up to **three** translations. Number 1 is the main one; the others are shown next to it, verse by verse.
- Type a reference in the box at the top and press **Enter**. All of these work:
  `Jn 3:16`, `Jn 3,16`, `János 3,16-18`, `1Móz 1,1-3`, `Zsolt 23`, `Csel 2:1-4`, `Mt 5,3.5.7`, `I. Kor 13`, `Ioan 3 16-18`, `Fapte 2:1-4`, `1 Împărați 3`, `Rom 8:28, 31-39`, `Jn 3:16-4:2`.
  Book names and abbreviations work in Hungarian, Romanian and English, with or without accents. **Tab** completes a book name.
- Type words without numbers (for example `szeretet`) to search the main translation. Accents are optional.
- Or pick a book and chapter on the left.
- In the chapter, **click** a verse, **Shift-click** to select a range, **Ctrl-click** to add verses. **Double-click** a verse to send it live at once.
- The slides appear at the bottom and in **Preview**. Press **Enter** to send live, then the arrow keys (or the clicker) to step through, exactly as with songs.
- **Side by side** or **Stacked** chooses how several translations share a slide. **Verses per slide** is *Auto* by default, which fits as many verses as stay readable.
- `Ctrl+F` jumps back to the reference box.

Each translation's reference is shown below (or above, see **Settings › Look**) its own text, in its own language's style (`János 3,16` and `Ioan 3:16`). The Stage output shows the main translation's text.

A verse too long for one slide is split over two or more, at the end of a sentence or a comma where possible, in every translation alike. Its label shows the part, for example `8,9 (1/2)`, and the verse number appears on the first part only.

Verses are matched by chapter and verse number. A few books are numbered differently between traditions (some Psalms count the title as verse 1), so check the side-by-side text there.

## Slides and audio

The **Slides** tab keeps your own slides, PowerPoint presentations and audio (for example backing tracks, "playbacks") in folders you make yourself. The library starts empty.

- **New folder** makes a folder, for example *Monthly verse*, *Prayer* or *Bible reading*. Right-click a folder for a folder inside it, rename, move or delete (what is inside moves up a level, nothing is lost). Drag slides, audio and folders onto a folder to move them.
- **Search folders and files** finds folders and files by name. Accents and capitals do not matter: `imadsag` finds *Imádság*.
- **New slides** makes a set of slides. Add **Text**, **Picture** and **Box** (a coloured band, e.g. behind text) from the bar above the slide.
  - Click to select, drag to move (it snaps to the middle and the edges; hold Alt to stop snapping), pull the handles to resize. Corner handles keep a picture's shape.
  - Double-click text (or press Enter) to type. The bar above the slide then has font, size, colour, bold, italic, underline, capitals, alignment, line spacing, shadow and a box behind the text. Text shrinks to fit its box.
  - Drop pictures from Explorer onto the slide, or paste them (Ctrl+V). Pictures can show whole, fill their box or stretch, and have rounded corners.
  - With nothing selected, **Background** sets the slide's background: follow the one picked in Present, a colour, a gradient, or a picture or video from the backgrounds library. **Use on every slide** copies it to the whole set.
  - The strip on the left lists the slides: drag to reorder, right-click to duplicate or delete, **New slide** (Ctrl+M) adds one.
  - Ctrl+Z / Ctrl+Y undo and redo, Ctrl+D duplicates, Ctrl+C / Ctrl+V copy and paste boxes, Delete removes them, the arrow keys nudge (Shift for bigger steps). Changes save themselves.
- **Import** (the button at the top of the library, or drop files onto it) brings in PowerPoint files (`.pptx`) and audio (MP3, WAV, M4A, AAC, OGG, FLAC). For PowerPoint you choose:
  - **Editable slides**: text, pictures and backgrounds come in where they were and can be changed here. Tables, charts, SmartArt and animations are left out, and you are told when something was. Old `.ppt` files must be saved as `.pptx` in PowerPoint first.
  - **Exactly as in PowerPoint**: each slide comes in as a picture, so it looks exactly the same, but the text cannot be changed here. This needs Microsoft PowerPoint installed on the same computer.
- **Show in Present** puts the slides on the grid in Present, ready to go live like a song. **Add to service**, or drag slides and audio onto the service on the right. The service keeps a link, so later edits show up in the service.
- **Audio** plays from the computer (its speakers or the sound desk), not from the TVs. The player has play and pause, a position bar, **Fade out** (4 seconds), **Repeat** and volume, and when the computer has more than one sound output you can choose which one. A small player at the top of the window lets you pause or fade out from any tab. In the service, double-click an audio item to play it.
- On the Stage output, custom slides are shown as a picture of the slide, with the words of the next slide underneath.

A service saved to a file (`.vservice`) carries its songs, but not slides and audio from the Slides library yet: on another computer those items show as missing.

## Look (Settings)

Under the screens in **Settings**:

- **Logo screen**: a main line, a second line (for example a welcome in Hungarian and Romanian), an optional picture such as the church logo, and its own background.
- **Transitions**: how long text and backgrounds take to fade. 0 switches at once.
- **Bible references**: above or below the verses.
- **Quick stage messages**: the buttons under the stage message box, one per line.

## Where the data lives

The library, services, slides and settings are saved in a SQLite file, `library.sqlite`, in `%APPDATA%\Vespers` (the exact folder is shown at the bottom of **Settings**). Background pictures and videos, pictures on slides and audio files are copied into the `media` folder next to it, and imported Bibles are kept in `bibles.sqlite`. Copy all of them to back up everything. On first start the app fills a small demo library: two short original demo songs in Hungarian and Romanian and *Amazing Grace* (public domain).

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
    db/            SQLite: migrations, demo content, queries (songs, services)
    bible/         Bible database (bibles.sqlite) and importers for Zefania, OSIS, USFM, OpenSong
    slides/        Slides library (folders, decks, audio), PowerPoint reader and the PowerPoint export
  preload/         The safe bridge between the windows and the main process
  shared/          Code used everywhere: types, chord parsing, slide building
    bible/         Book names (hu, ro, en), reference parsing, Bible slide building
    deck.ts        Custom slides: text boxes and pictures on the canvas, search by folder and file name
  renderer/        Everything you see (React)
    index.html     The control window
    output.html    Audience, Stage and "Identify" windows
    src/
      components/  Slide renderer, stage screen, shared UI pieces
      bible/       The Bible workspace
      slides/      The Slides workspace: library, slide editor, PowerPoint import choice
      audio/       The audio player, shared by Slides, Present and the top bar
      workspaces/  Present, Settings › Screens, songs
      styles/      Design tokens and CSS
      store.ts     Control window state (zustand)
      serviceStore.ts  The open service: items, saving, going live from it
tests/             Automated tests (vitest)
```

Key design decisions:

- **The main process owns the live state.** The control window sends changes; every output window receives the full state and only draws it. Outputs never decide anything on their own.
- **One renderer for every surface.** Thumbnails, Preview, Live and the real outputs all draw on the same 1920×1080 canvas, scaled to fit, so the preview is exactly what goes live.
- **Audience and Stage are separate windows**, so the Stage output can move to its own TV without code changes.
- **Bibles have their own database file**, `bibles.sqlite`. Bible text is large reference data you can always import again, so it stays out of the song library and its backups and migrations. Books are stored by their OSIS code (`Gen`, `Ps`, `John`), which is how Hungarian, Romanian and English translations line up verse by verse.
- **Chords live in the lyrics** in ChordPro style (`[G]Amazing [C]grace`). The Audience output strips them; the Stage output draws them above the syllable.
- **Fonts are bundled** (Schibsted Grotesk for the interface, Noto Sans for slides, Source Serif 4 for headings), so every Hungarian and Romanian letter (ő ű ă â î ș ț) renders the same on any PC, even offline.
- **better-sqlite3 13 ships ready-made Windows binaries**, so `npm install` needs no C++ compiler.
