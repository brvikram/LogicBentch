import { ICCategory, ICDefinition } from '../types/circuit';
import { IC_DEFINITIONS } from './definitions';

export const IC_MAP: Record<string, ICDefinition> = Object.fromEntries(
  IC_DEFINITIONS.map((ic) => [ic.partNumber, ic])
);

export function getICDefinition(partNumber: string): ICDefinition | undefined {
  return IC_MAP[partNumber];
}

export function getAllICDefinitions(): ICDefinition[] {
  return IC_DEFINITIONS;
}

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
  '7400': [
    'nand',
    '2-input nand',
    '2 pin nand',
    'quad 2-input nand',
    'basic gate',
    'universal gate',
    'ttl',
    '74ls00',
  ],
  '7402': [
    'nor',
    '2-input nor',
    '2 pin nor',
    'quad 2-input nor',
    'basic gate',
    'universal gate',
    'ttl',
    '74ls02',
  ],
  '7404': [
    'not',
    'inverter',
    'hex inverter',
    '1-input',
    '1 pin',
    'complement',
    'negation',
    'buffer',
    'basic gate',
    '74ls04',
  ],
  '7408': [
    'and',
    '2-input and',
    '2 pin and',
    'quad 2-input and',
    'basic gate',
    'product',
    'conjunction',
    '74ls08',
  ],
  '7410': [
    'nand',
    '3-input nand',
    '3 pin nand',
    'triple 3-input nand',
    'triple nand',
    'gate',
    '74ls10',
  ],
  '7420': [
    'nand',
    '4-input nand',
    '4 pin nand',
    'dual 4-input nand',
    'dual nand',
    'gate',
    '74ls20',
  ],
  '7427': [
    'nor',
    '3-input nor',
    '3 pin nor',
    'triple 3-input nor',
    'triple nor',
    'gate',
    '74ls27',
  ],
  '7432': [
    'or',
    '2-input or',
    '2 pin or',
    'quad 2-input or',
    'basic gate',
    'sum',
    'disjunction',
    '74ls32',
  ],
  '7486': [
    'xor',
    'exor',
    'ex-or',
    'exclusive or',
    '2-input xor',
    '2 pin xor',
    'parity',
    'half adder',
    'basic gate',
    '74ls86',
  ],
  '4077': [
    'xnor',
    'exnor',
    'ex-nor',
    'exclusive nor',
    '2-input xnor',
    '2 pin xnor',
    'equivalence',
    'cmos',
    'cd4077',
  ],
  '7483': [
    'adder',
    'full adder',
    '4-bit binary full adder',
    'parallel adder',
    'carry',
    'arithmetic',
    'sum',
    'subtractor',
    '74ls83',
  ],
  '7485': [
    'comparator',
    'magnitude comparator',
    '4-bit comparator',
    'equal',
    'greater',
    'less',
    'compare',
    '74ls85',
  ],
  '74138': [
    'decoder',
    'demux',
    'demultiplexer',
    '3-to-8',
    '3 to 8 decoder',
    '3:8',
    '1-of-8',
    'binary decoder',
    '74ls138',
  ],
  '74139': [
    'decoder',
    'demux',
    'demultiplexer',
    'dual 2-to-4',
    '2 to 4 decoder',
    '2:4',
    '1-of-4',
    '74ls139',
  ],
  '74148': [
    'encoder',
    'priority encoder',
    '8-to-3',
    '8 to 3 encoder',
    '8:3',
    'octal',
    '74ls148',
  ],
  '74151': [
    'mux',
    'multiplexer',
    'data selector',
    '8-to-1',
    '8 to 1 mux',
    '8:1',
    'selector',
    '74ls151',
  ],
  '74153': [
    'mux',
    'multiplexer',
    'data selector',
    'dual 4-to-1',
    '4 to 1 mux',
    '4:1',
    'selector',
    '74ls153',
  ],
  '7446': [
    'bcd',
    '7-segment',
    'seven segment',
    '7 seg',
    'decoder driver',
    'display',
    'led driver',
    '30v',
    '74ls46',
  ],
  '7447': [
    'bcd',
    '7-segment',
    'seven segment',
    '7 seg',
    'decoder driver',
    'display',
    'led driver',
    'lts542',
    '74ls47',
  ],
  '7474': [
    'flip-flop',
    'flip flop',
    'ff',
    'd ff',
    'd flip-flop',
    'dual d',
    'latch',
    'register',
    'edge triggered',
    'positive edge',
    'sequential',
    '74ls74',
  ],
  '7476': [
    'flip-flop',
    'flip flop',
    'ff',
    'jk',
    'jk ff',
    'jk flip-flop',
    'j-k',
    'master-slave',
    'toggle',
    'negative edge',
    'sequential',
    '74ls76',
  ],
  '7490': [
    'counter',
    'decade counter',
    'bcd counter',
    'mod-10',
    'mod 10',
    'divide by 10',
    'divide by 2',
    'divide by 5',
    'ripple counter',
    'asynchronous counter',
    'sequential',
    '74ls90',
  ],
  '7495': [
    'shift register',
    'shift',
    'register',
    'parallel',
    'serial',
    'siso',
    'sipo',
    'piso',
    'pipo',
    'left shift',
    'right shift',
    '4-bit shift',
    'sequential',
    '74ls95',
  ],
  '74192': [
    'counter',
    'up/down counter',
    'up down',
    'synchronous counter',
    'decade up down',
    'presettable',
    'carry borrow',
    'sequential',
    '74ls192',
  ],
  '6116': [
    'ram',
    'sram',
    'memory',
    'static ram',
    '2kx8',
    '2k x 8',
    'hm6116',
    'read write',
    '24-pin',
    '24 pin',
    'storage',
  ],
};

const STOP_TOKENS = new Set(['ic', 'ics', 'chip', 'chips', 'with', 'the', 'for', 'and/or', 'of']);

function normalizeSearchToken(token: string): string {
  const t = token.toLowerCase();
  if (t === 'pin' || t === 'pins' || t === 'in' || t === 'inp' || t === 'inputs' || t === 'way') {
    return 'input';
  }
  if (t === 'ff' || t === 'f/f' || t === 'flipflop' || t === 'flip' || t === 'flop' || t === 'bistable') {
    return 'flip-flop';
  }
  if (t === 'seg' || t === 'segment' || t === '7seg' || t === 'seven') {
    return '7-segment';
  }
  if (t === 'mux' || t === 'selector') return 'multiplexer';
  if (t === 'demux') return 'demultiplexer';
  if (t === 'exor') return 'xor';
  if (t === 'exnor') return 'xnor';
  if (t === 'inv' || t === 'negate') return 'inverter';
  return t;
}

export function scoreICForQuery(
  ic: ICDefinition,
  rawQuery: string,
  matchedCategories: Set<string> = new Set()
): number {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return 0;

  const part = ic.partNumber.toLowerCase();
  const partLs = part.startsWith('74') ? `74ls${part.slice(2)}` : part;
  const name = ic.name.toLowerCase();
  const desc = ic.description.toLowerCase();
  const family = ic.family.toLowerCase();
  const keywords = IC_SEARCH_KEYWORDS[ic.partNumber] ?? [];
  const pinCountToken = `${ic.pinCount}-pin ${ic.pinCount}p ${ic.pinCount} pin`;
  const haystack = `${part} ${partLs} ${name} ${desc} ${family} ${ic.category} ${pinCountToken} ${keywords.join(' ')}`;

  let score = 0;

  // 1. Direct part-number or full-phrase match
  if (part === q || partLs === q) score += 260;
  else if (part.startsWith(q) || partLs.startsWith(q)) score += 170;
  else if (part.includes(q) || partLs.includes(q)) score += 120;

  if (name === q) score += 200;
  else if (name.includes(q)) score += 130;

  for (const kw of keywords) {
    if (kw === q) score += 180;
    else if (kw.startsWith(q)) score += 110;
    else if (kw.includes(q)) score += 75;
  }

  // 2. General / natural-language token analysis (handles "2 pin and", "jk ff", "3 input nand", etc.)
  const rawTokens = q
    .split(/[\s,\-_/:]+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && !STOP_TOKENS.has(t));

  if (rawTokens.length > 0) {
    const normTokens = rawTokens.map(normalizeSearchToken);
    let matchedCount = 0;
    let tokenScore = 0;

    // Check specific input-count + gate-type patterns (e.g. "2 pin and", "3 input nand", "4 pin nand")
    const numToken = rawTokens.find((t) => /^[12348]$/.test(t));
    if (numToken) {
      const nInputPattern = `${numToken}-input`;
      if (haystack.includes(nInputPattern)) {
        tokenScore += 95;
      }
    }

    for (let i = 0; i < rawTokens.length; i++) {
      const rawT = rawTokens[i];
      const normT = normTokens[i];

      if (rawT === 'gate' || rawT === 'gates' || rawT === 'basic') {
        if (ic.category === 'logic-gates') {
          matchedCount++;
          tokenScore += 45;
        }
        continue;
      }

      // Exact word boundary check for gate names so "or" doesn't falsely boost "nor"/"xor"/"selector" as high as "7432"
      const wordBoundary = new RegExp(`(^|[^a-z0-9])${normT.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`);
      const rawBoundary = new RegExp(`(^|[^a-z0-9])${rawT.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`);

      if (wordBoundary.test(haystack) || rawBoundary.test(haystack)) {
        matchedCount++;
        tokenScore += 65;
        // Extra boost if the token matches the primary gate/device keyword
        if (keywords[0] === normT || keywords[0] === rawT) {
          tokenScore += 60;
        }
      } else if (haystack.includes(normT) || (rawT.length >= 2 && haystack.includes(rawT))) {
        matchedCount++;
        tokenScore += 32;
      }
    }

    if (matchedCount === rawTokens.length) {
      score += tokenScore + 90;
    } else if (matchedCount > 0) {
      // Partial / general match still returns relevant results ranked by how many tokens matched
      score += Math.round((tokenScore * matchedCount) / rawTokens.length);
    }
  }

  if (desc.includes(q)) score += 40;

  if (score === 0 && matchedCategories.has(ic.category)) {
    score += 20;
  }

  return score;
}

export function filterICDefinitions(query: string, category: ICCategory | 'all'): ICDefinition[] {
  const pool =
    category === 'all'
      ? IC_DEFINITIONS
      : IC_DEFINITIONS.filter((ic) => ic.category === category);

  const q = query.trim();
  if (!q) return pool;

  const scored = pool
    .map((ic) => ({ ic, score: scoreICForQuery(ic, q) }))
    .filter((item) => item.score > 0);

  scored.sort((a, b) => b.score - a.score || a.ic.partNumber.localeCompare(b.ic.partNumber));
  return scored.map((item) => item.ic);
}

export function canInsertIntoZif(
  partNumber: string,
  socketId: 'ZIF1' | 'ZIF2' | 'ZIF3' | 'ZIF4' | 'ZIF5' = 'ZIF1'
): { ok: boolean; reason?: string } {
  const ic = getICDefinition(partNumber);
  if (!ic) return { ok: false, reason: `Unknown IC part number: ${partNumber}` };

  if (socketId === 'ZIF5') {
    if (ic.pinCount === 14 || ic.pinCount === 16 || ic.pinCount === 24) {
      return { ok: true };
    }
    return {
      ok: false,
      reason: `${ic.partNumber} (${ic.packageType}, ${ic.pinCount} pins) is not supported in ZIF-5.`,
    };
  }

  if (ic.pinCount === 14 || ic.pinCount === 16) {
    return { ok: true };
  }
  return {
    ok: false,
    reason: `${ic.partNumber} (${ic.packageType}, ${ic.pinCount} pins) exceeds the 16-pin ZIF socket capacity. Insert it into ZIF-5 (24-Pin Socket).`,
  };
}

export const BREADBOARD_COLS = 40;

export function canPlaceOnBreadboard(
  partNumber: string,
  startCol: number,
  existingBreadboardICs: Array<{ instanceId: string; partNumber: string; startCol: number }>,
  ignoreInstanceId?: string
): { ok: boolean; reason?: string } {
  const ic = getICDefinition(partNumber);
  if (!ic) return { ok: false, reason: `Unknown IC part number: ${partNumber}` };
  const span = ic.pinCount / 2;
  if (startCol < 1 || startCol + span - 1 > BREADBOARD_COLS) {
    return {
      ok: false,
      reason: `${ic.partNumber} requires ${span} columns across the center gap (cols 1..${BREADBOARD_COLS}).`,
    };
  }
  const endCol = startCol + span - 1;
  for (const other of existingBreadboardICs) {
    if (ignoreInstanceId && other.instanceId === ignoreInstanceId) continue;
    const otherDef = getICDefinition(other.partNumber);
    if (!otherDef) continue;
    const otherEnd = other.startCol + otherDef.pinCount / 2 - 1;
    if (!(endCol < other.startCol || startCol > otherEnd)) {
      return {
        ok: false,
        reason: `Column range ${startCol}–${endCol} overlaps with ${other.partNumber} at columns ${other.startCol}–${otherEnd}.`,
      };
    }
  }
  return { ok: true };
}

export const CATEGORY_LABELS: Record<ICCategory, string> = {
  'logic-gates': 'Basic Logic Gates',
  combinational: 'Combinational Logic',
  sequential: 'Sequential Logic',
  memory: 'Memory',
};
