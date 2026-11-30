import type { FillerCategory, FillerTermCount } from "./types";

interface FillerDefinition {
  term: string;
  category: FillerCategory;
  variants: string[];
  weakVariants?: string[];
  severity: number;
  fuzzy?: boolean;
}

export interface FillerHit {
  term: string;
  matched: string;
  category: FillerCategory;
  index: number;
  severity: number;
  weak?: boolean;
}

/**
 * English and Banglish fillers. The speech recogniser runs an English model,
 * so Bangla words arrive as phonetic spellings; variants cover those spellings.
 */
const DEFINITIONS: FillerDefinition[] = [
  { term: "um", category: "english", variants: ["um", "umm", "ummm"], severity: 45 },
  { term: "uh", category: "english", variants: ["uh", "uhh", "uhhh"], severity: 45 },
  { term: "erm", category: "english", variants: ["erm", "ermm"], severity: 45 },
  { term: "er", category: "english", variants: ["er"], severity: 40 },
  { term: "hmm", category: "english", variants: ["hmm", "hm", "hmmm"], severity: 40 },
  { term: "yeah", category: "english", variants: ["yeah"], severity: 35 },
  { term: "like", category: "english", variants: ["like"], severity: 35 },
  { term: "actually", category: "english", variants: ["actually"], severity: 35 },
  { term: "basically", category: "english", variants: ["basically"], severity: 40 },
  { term: "literally", category: "english", variants: ["literally"], severity: 40 },
  { term: "you know", category: "english", variants: ["you know"], severity: 45 },
  { term: "i mean", category: "english", variants: ["i mean"], severity: 45 },
  { term: "sort of", category: "english", variants: ["sort of"], severity: 40 },
  { term: "kind of", category: "english", variants: ["kind of"], severity: 40 },
  {
    term: "mane",
    category: "banglish",
    variants: ["mane", "manay", "maane", "maine", "mane'", "maaney", "মানে", "মাইনা"],
    weakVariants: ["money", "man", "main", "many"],
    severity: 55,
  },
  {
    term: "ashole",
    category: "banglish",
    variants: ["ashole", "asole", "ashol", "asholay", "asholee", "asholey", "আসলে", "আসলি"],
    severity: 55,
  },
  {
    term: "aita",
    category: "banglish",
    variants: ["aita", "ai ta", "eita", "eta", "ei ta", "ada", "এইটা", "এটা", "ঐটা"],
    weakVariants: ["i take", "a ta", "eater"],
    severity: 55,
  },
];

export const FILLERS = DEFINITIONS.map((definition) => definition.term);

const BANGLA_LABELS: Record<string, string> = {
  mane: "মানে",
  ashole: "আসলে",
  aita: "এইটা",
};

export function banglaLabel(term: string): string {
  return BANGLA_LABELS[term] ?? "";
}

const FUZZY_STOPLIST = new Set(["ashore", "maine", "many", "money"]);

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function normalizeSpeech(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}'\s]/gu, " ")
    .replace(/'/g, "")
    .replace(/(.)\1{2,}/gu, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

const BENGALI = /[\u0980-\u09ff]/;

/** Show recognised Bangla filler words in Bangla script in the transcript. */
export function localizeBanglish(value: string): string {
  const weakMatches = new Map<string, Set<string>>();
  for (const hit of findFillers(value)) {
    if (!hit.weak || hit.category !== "banglish") continue;
    const set = weakMatches.get(hit.term) ?? new Set<string>();
    set.add(hit.matched);
    weakMatches.set(hit.term, set);
  }

  let output = value;
  for (const definition of DEFINITIONS) {
    const label = BANGLA_LABELS[definition.term];
    if (!label) continue;
    for (const variant of definition.variants) {
      if (BENGALI.test(variant)) {
        output = output.split(variant).join(label);
        continue;
      }
      const normalized = normalizeSpeech(variant);
      if (!normalized) continue;
      output = output.replace(new RegExp(`\\b${escapeRegExp(variant)}\\b`, "gi"), label);
    }
    for (const matched of weakMatches.get(definition.term) ?? []) {
      output = output.replace(new RegExp(`\\b${escapeRegExp(matched)}\\b`, "gi"), label);
    }
  }
  return output;
}

function editDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 1) return 2;
  const rows = Array.from({ length: a.length + 1 }, (_, row) => [row]);
  for (let column = 1; column <= b.length; column += 1) rows[0][column] = column;
  for (let row = 1; row <= a.length; row += 1) {
    for (let column = 1; column <= b.length; column += 1) {
      const cost = a[row - 1] === b[column - 1] ? 0 : 1;
      rows[row][column] = Math.min(
        rows[row - 1][column] + 1,
        rows[row][column - 1] + 1,
        rows[row - 1][column - 1] + cost,
      );
    }
  }
  return rows[a.length][b.length];
}

export function findFillers(value: string): FillerHit[] {
  const text = normalizeSpeech(value);
  if (!text) return [];

  type Candidate = FillerHit & { length: number; weak?: boolean };
  const strong: Candidate[] = [];
  const weak: Candidate[] = [];

  const collect = (
    definition: FillerDefinition,
    variants: string[],
    target: Candidate[],
    weakFlag: boolean,
  ) => {
    for (const variant of variants) {
      const normalized = normalizeSpeech(variant);
      if (!normalized) continue;
      if (BENGALI.test(normalized)) {
        let from = 0;
        let index = text.indexOf(normalized, from);
        while (index !== -1) {
          target.push({
            term: definition.term,
            matched: variant,
            category: definition.category,
            index,
            severity: definition.severity,
            length: normalized.length,
            weak: weakFlag,
          });
          from = index + normalized.length;
          index = text.indexOf(normalized, from);
        }
        continue;
      }
      const pattern = new RegExp(`\\b${escapeRegExp(normalized)}\\b`, "g");
      let match = pattern.exec(text);
      while (match) {
        target.push({
          term: definition.term,
          matched: match[0],
          category: definition.category,
          index: match.index,
          severity: definition.severity,
          length: match[0].length,
          weak: weakFlag,
        });
        match = pattern.exec(text);
      }
    }
  };

  for (const definition of DEFINITIONS) {
    collect(definition, definition.variants, strong, false);
    collect(definition, definition.weakVariants ?? [], weak, true);

    if (!definition.fuzzy) continue;
    const fuzzyTargets = definition.variants
      .map(normalizeSpeech)
      .filter((variant) => variant.length >= 6 && !variant.includes(" ") && !BENGALI.test(variant));
    if (fuzzyTargets.length === 0) continue;
    const tokenPattern = /\b[a-z]{5,}\b/g;
    let token = tokenPattern.exec(text);
    while (token) {
      const word = token[0];
      if (!FUZZY_STOPLIST.has(word) && fuzzyTargets.some((target) => editDistance(word, target) <= 1)) {
        strong.push({
          term: definition.term,
          matched: word,
          category: definition.category,
          index: token.index,
          severity: definition.severity,
          length: word.length,
        });
      }
      token = tokenPattern.exec(text);
    }
  }

  const weakBanglish = weak.filter((hit) => hit.category === "banglish").length;
  const words = text.split(" ").filter(Boolean).length;
  const repeatedWeak = new Set(weak.map((hit) => hit.matched)).size < weakBanglish;
  const promoteWeak =
    weakBanglish >= 2 && (weakBanglish / Math.max(1, words) > 0.5 || repeatedWeak);
  const candidates = promoteWeak ? [...strong, ...weak] : strong;

  candidates.sort(
    (a, b) =>
      b.length - a.length ||
      Number(Boolean(b.weak)) - Number(Boolean(a.weak)) ||
      a.index - b.index,
  );
  const spans: Array<{ start: number; end: number }> = [];
  const hits: FillerHit[] = [];
  for (const candidate of candidates) {
    const start = candidate.index;
    const end = candidate.index + candidate.length;
    if (spans.some((span) => start < span.end && end > span.start)) continue;
    spans.push({ start, end });
    hits.push({
      term: candidate.term,
      matched: candidate.matched,
      category: candidate.category,
      index: candidate.index,
      severity: candidate.severity,
      weak: candidate.weak,
    });
  }
  return hits.sort((a, b) => a.index - b.index);
}

export function countFillers(values: string | string[]): {
  english: number;
  banglish: number;
  total: number;
  terms: FillerTermCount[];
} {
  const texts = Array.isArray(values) ? values : [values];
  const counts = new Map<string, FillerTermCount>();
  let english = 0;
  let banglish = 0;
  for (const text of texts) {
    for (const hit of findFillers(text)) {
      if (hit.category === "banglish") banglish += 1;
      else english += 1;
      const key = `${hit.category}:${hit.term}`;
      const entry = counts.get(key);
      if (entry) entry.count += 1;
      else {
        counts.set(key, {
          term: hit.term,
          matched: hit.matched,
          category: hit.category,
          count: 1,
        });
      }
    }
  }
  return {
    english,
    banglish,
    total: english + banglish,
    terms: [...counts.values()].sort((a, b) => b.count - a.count),
  };
}

/**
 * English ASR can hide a Banglish word in a lower-ranked alternative.
 * Pick the alternative with the most Banglish hits, but keep the top text when tied.
 */
export function pickFillerText(text: string, alternatives: string[] = []): string {
  const options = [text, ...alternatives].filter(
    (value, index, list) => value.trim() && list.indexOf(value) === index,
  );
  if (options.length <= 1) return text;
  let best = text;
  let bestHits = findFillers(text).filter((hit) => hit.category === "banglish").length;
  for (const option of options.slice(1)) {
    const hits = findFillers(option).filter((hit) => hit.category === "banglish").length;
    if (hits > bestHits) {
      best = option;
      bestHits = hits;
    }
  }
  return best;
}
