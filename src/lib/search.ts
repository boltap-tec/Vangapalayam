/**
 * Search that understands Tamil names typed in English (and English names
 * typed in Tamil). "murugan", "muruhan" and "முருகன்" all find each other.
 *
 * How: both the name and the query are turned into a rough sound key —
 * Tamil letters are spelled out in English, then spelling differences that
 * people make when writing Tamil names in English are evened out
 * (th/t/d, k/g, s/ch/sh/j, zh/l/ll, p/b, aa/a, ee/i …) and vowels dropped.
 */

const CONSONANTS: Record<string, string> = {
  "க": "k", "ங": "n", "ச": "s", "ஞ": "n", "ட": "t", "ண": "n", "த": "t", "ந": "n",
  "ப": "p", "ம": "m", "ய": "y", "ர": "r", "ல": "l", "வ": "v", "ழ": "l", "ள": "l",
  "ற": "r", "ன": "n", "ஜ": "j", "ஷ": "sh", "ஸ": "s", "ஹ": "h",
};
const VOWELS: Record<string, string> = {
  "அ": "a", "ஆ": "aa", "இ": "i", "ஈ": "ii", "உ": "u", "ஊ": "uu", "எ": "e", "ஏ": "ee",
  "ஐ": "ai", "ஒ": "o", "ஓ": "oo", "ஔ": "au",
};
const SIGNS: Record<string, string> = {
  "ா": "aa", "ி": "i", "ீ": "ii", "ு": "u", "ூ": "uu", "ெ": "e", "ே": "ee", "ை": "ai",
  "ொ": "o", "ோ": "oo", "ௌ": "au", "்": "",
};

/** Spell Tamil letters out in English; other characters pass through. */
export function latinize(text: string): string {
  let out = "";
  const chars = [...text];
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (CONSONANTS[c] !== undefined) {
      const next = chars[i + 1];
      if (next !== undefined && SIGNS[next] !== undefined) {
        out += CONSONANTS[c] + SIGNS[next];
        i++;
      } else out += CONSONANTS[c] + "a";
    } else if (VOWELS[c] !== undefined) out += VOWELS[c];
    else if (SIGNS[c] !== undefined) out += SIGNS[c];
    else if (c === "ஃ") out += "h";
    else out += c;
  }
  return out;
}

/** Rough sound key: consonant skeleton with common spelling variants merged. */
export function soundKey(text: string): string {
  return latinize(text)
    .toLowerCase()
    .replace(/[^a-z]/g, "")
    .replace(/([aeiou])h(?=[aeiou])/g, "$1k") // Mohan = மோகன், Muruhan = Murugan
    .replace(/zh|sh|ch|th|dh|ph|bh|kh|gh|jh/g, (d) => ({ zh: "l", sh: "s", ch: "s", th: "t", dh: "t", ph: "p", bh: "p", kh: "k", gh: "k", jh: "s" })[d]!)
    .replace(/[gcq]/g, "k")
    .replace(/d/g, "t")
    .replace(/[bf]/g, "p")
    .replace(/[jz]/g, "s")
    .replace(/w/g, "v")
    .replace(/x/g, "ks")
    .replace(/ts/g, "ks") // லட்சுமி = Lakshmi
    .replace(/[aeiouyh]/g, "")
    .replace(/(.)\1+/g, "$1");
}

const cache = new Map<string, string>();
function cachedKey(text: string) {
  let k = cache.get(text);
  if (k === undefined) {
    k = soundKey(text);
    if (cache.size > 20000) cache.clear();
    cache.set(text, k);
  }
  return k;
}

const wordCache = new Map<string, string[]>();
function wordKeys(text: string) {
  let k = wordCache.get(text);
  if (k === undefined) {
    k = text.split(/[\s.,\-_/]+/).map(soundKey).filter(Boolean);
    if (wordCache.size > 20000) wordCache.clear();
    wordCache.set(text, k);
  }
  return k;
}

/**
 * Prepare a query once, then test many texts with it.
 * Matches plain text (case-insensitive) or, for names, by sound.
 */
export function makeMatcher(query: string) {
  const s = query.trim().toLowerCase();
  const key = soundKey(s);
  const bySound = key.length >= 1;
  // Short sound keys ("ram" → rm) would hit the middle of many names
  // (சுப்பிரமணி), so those only match the start of a word.
  const anywhere = key.length >= 3;
  return (...texts: (string | null | undefined)[]) => {
    if (!s) return true;
    for (const t of texts) {
      if (!t) continue;
      if (t.toLowerCase().includes(s)) return true;
      if (!bySound) continue;
      if (anywhere ? cachedKey(t).includes(key) : wordKeys(t).some((w) => (key.length === 1 ? w === key : w.startsWith(key)))) return true;
    }
    return false;
  };
}
