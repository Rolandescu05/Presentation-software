# Vespers: church presentation app

Desktop app (Electron, React, TypeScript, SQLite) for running worship services on Windows 11: songs with chords, Bible passages, custom slides, audio and a service plan. One control window drives an **Audience** output (lyrics only) and a **Stage** output (lyrics with chords, next slide, clock, messages). "Vespers" is a placeholder name.

**At the start of every new chat**, read `docs/ROADMAP.md` and the newest three files in `docs/tasks/`. Together with this file they show where the project stands. Then read what the task touches:

- `README.md`: every feature as the user sees it, setup on Windows, shortcuts, import formats, code layout.
- `docs/ARCHITECTURE.md`: how the code works, database tables, limits, where to add things.
- `docs/DECISIONS.md`: what was decided and why, and what was turned down. Check it before proposing a redesign.
- `docs/tasks/`: one record per finished task, with how it works. Search it for the feature you are about to change.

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

## Finish every task by writing it down

A task is not done until its pull request also has:

1. A record in `docs/tasks/`, from the template in `docs/tasks/README.md`: what was asked, what changed, how it works in detail, decisions, tests, what is left open.
2. An updated `docs/ROADMAP.md`: move finished items, add new problems and ideas.
3. Updates to `README.md` for features people use, `docs/ARCHITECTURE.md` for tables, limits and structure, and `docs/DECISIONS.md` for decisions.

Keep this file short, because every chat loads all of it. Details go in `docs/`. If a chat ends before the task does, push the branch and write the state and the next step in the task record.
