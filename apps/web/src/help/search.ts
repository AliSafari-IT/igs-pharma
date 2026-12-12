/**
 * The Help Center's search, in the browser and on the server alike (the page works without
 * JavaScript: the form posts `?q=` and the server ranks the same way). No library, no network: the
 * index is the few dozen articles of one language.
 *
 * Matching forgives what people type: accents and case do not count ("debit" finds "débit"), a word
 * may be the start of another ("deliv" finds "delivery"), and one typo in a longer word is
 * forgiven ("pasword"). A match in the title weighs most, then the keywords, the summary, the
 * topic and the text; an article that holds every word typed goes before one that holds some.
 */

export interface HelpSearchDoc {
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  readonly category: string;
  readonly keywords: readonly string[];
  readonly body: string;
}

export interface HelpSearchHit {
  readonly slug: string;
  readonly score: number;
  /** A short piece of the text around the first word found, or the summary. */
  readonly snippet: string;
}

/** Lower case, no accents, letters and digits only. */
export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Words that tell nothing about what someone looks for, in the four languages. */
const STOP_WORDS = new Set(
  (
    "a an and are can do does for how i in is it me my of on or the to what when where why with you your " +
    "de het een en van ik is in op te wat hoe mijn je jij u uw voor met waar wanneer kan " +
    "le la les un une des du et est je mon ma mes en au aux pour que qui quoi comment ou vous votre vos sur avec " +
    "der die das ein eine und ist ich mein meine wie was wo wann fur mit von zu im auf sie ihr ihre"
  ).split(" "),
);

export function tokens(text: string): string[] {
  return normalize(text)
    .split(" ")
    .filter((w) => w.length > 0 && !STOP_WORDS.has(w));
}

/** Damerau–Levenshtein distance, stopping early above `max`. */
export function editDistance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const rows = a.length + 1;
  const cols = b.length + 1;
  const d: number[][] = Array.from({ length: rows }, (_, i) =>
    Array.from({ length: cols }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i < rows; i++) {
    let rowMin = Number.POSITIVE_INFINITY;
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const row = d[i] as number[];
      const prev = d[i - 1] as number[];
      let value = Math.min(
        (prev[j] as number) + 1,
        (row[j - 1] as number) + 1,
        (prev[j - 1] as number) + cost,
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        value = Math.min(value, ((d[i - 2] as number[])[j - 2] as number) + 1);
      }
      row[j] = value;
      rowMin = Math.min(rowMin, value);
    }
    if (rowMin > max) return max + 1;
  }
  return (d[a.length] as number[])[b.length] as number;
}

/**
 * How well one typed word matches one word of the text: 1 the same word, 0.8 the start of it (from
 * 2 letters), 0.6 one typo away (words of 4 letters and more; two typos from 8), else 0.
 */
export function wordMatch(query: string, word: string): number {
  if (query === word) return 1;
  if (query.length >= 2 && word.startsWith(query)) return 0.8;
  if (query.length >= 4) {
    const allowed = query.length >= 8 ? 2 : 1;
    // compare with the word's start too, so a typo in a prefix still counts ("delivr" ~ "deliver")
    const head = word.slice(0, query.length);
    if (editDistance(query, word, allowed) <= allowed) return 0.6;
    if (word.length > query.length && editDistance(query, head, 1) <= 1) return 0.5;
  }
  return 0;
}

interface IndexedDoc {
  readonly doc: HelpSearchDoc;
  readonly fields: readonly { readonly words: readonly string[]; readonly weight: number }[];
}

const WEIGHTS = { title: 10, keywords: 7, summary: 4, category: 3, body: 1 } as const;

export function buildIndex(docs: readonly HelpSearchDoc[]): readonly IndexedDoc[] {
  return docs.map((doc) => ({
    doc,
    fields: [
      { words: unique(tokens(doc.title)), weight: WEIGHTS.title },
      { words: unique(tokens(doc.keywords.join(" "))), weight: WEIGHTS.keywords },
      { words: unique(tokens(doc.summary)), weight: WEIGHTS.summary },
      { words: unique(tokens(doc.category)), weight: WEIGHTS.category },
      { words: unique(tokens(doc.body)), weight: WEIGHTS.body },
    ],
  }));
}

function unique(words: readonly string[]): string[] {
  return [...new Set(words)];
}

/** The best match of one typed word in a field. */
function bestIn(query: string, words: readonly string[]): number {
  let best = 0;
  for (const word of words) {
    const m = wordMatch(query, word);
    if (m > best) best = m;
    if (best === 1) break;
  }
  return best;
}

/** The ranked articles for `query`; empty under 2 letters. */
export function searchHelp(
  index: readonly IndexedDoc[],
  query: string,
  limit = 12,
): HelpSearchHit[] {
  const asked = tokens(query);
  if (normalize(query).replace(/ /g, "").length < 2 || asked.length === 0) return [];
  const phrase = normalize(query);
  const hits: (HelpSearchHit & { readonly found: number })[] = [];
  for (const { doc, fields } of index) {
    let score = 0;
    let found = 0;
    for (const word of asked) {
      let wordScore = 0;
      for (const field of fields) {
        const m = bestIn(word, field.words);
        if (m > 0) wordScore = Math.max(wordScore, m * field.weight) + m * field.weight * 0.15;
      }
      if (wordScore > 0) found += 1;
      score += wordScore;
    }
    if (found === 0) continue;
    // an article with every word typed goes first; the whole phrase in the title counts extra
    score *= found / asked.length;
    if (found === asked.length) score += 5;
    if (asked.length > 1 && normalize(doc.title).includes(phrase)) score += 15;
    hits.push({ slug: doc.slug, score, found, snippet: snippet(doc, asked) });
  }
  // every word found goes first, then the most words found, then the score
  return hits
    .sort((a, b) => b.found - a.found || b.score - a.score)
    .slice(0, limit)
    .map(({ found: _found, ...hit }) => hit);
}

/** About 140 characters of the body around the first typed word, or the summary. */
export function snippet(doc: HelpSearchDoc, asked: readonly string[]): string {
  const sentences = doc.body.split(/(?<=[.!?])\s+/);
  for (const sentence of sentences) {
    const words = tokens(sentence);
    if (asked.some((q) => words.some((w) => wordMatch(q, w) >= 0.8))) {
      return sentence.length > 160 ? `${sentence.slice(0, 157).trimEnd()}…` : sentence;
    }
  }
  return doc.summary;
}

/**
 * The parts of `text` that match a typed word, for highlighting: `[start, end)` ranges of the
 * original text, word by word.
 */
export function highlightRanges(text: string, query: string): [number, number][] {
  const asked = tokens(query);
  if (asked.length === 0) return [];
  const ranges: [number, number][] = [];
  const wordPattern = /[\p{L}\p{N}]+/gu;
  for (const match of text.matchAll(wordPattern)) {
    const word = normalize(match[0]);
    if (word.length === 0) continue;
    for (const q of asked) {
      const start = match.index ?? 0;
      if (word === q || (q.length >= 2 && word.startsWith(q))) {
        // highlight just the typed part of a longer word
        const length = word === q ? match[0].length : originalLength(match[0], q.length);
        ranges.push([start, start + length]);
        break;
      }
      if (q.length >= 4 && wordMatch(q, word) >= 0.6) {
        ranges.push([start, start + match[0].length]);
        break;
      }
    }
  }
  return ranges;
}

/** How many characters of `word` it takes to make `normalized` characters once normalized. */
function originalLength(word: string, normalized: number): number {
  let taken = 0;
  let length = 0;
  for (const char of word) {
    if (taken >= normalized) break;
    taken += normalize(char).length;
    length += char.length;
  }
  return length;
}
