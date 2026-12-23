# Architecture

State of `main` in December 2026, after pull request 14. The folder layout is in the README under "How the code is organised"; this file adds what you need to change the code safely.

## Processes and windows

- **Main process** (`src/main`): owns the databases, the media files, the monitors and the live state.
- **Control window** (`src/renderer/index.html`): the operator's screen. It sends changes to the main process.
- **Output windows** (`src/renderer/output.html`): Audience, Stage and the "Identify monitors" flash. The role comes from the URL. They receive the whole live state after each change and only draw it.
- **Preload** (`src/preload`): the only bridge between them. Channel names are in `src/shared/ipc.ts`, `src/shared/bible/ipc.ts` and `src/shared/deck-ipc.ts`.

`src/main/index.ts` accepts changes only from the control window (`fromOperator`, and the `write` helper around `ipcMain.handle`). Input is checked in the main process before it is stored.

`OutputManager` (`outputs.ts`) opens each output frameless and fullscreen on its assigned monitor. Assignments are saved. `displays.ts` finds a monitor again by name if Windows gives it a new id. Outputs reopen when a TV comes back. One monitor cannot hold both outputs, and an output cannot cover the control window's monitor.

Local pictures, videos and audio are served through the `media://` protocol, which supports byte ranges so that videos loop and seek. The content security policy in both HTML files allows only the app itself and `media:`.

## Slides

- Songs are stored as sections with chords inline in ChordPro style (`[G]Amazing [C]grace`). Slides are generated from the sections and the chosen arrangement (`src/shared/slides.ts`). They are never stored.
- A blank line in a section starts a new slide. Otherwise a slide holds up to 4 lines for songs by default, and 6 for plain text slides.
- The audience renderer strips chords (`stripChords`). `ChordLine.tsx` draws them above the syllable on the Stage.
- `useFitText` shrinks text to fit its box.
- A `Slide` may carry `scripture` (Bible, up to three translations) or `canvas` (custom slide) instead of plain lines.
- Custom slides place text and pictures in pixels on a 1920×1080 canvas (`src/shared/deck.ts`).

## Data on disk

Everything is in `%APPDATA%\Vespers`:

| Item | Holds |
| --- | --- |
| `library.sqlite` | songs, arrangements, services, usage, themes, media list, slides library, songbooks, settings |
| `bibles.sqlite` | imported Bible translations, with accent-insensitive full-text search (FTS5), keyed by OSIS book codes |
| `media/` | copies of background pictures and videos, slide pictures and audio |

### library.sqlite migrations

`user_version` counts how many have run.

| No. | Adds |
| --- | --- |
| 1 | `folders`, `songs`, `song_sections`, `arrangements`, `settings` |
| 2 | `songs.style` (JSON look), `arrangements.sort_order` |
| 3 | `services` (items as JSON) |
| 4 | `song_usage` (one row per use), `themes` |
| 5 | `media` |
| 6 | `slide_folders`, `slide_items` (decks as JSON, and audio) |
| 7 | `songbooks` (one row per edition: code, name, series, edition), `songbook_entries` (book, number, song, review note) |

The next migration is number 8. `song_sections.secondary_body` exists for a second language line, but no feature uses it yet as of migration 7.

### Things that are easy to miss

- **Service items** refer to library songs, decks and audio by id, so later edits show up. Bible passages are stored as they looked when added.
- A **`.vservice` file** contains the order and its songs, but not decks or audio from the Slides library.
- **Applying a theme copies** its look into the song. Editing the theme later does not change the song.
- **Song usage**: going live with the same song again within 4 hours counts as one use.
- **Songbook songs have ids derived from book and number** (`stableId`), so every computer that imports the same book gives a song the same id.
- Media of kind `asset` belongs to slides and is hidden from the backgrounds library. A file is deleted only when nothing uses it any more.
- The look settings (logo screen, fades, reference position, quick messages) travel to the outputs inside the live state.

## Limits

| What | Limit |
| --- | --- |
| Items in a service | 500 |
| Slides in a deck / elements on a slide | 500 / 80 |
| Bible chapters in one From/To range | 10 |
| Bible translations side by side | 3 |
| Picture / video / audio file | 40 MB / 4 GB / 1 GB |
| PowerPoint / Bible file | 500 MB / 200 MB |
| Songbook zip / one song file | 200 MB / 2 MB |

## Songbook packs

**Import songbook…** reads a folder or a zip of ChordPro files, one song per file:

```
{title: Song title}
{key: D}
{meta: songbook DN5}
{meta: number 113}

{start_of_verse}
[D]First line of the [G]verse
{end_of_verse}

{start_of_chorus}
[A]The refrain, written once
{end_of_chorus}
```

- Put every directive on a line of its own. `parseChordPro` does not recognise a directive inside a lyric line and would show it as lyrics.
- Write the refrain once, as one chorus. The importer's arrangement repeats it after every verse.
- `review-<BOOK>.txt` files with lines such as `GYE 74: check the book` attach a note and a **Check** badge to a song.
- Known books are listed in `KNOWN_SONGBOOKS` (`src/shared/songbooks.ts`): GYE and DN1 to DN5. An unknown code still imports, with the code as its name. Hit hangjai (UHH, printed as HH) is not in the list yet.

## Tests

`npm test` runs 174 tests in 15 files (December 2026). They cover parsing, imports, databases, search, slide building and validation. There is no automated test of the running windows. Earlier work was checked by driving the built app with Playwright under Electron.
