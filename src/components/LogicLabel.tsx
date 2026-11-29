import React, { useLayoutEffect, useRef, useState } from 'react';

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
  if (isMono) return fontSize * 0.595;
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

interface BarRect {
  x1: number;
  x2: number;
}

/**
 * Renders SVG text with razor-sharp SVG `<line>` overline bars directly above
 * every active-low / inverted token, using exact browser SVG glyph metrics
 * (`getExtentOfChar`) so bars align pixel-accurately with zero overhang across
 * all fonts, weights, and zoom levels.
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

  const textRef = useRef<SVGTextElement | null>(null);
  const [measuredBars, setMeasuredBars] = useState<BarRect[] | null>(null);

  const isMono = fontFamily.toLowerCase().includes('mono');
  const isMiddle = dominantBaseline === 'middle' || dominantBaseline === 'central';
  const barY = isMiddle ? y - fontSize * 0.47 : y - fontSize * 0.81;
  const barStrokeW = Math.max(1.0, Math.min(1.8, fontSize * 0.11));
  const sideInset = Math.max(0.35, fontSize * 0.055);

  // Measure actual rendered glyph bounds in the browser for exact horizontal overline alignment
  useLayoutEffect(() => {
    if (!hasOverline) {
      setMeasuredBars(null);
      return;
    }
    const el = textRef.current;
    if (!el || typeof el.getExtentOfChar !== 'function') return;

    const computeBars = () => {
      try {
        const charCount = el.getNumberOfChars();
        if (charCount < plainText.length) return;
        const nextBars: BarRect[] = [];
        let charCursor = 0;
        for (const seg of segments) {
          const segLen = seg.text.length;
          if (seg.overline && segLen > 0) {
            const firstIdx = charCursor;
            const lastIdx = charCursor + segLen - 1;
            const firstBox = el.getExtentOfChar(firstIdx);
            const lastBox = el.getExtentOfChar(lastIdx);
            if (
              Number.isFinite(firstBox.x) &&
              Number.isFinite(lastBox.x) &&
              lastBox.width > 0
            ) {
              const rawX1 = firstBox.x + sideInset;
              const rawX2 = lastBox.x + lastBox.width - sideInset;
              nextBars.push({
                x1: rawX1,
                x2: Math.max(rawX1 + 2.5, rawX2),
              });
            }
          }
          charCursor += segLen;
        }
        if (nextBars.length > 0) {
          setMeasuredBars((prev) => {
            if (
              prev &&
              prev.length === nextBars.length &&
              prev.every(
                (b, idx) =>
                  Math.abs(b.x1 - nextBars[idx].x1) < 0.15 &&
                  Math.abs(b.x2 - nextBars[idx].x2) < 0.15
              )
            ) {
              return prev;
            }
            return nextBars;
          });
        }
      } catch {
        // Fallback to deterministic estimate if element is detached
      }
    };

    computeBars();

    // Re-measure once webfonts finish loading (e.g. IBM Plex Mono swap)
    let cancelled = false;
    if (typeof document !== 'undefined' && 'fonts' in document && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) computeBars();
      });
    }
    return () => {
      cancelled = true;
    };
  }, [hasOverline, plainText, text, x, y, fontSize, fontWeight, fontFamily, textAnchor, sideInset]);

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

  // Deterministic estimate used only on first frame before useLayoutEffect runs
  const fallbackBars: BarRect[] = (() => {
    const totalWidth = measureStringWidth(plainText, fontSize, isMono);
    const startX =
      textAnchor === 'end'
        ? x - totalWidth
        : textAnchor === 'middle'
        ? x - totalWidth / 2
        : x;

    const list: BarRect[] = [];
    let cursor = startX;
    for (const seg of segments) {
      const segW = measureStringWidth(seg.text, fontSize, isMono);
      if (seg.overline && segW > 0) {
        list.push({
          x1: cursor + sideInset,
          x2: Math.max(cursor + sideInset + 2.5, cursor + segW - sideInset),
        });
      }
      cursor += segW;
    }
    return list;
  })();

  const bars = measuredBars ?? fallbackBars;

  return (
    <g pointerEvents={pointerEvents}>
      <text
        ref={textRef}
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
          strokeLinecap="butt"
        />
      ))}
    </g>
  );
};
