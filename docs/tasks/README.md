# Task records

One file per finished task, so that a new chat can see what was done and how it works. Each task has its own file, which keeps parallel pull requests from clashing.

Name: `YYYY-MM-DD-short-name.md`, for example `2027-01-04-stage-line-wrapping.md`. Add it in the same pull request as the change. The records start after pull request 15; the descriptions of pull requests 1 to 14 on GitHub cover the earlier work.

Copy this template:

```
# Task title

Date and pull request:

## What was asked
The request in the owner's words, and any later changes to it.

## What changed
What the user sees and does differently.

## How it works
The files, functions, tables and data flow involved. Enough to change it later without reading everything.

## Decisions
What was chosen and why, and what was turned down.

## Tested
What was checked and how. What was not tested.

## Left open
Known problems and follow-up ideas.
```

This folder is public: no lyrics, names of private people, passwords or server addresses.
