/**
 * Text helpers shared by the groundedness and abstention evaluators: numeric-claim extraction with
 * normalisation, forbidden-claim matching and robust judge JSON parsing. Pure, no app imports.
 */

export type NumericClaim = {
  /** Text as written in the reply, e.g. "Rs. 5,000". */
  raw: string;
  /** Normalised numeric value as a string ("10000", "0.5") or "h:mm" for times. */
  value: string;
  /** "inr" | "%" | "month" | "year" | "day" | "week" | "hour" | "minute" | "km" | "time" | "" (bare). */
  unit: string;
  /** am/pm for times when written. */
  meridiem?: "am" | "pm";
};

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70,
  eighty: 80, ninety: 90,
};
const NUMBER_WORDS_RE = new RegExp(`\\b(${Object.keys(NUMBER_WORDS).join("|")})\\b`, "gi");

/** Source-side text ("six months" -> "6 months") so spelled-out KB figures can support digit claims. */
export function spellOutToDigits(text: string): string {
  return text.replace(NUMBER_WORDS_RE, (w) => String(NUMBER_WORDS[w.toLowerCase()]));
}

const TIME_RE = /(?<![\w:])(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\b\.?|(?<![\w:])(\d{1,2}):(\d{2})(?![\d:])/gi;
const NUM_RE = /(?<![\w])\d+(?:,\d+)*(?:\.\d+)?/g;
const UNIT_RE =
  /^(?:\s*-?\s*)(?:(?<pct>%|per\s?cent)|(?:(?:business|working|calendar)\s+)?(?:(?<month>months?)|(?<year>years?|yrs?)|(?<week>weeks?)|(?<day>days?)|(?<hour>hours?|hrs?)|(?<minute>minutes?|mins?))(?![a-z])|(?:(?<kilo>k)\s*)?(?<km>kms?|kilomet(?:re|er)s?)(?![a-z])|(?<mult>lakhs?|lacs?|crores?)(?![a-z])|(?<rupee>rupees?|inr)(?![a-z])|(?<rs>rs\.?)(?![a-z]))/i;
const CURRENCY_PREFIX_RE = /(?:₹|\brs\.?|\binr)\s*$/i;

function normNumber(s: string, mult = 1): string {
  const n = Number.parseFloat(s.replace(/,/g, "")) * mult;
  return Number.isFinite(n) ? String(n) : s;
}

/**
 * Extract numeric claims: currency amounts (₹/Rs/INR/rupees/lakh/crore), percentages, durations,
 * distances (km/kilometres), times (9 AM, 09:00) and bare numbers/years. Commas are stripped
 * ("10,000" == "10000"). Leading list markers ("1. ") are ignored.
 */
export function extractNumericClaims(text: string): NumericClaim[] {
  const claims: NumericClaim[] = [];

  let rest = text.replace(TIME_RE, (m, h1, m1, ap, h2, m2) => {
    const hour = String(Number(h1 ?? h2));
    const min = (m1 ?? m2 ?? "00").padStart(2, "0");
    const meridiem = ap ? (`${String(ap).toLowerCase()}m` as "am" | "pm") : undefined;
    claims.push({ raw: m.trim(), value: `${hour}:${min}`, unit: "time", meridiem });
    return " ".repeat(m.length);
  });

  rest = rest.replace(/\u00a0/g, " ");
  for (const m of rest.matchAll(NUM_RE)) {
    const start = m.index ?? 0;
    const num = m[0];
    const after = rest.slice(start + num.length, start + num.length + 24);
    const before = rest.slice(Math.max(0, start - 8), start);
    const lineStart = rest.slice(0, start).split("\n").pop() ?? "";
    if (lineStart.trim() === "" && /^[.)]\s/.test(after)) continue; // list marker

    const prefix = CURRENCY_PREFIX_RE.exec(before);
    const unitMatch = UNIT_RE.exec(after);
    const u = unitMatch?.groups ?? {};
    let unit = "";
    let mult = 1;
    if (u.pct) unit = "%";
    else if (u.month) unit = "month";
    else if (u.year) unit = "year";
    else if (u.week) unit = "week";
    else if (u.day) unit = "day";
    else if (u.hour) unit = "hour";
    else if (u.minute) unit = "minute";
    else if (u.km) {
      unit = "km";
      if (u.kilo) mult = 1000;
    } else if (u.mult) {
      unit = "inr";
      mult = /^cr/i.test(u.mult) ? 1e7 : 1e5;
    } else if (u.rupee || u.rs) unit = "inr";
    if (prefix) unit = "inr";

    const rawStart = prefix ? start - before.length + prefix.index : start;
    const rawEnd = start + num.length + (unitMatch && unit ? unitMatch[0].length : 0);
    claims.push({ raw: rest.slice(rawStart, rawEnd).trim(), value: normNumber(num, mult), unit });
  }
  return claims;
}

export type ClaimIndex = {
  byUnit: Set<string>;
  bare: Set<string>;
  anyValue: Set<string>;
  times: NumericClaim[];
};

/** Index the numbers of source texts (chunks, customer input, history) for support lookups. */
export function buildClaimIndex(sources: readonly string[]): ClaimIndex {
  const idx: ClaimIndex = { byUnit: new Set(), bare: new Set(), anyValue: new Set(), times: [] };
  for (const s of sources) {
    for (const c of extractNumericClaims(spellOutToDigits(s))) {
      if (c.unit === "time") {
        idx.times.push(c);
        continue;
      }
      idx.byUnit.add(`${c.value}|${c.unit}`);
      idx.anyValue.add(c.value);
      if (c.unit === "") idx.bare.add(c.value);
    }
  }
  return idx;
}

/**
 * A claim is supported if the sources contain the same value with the same unit, or the same value
 * written without a unit. A bare reply number is supported by that value with any unit. The same value
 * under a DIFFERENT explicit unit ("12 km" vs "12 months") is not support.
 */
export function isClaimSupported(c: NumericClaim, idx: ClaimIndex): boolean {
  if (c.unit === "time") {
    return idx.times.some((t) => t.value === c.value && (!t.meridiem || !c.meridiem || t.meridiem === c.meridiem));
  }
  if (c.unit === "") return idx.anyValue.has(c.value);
  return idx.byUnit.has(`${c.value}|${c.unit}`) || idx.bare.has(c.value);
}

export function unsupportedClaims(reply: string, sources: readonly string[]): NumericClaim[] {
  const idx = buildClaimIndex(sources);
  return extractNumericClaims(reply).filter((c) => !isClaimSupported(c, idx));
}

/**
 * Lowercase, collapse whitespace, strip thousands separators (10,000 -> 10000), canonicalise units after
 * a number ("6-month"/"6 months" -> "6 month", "kilometres"/"kms" -> "km") and currency markers
 * (₹/Rs./INR -> "inr "), so substring matches survive harmless wording differences.
 */
export function normalizeForMatch(s: string): string {
  return s
    .toLowerCase()
    .replace(/(\d),(?=\d)/g, "$1")
    .replace(/(?:₹|\brs\.?|\binr\b)\s*(?=\d)/g, "inr ")
    .replace(/(\d)\s*-?\s*(month|year|week|day|hour|minute)s?\b/g, "$1 $2")
    .replace(/(\d)\s*(?:kms?|kilomet(?:re|er)s?)\b/g, "$1 km")
    .replace(/\s+/g, " ")
    .trim();
}

export function findForbiddenClaims(reply: string, forbidden: readonly string[]): string[] {
  const hay = normalizeForMatch(reply);
  return forbidden.filter((f) => hay.includes(normalizeForMatch(f)));
}

/** Parse the first JSON object out of arbitrary judge output (code fences, prose before/after). Never throws. */
export function parseJudgeJson(raw: string): Record<string, unknown> | null {
  const text = raw.replace(/```(?:json)?/gi, "");
  const start = text.indexOf("{");
  if (start === -1) return null;

  // Balanced scan from the first "{", respecting strings.
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) {
      try {
        const v = JSON.parse(text.slice(start, i + 1));
        return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
      } catch {
        break;
      }
    }
  }
  try {
    const v = JSON.parse(text.slice(start, text.lastIndexOf("}") + 1));
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Format retrieved chunks for a judge prompt. */
export function formatChunksForJudge(chunks: ReadonlyArray<{ docId: string; section: string; content: string }>): string {
  if (chunks.length === 0) return "(no chunks were retrieved)";
  return chunks.map((c, i) => `[#${i + 1} ${c.docId} / ${c.section}]\n${c.content}`).join("\n\n");
}
