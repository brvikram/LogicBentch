import React from 'react';

export interface OverlineSegment {
  text: string;
  overline: boolean;
}

/**
 * Parses digital-electronics active-low / complement notation (`~RD`, `~1PRE`,
 * `~BI/~RBO`, `~(1A · 1B)`, `Q̄`) into renderable segments with clean boolean
 * overline flags and zero visible `~` characters.
 */
export function parseOverlineSegments(input: string): OverlineSegment[] {
  if (!input) return [];
  // Normalize any legacy combining overline (e.g. Q\u0304) to ~Q so everything uses one crisp renderer
  const normalized = input.replace(/([A-Za-z0-9])\u0304/g, '~$1');
  if (!normalized.includes('~')) {
    return [{ text: normalized, overline: false }];
  }

  const segments: OverlineSegment[] = [];
  const push = (text: string, overline: boolean) => {
    if (!text) return;
    const prev = segments[segments.length - 1];
    if (prev && prev.overline === overline) {
      prev.text += text;
    } else {
      segments.push({ text, overline });
    }
  };

  let i = 0;
  const len = normalized.length;
  while (i < len) {
    if (normalized[i] === '~') {
      // Grouped inversion: ~(...) -> overline over inner expression without outer parens
      if (i + 1 < len && normalized[i + 1] === '(') {
        let depth = 0;
        let j = i + 1;
        while (j < len) {
          if (normalized[j] === '(') depth++;
          else if (normalized[j] === ')') {
            depth--;
            if (depth === 0) break;
          }
          j++;
        }
        if (j < len && normalized[j] === ')') {
          const inner = normalized.slice(i + 2, j);
          push(inner, true);
          i = j + 1;
          continue;
        }
      }

      // Token inversion: ~([A-Za-z0-9_]+)
      let j = i + 1;
      while (j < len && /[A-Za-z0-9_]/.test(normalized[j])) {
        j++;
      }
      if (j > i + 1) {
        push(normalized.slice(i + 1, j), true);
        i = j;
        continue;
      }

      // Lone '~' fallback: skip tilde if immediately followed by non-token
      push('~', false);
      i++;
    } else {
      let j = i;
      while (j < len && normalized[j] !== '~') {
        j++;
      }
      push(normalized.slice(i, j), false);
      i = j;
    }
  }

  return segments;
}

/**
 * Returns the plain visible text with `~` markers removed, useful for accurate
 * plate width calculations and accessible labels.
 */
export function stripTildeText(input: string): string {
  return parseOverlineSegments(input)
    .map((s) => s.text)
    .join('');
}

interface LogicTextProps {
  text: string;
  className?: string;
}

/**
 * Renders HTML text with crisp solid horizontal overline bars above every
 * active-low or inverted signal (e.g. `~RD` -> RD with solid bar directly above).
 */
export const LogicText: React.FC<LogicTextProps> = ({ text, className }) => {
  const segments = parseOverlineSegments(text);
  if (segments.length === 1 && !segments[0].overline) {
    return className ? <span className={className}>{segments[0].text}</span> : <>{segments[0].text}</>;
  }

  return (
    <span className={className}>
      {segments.map((seg, idx) =>
        seg.overline ? (
          <span
            key={idx}
            className="inline-block border-t-[1.25px] border-current leading-[0.95] pt-[0.5px]"
          >
            {seg.text}
          </span>
        ) : (
          <React.Fragment key={idx}>{seg.text}</React.Fragment>
        )
      )}
    </span>
  );
};

function estimateCharWidth(ch: string, fontSize: number, isMono: boolean): number {
  if (isMono) return fontSize * 0.602;
  if (ch === ' ') return fontSize * 0.25;
  if ('.,;:!|\'iIl1()[]'.includes(ch)) return fontSize * 0.28;
  if ('-rtfj'.includes(ch)) return fontSize * 0.36;
  if ('MW@#%&'.includes(ch)) return fontSize * 0.78;
  if (ch >= 'A' && ch <= 'Z') return fontSize * 0.60;
  if (ch >= '0' && ch <= '9') return fontSize * 0.56;
  return fontSize * 0.48;
}

function measureStringWidth(str: string, fontSize: number, isMono: boolean): number {
  let total = 0;
  for (let i = 0; i < str.length; i++) {
    total += estimateCharWidth(str[i], fontSize, isMono);
  }
  return total;
}

export interface SvgLogicTextProps {
  x: number;
  y: number;
  text: string;
  fill: string;
  fontSize: number;
  fontWeight?: number | string;
  fontFamily?: string;
  textAnchor?: 'start' | 'middle' | 'end';
  dominantBaseline?: 'auto' | 'alphabetic' | 'middle' | 'central';
  pointerEvents?: React.SVGAttributes<SVGGElement>['pointerEvents'];
  stroke?: string;
  strokeWidth?: number;
  paintOrder?: string;
}

/**
 * Renders SVG text with razor-sharp SVG `<line>` overline bars directly above
 * every active-low / inverted token, eliminating `~` while never misaligning
 * across fonts or zoom levels.
 */
export const SvgLogicText: React.FC<SvgLogicTextProps> = ({
  x,
  y,
  text,
  fill,
  fontSize,
  fontWeight = 700,
  fontFamily = 'IBM Plex Mono, monospace',
  textAnchor = 'start',
  dominantBaseline,
  pointerEvents,
  stroke,
  strokeWidth,
  paintOrder,
}) => {
  const segments = parseOverlineSegments(text);
  const plainText = segments.map((s) => s.text).join('');
  const hasOverline = segments.some((s) => s.overline);

  if (!hasOverline) {
    return (
      <text
        x={x}
        y={y}
        textAnchor={textAnchor}
        dominantBaseline={dominantBaseline}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        paintOrder={paintOrder}
        fontSize={fontSize}
        fontWeight={fontWeight}
        fontFamily={fontFamily}
        pointerEvents={pointerEvents}
      >
        {plainText}
      </text>
    );
  }

  const isMono = fontFamily.toLowerCase().includes('mono');
  const totalWidth = measureStringWidth(plainText, fontSize, isMono);
  const startX =
    textAnchor === 'end'
      ? x - totalWidth
      : textAnchor === 'middle'
      ? x - totalWidth / 2
      : x;

  const isMiddle = dominantBaseline === 'middle' || dominantBaseline === 'central';
  const barY = isMiddle ? y - fontSize * 0.48 : y - fontSize * 0.82;
  const barStrokeW = Math.max(1.05, Math.min(1.85, fontSize * 0.115));
  const pad = Math.min(0.6, fontSize * 0.04);

  const bars: Array<{ x1: number; x2: number }> = [];
  let cursor = startX;
  for (const seg of segments) {
    const segW = measureStringWidth(seg.text, fontSize, isMono);
    if (seg.overline && segW > 0) {
      bars.push({
        x1: cursor + pad,
        x2: Math.max(cursor + pad + 2, cursor + segW - pad),
      });
    }
    cursor += segW;
  }

  return (
    <g pointerEvents={pointerEvents}>
      <text
        x={x}
        y={y}
        textAnchor={textAnchor}
        dominantBaseline={dominantBaseline}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        paintOrder={paintOrder}
        fontSize={fontSize}
        fontWeight={fontWeight}
        fontFamily={fontFamily}
      >
        {plainText}
      </text>
      {bars.map((bar, idx) => (
        <line
          key={idx}
          x1={bar.x1}
          y1={barY}
          x2={bar.x2}
          y2={barY}
          stroke={fill}
          strokeWidth={barStrokeW}
          strokeLinecap="square"
        />
      ))}
    </g>
  );
};
