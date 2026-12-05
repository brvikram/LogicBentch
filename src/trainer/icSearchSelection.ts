import { ICDefinition } from '../types/circuit';

export const BASIC_GATE_PRIORITY: string[] = [
  '7400',
  '7402',
  '7404',
  '7408',
  '7432',
  '7486',
  '4077',
  '7410',
  '7420',
  '7427',
];

export const IC_SEARCH_KEYWORDS: Record<string, string[]> = {
  '7400': ['nand', 'quad 2-input nand', 'basic gate', 'universal gate', 'ttl', '74ls00'],
  '7402': ['nor', 'quad 2-input nor', 'basic gate', 'universal gate', 'ttl', '74ls02'],
  '7404': ['not', 'inverter', 'hex inverter', 'complement', 'basic gate', '74ls04'],
  '7408': ['and', 'quad 2-input and', 'basic gate', 'product', '74ls08'],
  '7410': ['nand', '3-input nand', 'triple 3-input nand', 'gate', '74ls10'],
  '7420': ['nand', '4-input nand', 'dual 4-input nand', 'gate', '74ls20'],
  '7427': ['nor', '3-input nor', 'triple 3-input nor', 'gate', '74ls27'],
  '7432': ['or', 'quad 2-input or', 'basic gate', 'sum', '74ls32'],
  '7486': ['xor', 'exor', 'ex-or', 'exclusive or', 'parity', 'half adder', 'basic gate', '74ls86'],
  '4077': ['xnor', 'exnor', 'ex-nor', 'exclusive nor', 'equivalence', 'cmos', 'cd4077'],
  '7483': ['adder', 'full adder', '4-bit binary full adder', 'carry', 'arithmetic', 'sum', '74ls83'],
  '7485': ['comparator', 'magnitude comparator', '4-bit comparator', 'equal', 'greater', 'less', '74ls85'],
  '74138': ['decoder', 'demux', 'demultiplexer', '3-to-8', '3 to 8 decoder', '74ls138'],
  '74139': ['decoder', 'demux', 'dual 2-to-4', '2 to 4 decoder', '74ls139'],
  '74148': ['encoder', 'priority encoder', '8-to-3', '8 to 3 encoder', 'octal', '74ls148'],
  '74151': ['mux', 'multiplexer', 'data selector', '8-to-1', '8 to 1 mux', '74ls151'],
  '74153': ['mux', 'multiplexer', 'dual 4-to-1', '4 to 1 mux', '74ls153'],
  '7446': ['bcd', '7-segment', 'seven segment', 'decoder driver', 'display', '30v', '74ls46'],
  '7447': ['bcd', '7-segment', 'seven segment', 'decoder driver', 'display', 'lts542', '74ls47'],
  '7474': ['flip-flop', 'flip flop', 'd flip-flop', 'dual d', 'register', 'edge triggered', 'sequential', '74ls74'],
  '7476': ['flip-flop', 'flip flop', 'jk flip-flop', 'j-k', 'master-slave', 'toggle', 'sequential', '74ls76'],
  '7490': ['counter', 'decade counter', 'bcd counter', 'mod-10', 'mod 10', 'divide by 10', 'sequential', '74ls90'],
  '7493': ['counter', 'binary counter', '4-bit counter', 'mod-16', 'mod 16', 'ripple counter', 'sequential', '74ls93'],
  '7495': ['shift register', 'shift', 'parallel', 'serial', 'left shift', 'right shift', 'sequential', '74ls95'],
  '74192': ['counter', 'up/down counter', 'synchronous counter', 'decade up down', 'presettable', '74ls192'],
  '6116': ['ram', 'sram', 'memory', 'static ram', '2kx8', 'hm6116', 'read write', '24-pin'],
};

export interface RankedICMatch {
  ic: ICDefinition;
  score: number;
  isRelated: boolean;
}

export interface ICSearchResultSet {
  mode: 'default' | 'search';
  basicGates: ICDefinition[];
  advancedICs: ICDefinition[];
  ranked: RankedICMatch[];
}

export function scoreICForQuery(
  ic: ICDefinition,
  rawQuery: string,
  matchedCategories: Set<string>
): number {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return 0;

  const part = ic.partNumber.toLowerCase();
  const partLs = part.startsWith('74') ? `74ls${part.slice(2)}` : part;
  const name = ic.name.toLowerCase();
  const desc = ic.description.toLowerCase();
  const keywords = IC_SEARCH_KEYWORDS[ic.partNumber] ?? [];

  let score = 0;

  if (part === q || partLs === q) score += 200;
  else if (part.startsWith(q) || partLs.startsWith(q)) score += 140;
  else if (part.includes(q) || partLs.includes(q)) score += 100;

  if (name === q) score += 160;
  else if (name.includes(q)) score += 110;

  for (const kw of keywords) {
    if (kw === q) score += 120;
    else if (kw.startsWith(q)) score += 85;
    else if (kw.includes(q)) score += 60;
  }

  const tokens = q.split(/\s+/).filter(Boolean);
  if (tokens.length > 1) {
    const haystack = `${part} ${partLs} ${name} ${desc} ${keywords.join(' ')}`;
    const allPresent = tokens.every((t) => haystack.includes(t));
    if (allPresent) score += 90;
  }

  if (desc.includes(q)) score += 35;

  if (score === 0 && matchedCategories.has(ic.category)) {
    score = 12;
  }

  return score;
}

export function buildICSearchResults(
  allICs: ICDefinition[],
  rawQuery: string
): ICSearchResultSet {
  const q = rawQuery.trim();
  const basicGates = BASIC_GATE_PRIORITY.map((part) =>
    allICs.find((ic) => ic.partNumber === part)
  ).filter((ic): ic is ICDefinition => Boolean(ic));

  const basicSet = new Set(BASIC_GATE_PRIORITY);
  const advancedICs = allICs.filter((ic) => !basicSet.has(ic.partNumber));

  if (!q) {
    return {
      mode: 'default',
      basicGates,
      advancedICs,
      ranked: [],
    };
  }

  const directHits = allICs
    .map((ic) => ({ ic, score: scoreICForQuery(ic, q, new Set()) }))
    .filter((entry) => entry.score > 0);

  const matchedCats = new Set(directHits.map((h) => h.ic.category));

  const ranked = allICs
    .map((ic) => {
      const directScore = scoreICForQuery(ic, q, new Set());
      const score = directScore > 0 ? directScore : scoreICForQuery(ic, q, matchedCats);
      return { ic, score, isRelated: directScore === 0 && score > 0 };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.ic.partNumber.localeCompare(b.ic.partNumber));

  return {
    mode: 'search',
    basicGates,
    advancedICs,
    ranked,
  };
}

/**
 * Resolves which IC card should be actively highlighted in the search popover.
 * - When a search query is active and has matches: if the user hasn't manually clicked
 *   a specific match for this query, automatically highlight the #1 ranked search match
 *   (e.g. typing "7404" highlights "7404", never leaving stale highlight on "7400").
 * - When the user explicitly clicks a card inside the current result list, keep that card highlighted.
 * - When the query is empty, highlight the currently selected `fallbackPart`.
 */
export function resolveActiveSearchHighlight(
  rawQuery: string,
  results: ICSearchResultSet,
  fallbackPart: string,
  manualOverrideForQuery: string | null = null
): string {
  const q = rawQuery.trim();
  if (q && results.mode === 'search') {
    if (results.ranked.length === 0) return fallbackPart;
    if (
      manualOverrideForQuery &&
      results.ranked.some((r) => r.ic.partNumber === manualOverrideForQuery)
    ) {
      return manualOverrideForQuery;
    }
    return results.ranked[0].ic.partNumber;
  }
  return manualOverrideForQuery ?? fallbackPart;
}
