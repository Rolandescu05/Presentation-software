# Vespers: church presentation app

Desktop app (Electron, React, TypeScript, SQLite) for running worship services on Windows 11: songs with chords, Bible passages, custom slides, audio and a service plan. One control window drives an **Audience** output (lyrics only) and a **Stage** output (lyrics with chords, next slide, clock, messages). "Vespers" is a placeholder name.

Read next, when the task needs it:

- `README.md`: every feature as the user sees it, setup on Windows, shortcuts, import formats, code layout.
- `docs/ARCHITECTURE.md`: how the code works, database tables, limits, where to add things.
- `docs/DECISIONS.md`: what was decided and why, and what was turned down. Check it before proposing a redesign.
- `docs/ROADMAP.md`: what is done, known problems, what is untested, what comes next.

## Commands

```
npm install          # also downloads Electron (postinstall)
npm run dev          # run the app with live reload
npm test             # vitest
npm run typecheck    # both tsconfigs
npm run build        # typecheck + build into out/
npm run dist:win     # Windows installer into dist/ (run on Windows)
```

Node 22 or newer. `better-sqlite3` ships prebuilt binaries, so no compiler is needed.
Before opening a pull request, run `npm run typecheck` and `npm test`, and try the changed feature in the running app when you can.

## Rules

- **This repository is public.** Never commit song lyrics or songbook files, PDFs, Bible texts, databases (`*.sqlite`), recordings, passwords, server addresses, or names of private people. Songs and Bibles are imported by each user. The only bundled songs are the two original demo songs and Amazing Grace.
- Start work from `main` and open pull requests against `main`. Branches named `claude/project-thread-*` are old, merged work.
- **Never edit a migration that has shipped.** Add a new one at the end of `src/main/db/migrations.ts` (the last is 7). `bibles.sqlite` has its own migrations in `src/main/bible/database.ts`.
- The main process owns the live state (`src/main/live.ts`). Output windows only draw what they receive.
- Every surface (thumbnails, Preview, Live, outputs) uses the same 1920×1080 slide renderer. Do not make a second one.
- Audience slides show the lyrics only: no footer, title, copyright line or chords.
- Only the control window may change anything over IPC. Use the `fromOperator` check and the `write` helper, and validate input in the main process with the `clean*` functions.
- New shared data needs stable ids and rows that can be merged, because syncing between computers is planned.
- Ideas may come from other presentation apps, code may not. FreeShow is GPL and ProPresenter is closed source.
- Slide text, search and imports must handle Hungarian and Romanian letters (ő ű ă â î ș ț). Search ignores accents (`src/shared/search.ts`).

## Interface style

- English interface; calm, dark, compact and elegant. Easy to use in a dark room.
- Gold (`--live`) means live and nothing else. Silver (`--preview`) means preview.
- Use the tokens in `src/renderer/src/styles/tokens.css` and the shared controls in `controls.css`: 13px body text, 28px controls, 4px spacing grid.
- Icons come from Lucide through the `Icon` component. Section colours come from `src/shared/sections.ts`.
- Right-click is the main way to act on songs, folders and service items.
- The Service panel is on the right of every tab except Settings.

## Keep the docs true

When a change adds a feature, a table, a decision or a known problem, update `README.md` and the matching file in `docs/` in the same pull request.
