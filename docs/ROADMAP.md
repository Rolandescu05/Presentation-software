# Status and roadmap

Written on 23 December 2026. Version 0.1.0, pull requests 1 to 14 merged.

## Done

| Area | What works |
| --- | --- |
| Outputs | Audience and Stage windows, monitor assignment, reconnecting, test windows |
| Songs | Editor (lyrics, chords, arrangements, look, details), transposing, themes, folders, last used, import from 7 formats, export |
| Songbooks | Import from folder or zip, numbers per edition, search by number, review notes |
| Bible | Import (Zefania, OSIS, USFM, OpenSong), references in three languages, search, up to three translations, long verses split |
| Service | Panel on every tab, drag and drop, undo, save and open, `.vservice` files |
| Live | Clear buttons, logo, black, backgrounds with looping videos, fades, countdown, sermon timer, stage messages |
| Slides | Folders, editor, PowerPoint import, audio player |

## Known problems

- **Long lines on the Stage** run off the screen. Likely cause, from reading the code and not yet reproduced: `ChordLine.tsx` turns the spaces inside a segment into non-breaking spaces, so a long stretch without a chord cannot wrap, and `useFitText` stops shrinking at 36px in `StageScreen.tsx`.
- ChordPro directives inside a lyric line (for example a "2nd time" comment) are shown as lyrics.
- `.vservice` files do not carry decks and audio.
- ProPresenter 7 and EasyWorship files cannot be read. OpenLP songs can be imported as OpenLyrics XML, but not straight from `songs.sqlite`.
- The installer is not signed, so Windows SmartScreen warns. There is no auto-update.
- Some Psalms and a few other passages are numbered differently between Bible traditions.
- Hit hangjai (UHH) is missing from `KNOWN_SONGBOOKS`.

## Never tested

- Fullscreen output on the real TVs.
- PowerPoint import "Exactly as in PowerPoint", which needs Windows with PowerPoint.
- The installer on a church computer.

## Likely next

The order is a suggestion, not a commitment.

1. Wrap long lines on the Stage, and handle directives inside lyric lines.
2. Read an OpenLP `songs.sqlite`: first to compare lyrics, then as an importer.
3. Import the remaining songbooks (DN1 to DN4 and UHH).
4. Sync between computers (see `DECISIONS.md`).

## Ideas, not started

- Chord View: a third output for musicians with larger chords and transpose buttons.
- Search everywhere with Ctrl+K. Jump to a section with a key (C, V1, B) while live.
- Shared editing by several people at once, shared service history, online service planning with logins.
- Phone remote, stage view on tablets, lower thirds and NDI output.
- Printed chord sheets and set lists, CCLI usage report.
- Automatic backups, recovery of the last live state after a crash.
- A second language line under each lyric line.
- Slides that advance by themselves for announcements.

## Open questions

- The app's final name. Change it before the church starts using the app, because the data folder is named after it (see "Renaming the app" in the README).
- The default Bible translations, and which licences exist.
- Whether the church computer has a second video port for the back TV.
- Which server or hosting to use for sync.
