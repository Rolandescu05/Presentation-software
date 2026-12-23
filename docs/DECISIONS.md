# Decisions

What was decided, why, and what was turned down. Add new decisions at the end of the matching section.

## Technology

| Decision | Why |
| --- | --- |
| Electron, not Tauri | The browser engine is fixed with each version of the app, so output does not change when Windows updates. Its multi-monitor fullscreen windows are better proven. Tauri would give a smaller installer and stays an option. |
| React, TypeScript, Vite, SQLite | Common, well-documented tools. SQLite is one local file, needs no server and works offline. |
| Written from zero, not a fork of OpenLP | Full control over design and structure. OpenLP is a reference for workflow, ProPresenter for the category. |
| No code from FreeShow or ProPresenter | FreeShow is GPL and ProPresenter is closed source. Ideas only. |
| Bibles in their own database file | Large reference data that can be imported again stays out of the song library and its backups. |
| Chords as ChordPro inside the lyrics | One source for Audience and Stage. It is an open standard, and transposing works on it. Chord letters only, no sheet music. |

## Outputs

- Audience and Stage are separate windows, even while all TVs share one signal, so the back TV can switch to Stage as soon as it has its own cable.
- Audience slides show only the lyrics. An earlier footer with the song title was removed on request.
- On the Stage, "Next:" is large and gold, and the clock stays in the corner.
- **Clear background (F3) stays.** It looked like a duplicate of Black, but Black hides the lyrics too, while Clear background keeps them.
- The countdown stays, although it may be used rarely.

## Interface

- Right-click is the main way to edit songs.
- The Service panel is on the **right** of every tab except Settings. The Library is in Songs, not in Present.
- Bible: choose Book, From and To, as in OpenLP. The grid of numbered verse squares and the Old/New Testament book list were removed. There is a large **Add to service** button.
- Slides: the library starts empty. The app never creates folders for the user. It offers a New folder button and a search by folder or file name.
- Song search ignores accents and can look in titles, lyrics or both.
- Themes copy their look into a song. Linking songs to a theme was offered and not asked for.

## Content and copyright

- No Bible text is bundled. Users import translations they may use. Check the licence of any text before bundling it.
- Songbooks are not in the repository or the installer, because the repository is public. They are imported from a folder or zip.

## Songbooks

- Numbers live in their own tables. Titles such as "UHH-001-Title" were turned down, because one song can be in several books and each Dicsérem Neved edition has its own numbers.
- A refrain is always **one chorus section**, repeated by the arrangement.
- Chord names stay as printed (H, B for B flat, lowercase minors).
- Importing a book again does not touch existing songs unless the user ticks **Replace the words and chords of songs already imported**.

## Sync (planned, not built)

Syncing songs, services and settings between computers is a firm requirement, left for later on purpose. The points below are the proposed design. Only the need for a local database plus a shared one is settled.

- Offline first: every computer keeps its own SQLite library and works without internet. A central server with logins exchanges changes in the background.
- Server candidates: Supabase (hosted), PocketBase (self-hosted) or the project's own hosting. Not chosen yet.
- When two people change the same song, keep both versions and ask.
- Decide per setting whether it belongs to a person or to a computer. Monitor assignments belong to the computer.
- **Never** sync the SQLite file through Google Drive, OneDrive or similar. It can be corrupted, and changes do not arrive in real time.
- `song_usage` is a log with one row per use, and songbook songs have the same id everywhere. Both choices were made so that libraries can be merged.
