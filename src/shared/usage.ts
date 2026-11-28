/** Wording for when a song was last used, counted in calendar days on this computer's clock. */

const DAY = 24 * 60 * 60 * 1000

/** Whole calendar days from `then` to `now` in local time: 0 is today, 1 is yesterday. */
export function daysAgo(then: Date, now: Date): number {
  const start = (d: Date): number => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  return Math.max(0, Math.round((start(now) - start(then)) / DAY))
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

/** "today", "yesterday", "5 days ago", "3 weeks ago", "4 months ago", "2 years ago". */
export function agoText(iso: string, now = new Date()): string {
  const days = daysAgo(new Date(iso), now)
  if (days === 0) return 'today'
  if (days === 1) return 'yesterday'
  if (days < 14) return `${plural(days, 'day')} ago`
  if (days < 60) return `${plural(Math.floor(days / 7), 'week')} ago`
  if (days < 365) return `${plural(Math.floor(days / 30.44), 'month')} ago`
  return `${plural(Math.floor(days / 365.25), 'year')} ago`
}

/** Compact form for narrow lists: "today", "1d", "5d", "3w", "4mo", "2y". */
export function agoShort(iso: string, now = new Date()): string {
  const days = daysAgo(new Date(iso), now)
  if (days === 0) return 'today'
  if (days < 14) return `${days}d`
  if (days < 60) return `${Math.floor(days / 7)}w`
  if (days < 365) return `${Math.floor(days / 30.44)}mo`
  return `${Math.floor(days / 365.25)}y`
}

/** "Last used 3 weeks ago" or "Never used". */
export function lastUsedText(iso: string | null, now = new Date()): string {
  return iso ? `Last used ${agoText(iso, now)}` : 'Never used'
}

/** A long date for tooltips, e.g. "Sunday, 8 November 2026". */
export function longDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

/** How the library can be ordered. */
export type LibrarySort = 'folders' | 'recent' | 'longest'

export const LIBRARY_SORTS: { id: LibrarySort; label: string }[] = [
  { id: 'folders', label: 'By folder' },
  { id: 'recent', label: 'Recently used' },
  { id: 'longest', label: 'Not used lately' }
]

/**
 * Songs ordered by use. "recent" puts the latest first and never-used songs
 * last; "longest" puts never-used songs first, then the ones sung longest ago,
 * to help pick songs that were not sung recently.
 */
export function sortByUse<T extends { lastUsed: string | null }>(songs: T[], sort: 'recent' | 'longest'): T[] {
  const time = (s: T): number => (s.lastUsed ? Date.parse(s.lastUsed) : 0)
  const sign = sort === 'recent' ? -1 : 1
  // Array.sort is stable, so songs used at the same time (or never) keep their A-Z order.
  return [...songs].sort((a, b) => sign * (time(a) - time(b)))
}
