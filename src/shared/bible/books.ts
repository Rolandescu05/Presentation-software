/**
 * The books of the Bible, keyed by OSIS code, with names in the languages the
 * church uses. OSIS codes are the common key: every imported translation maps
 * its books onto them, so Hungarian, Romanian and English texts line up.
 *
 * Each language string is "Display name|Short name|alias|alias…". Aliases are
 * matched without accents, case, spaces or dots, so "1 Móz.", "1móz" and
 * "1Moz" are the same.
 */

export type Testament = 'ot' | 'nt' | 'dc'

/** Languages with built-in book names. Others fall back to English names or the translation's own. */
export const BOOK_NAME_LANGUAGES = ['hu', 'ro', 'en'] as const
export type BookNameLanguage = (typeof BOOK_NAME_LANGUAGES)[number]

export interface BookName {
  name: string
  short: string
  aliases: string[]
}

export interface BookInfo {
  osis: string
  /** USFM / Paratext book code, e.g. GEN, 1CO. */
  usfm: string
  /** Canonical order, 1 = Genesis. */
  order: number
  testament: Testament
  names: Record<BookNameLanguage, BookName>
}

function names(spec: string): BookName {
  const [name, short, ...aliases] = spec.split('|')
  return { name, short: short ?? name, aliases }
}

const table: [string, string, Testament, string, string, string][] = [
  // osis, usfm, testament, English, Hungarian, Romanian
  ['Gen', 'GEN', 'ot', 'Genesis|Gen|Gn|Ge', '1Mózes|1Móz|Mózes első könyve|1 Mózes|Teremtés|Ter', 'Geneza|Gen|Genesa|Facerea|Fac'],
  ['Exod', 'EXO', 'ot', 'Exodus|Exod|Ex|Exo', '2Mózes|2Móz|Mózes második könyve|Kivonulás|Kiv', 'Exodul|Exod|Ex|Ieșirea|Ieș'],
  ['Lev', 'LEV', 'ot', 'Leviticus|Lev|Lv', '3Mózes|3Móz|Mózes harmadik könyve|Leviták', 'Leviticul|Lev|Levitic'],
  ['Num', 'NUM', 'ot', 'Numbers|Num|Nm|Nu', '4Mózes|4Móz|Mózes negyedik könyve|Számok|Szám', 'Numeri|Num|Numerii'],
  ['Deut', 'DEU', 'ot', 'Deuteronomy|Deut|Dt|Deu', '5Mózes|5Móz|Mózes ötödik könyve|Második törvénykönyv|MTörv', 'Deuteronomul|Deut|Deuteronom|Dt'],
  ['Josh', 'JOS', 'ot', 'Joshua|Josh|Jos|Jsh', 'Józsué|Józs', 'Iosua|Ios'],
  ['Judg', 'JDG', 'ot', 'Judges|Judg|Jdg|Jgs', 'Bírák|Bír|Birák könyve', 'Judecători|Jud|Judec'],
  ['Ruth', 'RUT', 'ot', 'Ruth|Ruth|Ru', 'Ruth|Ruth|Rut', 'Rut|Rut'],
  ['1Sam', '1SA', 'ot', '1 Samuel|1Sam|1Sa|1Sm', '1Sámuel|1Sám|Sámuel első könyve', '1 Samuel|1Sam|1Sa'],
  ['2Sam', '2SA', 'ot', '2 Samuel|2Sam|2Sa|2Sm', '2Sámuel|2Sám|Sámuel második könyve', '2 Samuel|2Sam|2Sa'],
  ['1Kgs', '1KI', 'ot', '1 Kings|1Kgs|1Ki|1Kin', '1Királyok|1Kir|Királyok első könyve', '1 Împărați|1Împ|1 Împăraţi'],
  ['2Kgs', '2KI', 'ot', '2 Kings|2Kgs|2Ki|2Kin', '2Királyok|2Kir|Királyok második könyve', '2 Împărați|2Împ|2 Împăraţi'],
  ['1Chr', '1CH', 'ot', '1 Chronicles|1Chr|1Ch|1Chron', '1Krónika|1Krón|1Krónikák|Krónikák első könyve', '1 Cronici|1Cron'],
  ['2Chr', '2CH', 'ot', '2 Chronicles|2Chr|2Ch|2Chron', '2Krónika|2Krón|2Krónikák|Krónikák második könyve', '2 Cronici|2Cron'],
  ['Ezra', 'EZR', 'ot', 'Ezra|Ezra|Ezr', 'Ezsdrás|Ezsd', 'Ezra|Ezra'],
  ['Neh', 'NEH', 'ot', 'Nehemiah|Neh|Ne', 'Nehémiás|Neh', 'Neemia|Neem'],
  ['Esth', 'EST', 'ot', 'Esther|Esth|Es', 'Eszter|Eszt', 'Estera|Est'],
  ['Job', 'JOB', 'ot', 'Job|Job|Jb', 'Jób|Jób', 'Iov|Iov'],
  ['Ps', 'PSA', 'ot', 'Psalms|Ps|Psalm|Psa|Pss', 'Zsoltárok|Zsolt|Zsoltár|Zsoltárok könyve', 'Psalmii|Ps|Psalmi|Psalm|Psalmul'],
  ['Prov', 'PRO', 'ot', 'Proverbs|Prov|Pr|Prv', 'Példabeszédek|Péld', 'Proverbe|Prov|Pilde'],
  ['Eccl', 'ECC', 'ot', 'Ecclesiastes|Eccl|Ecc|Qoh', 'Prédikátor|Préd|Prédikátor könyve', 'Eclesiastul|Ecl|Ecleziastul'],
  ['Song', 'SNG', 'ot', 'Song of Songs|Song|Song of Solomon|Canticles|Sg', 'Énekek éneke|Énekek|Én', 'Cântarea cântărilor|Cânt|Cântarea'],
  ['Isa', 'ISA', 'ot', 'Isaiah|Isa|Is', 'Ézsaiás|Ézs|Ésaiás|Ésa|Izajás|Iz', 'Isaia|Is'],
  ['Jer', 'JER', 'ot', 'Jeremiah|Jer|Je', 'Jeremiás|Jer', 'Ieremia|Ier'],
  ['Lam', 'LAM', 'ot', 'Lamentations|Lam|La', 'Jeremiás siralmai|JSir|Siral|Siralmak', 'Plângerile lui Ieremia|Plâng|Plângerile'],
  ['Ezek', 'EZK', 'ot', 'Ezekiel|Ezek|Eze|Ezk', 'Ezékiel|Ez|Ezék', 'Ezechiel|Ezec'],
  ['Dan', 'DAN', 'ot', 'Daniel|Dan|Dn|Da', 'Dániel|Dán', 'Daniel|Dan'],
  ['Hos', 'HOS', 'ot', 'Hosea|Hos|Ho', 'Hóseás|Hós', 'Osea|Os'],
  ['Joel', 'JOL', 'ot', 'Joel|Joel|Jl', 'Jóel|Jóel', 'Ioel|Ioel'],
  ['Amos', 'AMO', 'ot', 'Amos|Amos|Am', 'Ámósz|Ám|Ámos', 'Amos|Amos|Am'],
  ['Obad', 'OBA', 'ot', 'Obadiah|Obad|Ob', 'Abdiás|Abd', 'Obadia|Obad|Abdia'],
  ['Jonah', 'JON', 'ot', 'Jonah|Jonah|Jon|Jnh', 'Jónás|Jón', 'Iona|Iona'],
  ['Mic', 'MIC', 'ot', 'Micah|Mic', 'Mikeás|Mik', 'Mica|Mica|Miheia'],
  ['Nah', 'NAM', 'ot', 'Nahum|Nah|Na', 'Náhum|Náh', 'Naum|Naum'],
  ['Hab', 'HAB', 'ot', 'Habakkuk|Hab|Hb', 'Habakuk|Hab', 'Habacuc|Hab'],
  ['Zeph', 'ZEP', 'ot', 'Zephaniah|Zeph|Zep', 'Sofóniás|Sof', 'Țefania|Țef|Ţefania|Sofonie'],
  ['Hag', 'HAG', 'ot', 'Haggai|Hag|Hg', 'Aggeus|Agg', 'Hagai|Hag|Agheu'],
  ['Zech', 'ZEC', 'ot', 'Zechariah|Zech|Zec', 'Zakariás|Zak', 'Zaharia|Zah'],
  ['Mal', 'MAL', 'ot', 'Malachi|Mal|Ml', 'Malakiás|Mal', 'Maleahi|Mal'],
  ['Matt', 'MAT', 'nt', 'Matthew|Matt|Mt|Mat', 'Máté|Mt|Máté evangéliuma', 'Matei|Mat|Mt'],
  ['Mark', 'MRK', 'nt', 'Mark|Mark|Mk|Mrk', 'Márk|Mk|Márk evangéliuma', 'Marcu|Mc|Marc'],
  ['Luke', 'LUK', 'nt', 'Luke|Luke|Lk|Luk', 'Lukács|Lk|Lukács evangéliuma', 'Luca|Lc|Luc'],
  ['John', 'JHN', 'nt', 'John|John|Jn|Jhn', 'János|Jn|Ján|János evangéliuma', 'Ioan|In'],
  ['Acts', 'ACT', 'nt', 'Acts|Acts|Act|Ac', 'Apostolok cselekedetei|ApCsel|Csel', 'Faptele apostolilor|Fapte|Fap|Faptele'],
  ['Rom', 'ROM', 'nt', 'Romans|Rom|Ro|Rm', 'Róma|Róm|Rómaiak|Rómaiakhoz|Rómaiakhoz írt levél', 'Romani|Rom'],
  ['1Cor', '1CO', 'nt', '1 Corinthians|1Cor|1Co', '1Korinthus|1Kor|1Korinthusi|1Korinthusiakhoz|1Korintus', '1 Corinteni|1Cor'],
  ['2Cor', '2CO', 'nt', '2 Corinthians|2Cor|2Co', '2Korinthus|2Kor|2Korinthusi|2Korinthusiakhoz|2Korintus', '2 Corinteni|2Cor'],
  ['Gal', 'GAL', 'nt', 'Galatians|Gal|Ga', 'Galata|Gal|Galatákhoz', 'Galateni|Gal'],
  ['Eph', 'EPH', 'nt', 'Ephesians|Eph', 'Efézus|Ef|Eféz|Efézusiakhoz', 'Efeseni|Ef'],
  ['Phil', 'PHP', 'nt', 'Philippians|Phil|Php', 'Filippi|Fil|Filippiekhez', 'Filipeni|Filip|Fil'],
  ['Col', 'COL', 'nt', 'Colossians|Col', 'Kolossé|Kol|Kolosséiakhoz', 'Coloseni|Col'],
  ['1Thess', '1TH', 'nt', '1 Thessalonians|1Thess|1Th', '1Thesszalonika|1Thessz|1Thesszalonikaiakhoz|1Tesz', '1 Tesaloniceni|1Tes'],
  ['2Thess', '2TH', 'nt', '2 Thessalonians|2Thess|2Th', '2Thesszalonika|2Thessz|2Thesszalonikaiakhoz|2Tesz', '2 Tesaloniceni|2Tes'],
  ['1Tim', '1TI', 'nt', '1 Timothy|1Tim|1Ti', '1Timóteus|1Tim|1Timóteushoz', '1 Timotei|1Tim'],
  ['2Tim', '2TI', 'nt', '2 Timothy|2Tim|2Ti', '2Timóteus|2Tim|2Timóteushoz', '2 Timotei|2Tim'],
  ['Titus', 'TIT', 'nt', 'Titus|Titus|Tit', 'Titusz|Tit|Tituszhoz', 'Tit|Tit'],
  ['Phlm', 'PHM', 'nt', 'Philemon|Phlm|Philem|Phm', 'Filemon|Filem|Filemonhoz', 'Filimon|Filim'],
  ['Heb', 'HEB', 'nt', 'Hebrews|Heb', 'Zsidók|Zsid|Zsidókhoz', 'Evrei|Evr'],
  ['Jas', 'JAS', 'nt', 'James|Jas|Jm', 'Jakab|Jak|Jakab levele', 'Iacov|Iac'],
  ['1Pet', '1PE', 'nt', '1 Peter|1Pet|1Pe|1Pt', '1Péter|1Pt|1Pét|Péter első levele', '1 Petru|1Pet|1Pt'],
  ['2Pet', '2PE', 'nt', '2 Peter|2Pet|2Pe|2Pt', '2Péter|2Pt|2Pét|Péter második levele', '2 Petru|2Pet|2Pt'],
  ['1John', '1JN', 'nt', '1 John|1John|1Jn|1Jo', '1János|1Jn|1Ján|János első levele', '1 Ioan|1In'],
  ['2John', '2JN', 'nt', '2 John|2John|2Jn|2Jo', '2János|2Jn|2Ján|János második levele', '2 Ioan|2In'],
  ['3John', '3JN', 'nt', '3 John|3John|3Jn|3Jo', '3János|3Jn|3Ján|János harmadik levele', '3 Ioan|3In'],
  ['Jude', 'JUD', 'nt', 'Jude|Jude|Jud', 'Júdás|Júd|Júdás levele', 'Iuda|Iuda'],
  ['Rev', 'REV', 'nt', 'Revelation|Rev|Re|Rv|Apocalypse', 'Jelenések|Jel|Jelenések könyve', 'Apocalipsa|Apoc|Ap|Revelația'],
  // Deuterocanonical books, found in Catholic and Orthodox editions.
  ['Tob', 'TOB', 'dc', 'Tobit|Tob|Tb', 'Tóbiás|Tób|Tobit', 'Tobit|Tob'],
  ['Jdt', 'JDT', 'dc', 'Judith|Jdt|Jth', 'Judit|Judit', 'Iudita|Iudit'],
  ['Wis', 'WIS', 'dc', 'Wisdom|Wis|Wisdom of Solomon', 'Bölcsesség|Bölcs', 'Înțelepciunea lui Solomon|Înț|Înțelepciunea'],
  ['Sir', 'SIR', 'dc', 'Sirach|Sir|Ecclesiasticus', 'Sirák fia|Sir|Sirák', 'Înțelepciunea lui Isus Sirah|Sir|Sirah|Ecleziasticul'],
  ['Bar', 'BAR', 'dc', 'Baruch|Bar', 'Báruk|Bár', 'Baruh|Bar'],
  ['1Macc', '1MA', 'dc', '1 Maccabees|1Macc|1Mac', '1Makkabeusok|1Makk', '1 Macabei|1Mac'],
  ['2Macc', '2MA', 'dc', '2 Maccabees|2Macc|2Mac', '2Makkabeusok|2Makk', '2 Macabei|2Mac']
]

export const BOOKS: BookInfo[] = table.map(([osis, usfm, testament, en, hu, ro], i) => ({
  osis,
  usfm,
  order: i + 1,
  testament,
  names: { en: names(en), hu: names(hu), ro: names(ro) }
}))

export const BOOKS_BY_OSIS = new Map(BOOKS.map((b) => [b.osis, b]))
export const BOOKS_BY_USFM = new Map(BOOKS.map((b) => [b.usfm, b]))

/** Canonical position for sorting; unknown books go last. */
export function bookOrder(osis: string): number {
  return BOOKS_BY_OSIS.get(osis)?.order ?? 1000
}

/** The 66 Protestant books, which is how Zefania numbers books 1-66. */
export function bookByProtestantNumber(n: number): BookInfo | undefined {
  return n >= 1 && n <= 66 ? BOOKS[n - 1] : undefined
}

/**
 * Normalises a book name for matching: no accents, lower case, no spaces,
 * dots or apostrophes, and roman numeral prefixes as digits ("II. Kor" → "2kor").
 */
export function bookKey(text: string): string {
  const roman = text.trim().replace(/^(III|II|I)(?:\.\s*|\s+)/i, (_m, r: string) => String(r.length))
  return roman
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[\s.'’]+/g, '')
}

/** Short ISO 639-1 code from whatever a file says: "HUN", "hu-HU", "Hungarian", "magyar"… */
export function normaliseLanguage(value: string | null | undefined): string {
  const v = (value ?? '').trim().toLowerCase()
  if (!v) return ''
  const map: Record<string, string> = {
    hun: 'hu', hungarian: 'hu', magyar: 'hu',
    ron: 'ro', rum: 'ro', romanian: 'ro', romana: 'ro', 'română': 'ro', mol: 'ro',
    eng: 'en', english: 'en',
    deu: 'de', ger: 'de', german: 'de', deutsch: 'de',
    slk: 'sk', slo: 'sk', srp: 'sr', ukr: 'uk', rus: 'ru', spa: 'es', fra: 'fr', fre: 'fr', ita: 'it', pol: 'pl',
    rmy: 'rom', rom: 'rom'
  }
  if (map[v]) return map[v]
  const two = v.split(/[-_]/)[0]
  if (map[two]) return map[two]
  return two.length <= 3 ? two : v
}
