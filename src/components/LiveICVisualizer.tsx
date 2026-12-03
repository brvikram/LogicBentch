import React, { useEffect, useState } from 'react';
import { LogicText } from './LogicLabel';

interface SamplePoint {
  a: 0 | 1;
  b: 0 | 1;
  y: 0 | 1;
}

const SEQUENCE: Array<[0 | 1, 0 | 1]> = [
  [0, 0],
  [0, 1],
  [1, 0],
  [1, 1],
];

const INITIAL_HISTORY: SamplePoint[] = [
  { a: 0, b: 0, y: 1 },
  { a: 0, b: 1, y: 1 },
  { a: 1, b: 0, y: 1 },
  { a: 1, b: 1, y: 0 },
  { a: 0, b: 0, y: 1 },
  { a: 0, b: 1, y: 1 },
  { a: 1, b: 0, y: 1 },
  { a: 1, b: 1, y: 0 },
];

function buildSquareWavePath(
  values: Array<0 | 1>,
  startX: number,
  stepX: number,
  yLow: number,
  yHigh: number
): string {
  if (values.length === 0) return '';
  const segs: string[] = [];
  let prevY = values[0] === 1 ? yHigh : yLow;
  segs.push(`M ${startX} ${prevY}`);
  for (let i = 0; i < values.length; i++) {
    const nextY = values[i] === 1 ? yHigh : yLow;
    const x0 = startX + i * stepX;
    const x1 = x0 + stepX;
    if (nextY !== prevY) {
      segs.push(`L ${x0} ${nextY}`);
    }
    segs.push(`L ${x1} ${nextY}`);
    prevY = nextY;
  }
  return segs.join(' ');
}

export const LiveICVisualizer: React.FC = () => {
  const [autoMode, setAutoMode] = useState(true);
  const [stepIdx, setStepIdx] = useState(0);
  const [manualA, setManualA] = useState<0 | 1>(1);
  const [manualB, setManualB] = useState<0 | 1>(0);
  const [history, setHistory] = useState<SamplePoint[]>(INITIAL_HISTORY);

  const a: 0 | 1 = autoMode ? SEQUENCE[stepIdx][0] : manualA;
  const b: 0 | 1 = autoMode ? SEQUENCE[stepIdx][1] : manualB;
  const y: 0 | 1 = a === 1 && b === 1 ? 0 : 1;

  useEffect(() => {
    if (!autoMode) return;
    const timer = window.setInterval(() => {
      setStepIdx((prev) => {
        const next = (prev + 1) % SEQUENCE.length;
        const [na, nb] = SEQUENCE[next];
        const ny: 0 | 1 = na === 1 && nb === 1 ? 0 : 1;
        setHistory((hist) => [...hist.slice(1), { a: na, b: nb, y: ny }]);
        return next;
      });
    }, 1150);
    return () => window.clearInterval(timer);
  }, [autoMode]);

  const toggleInput = (which: 'A' | 'B') => {
    const nextA: 0 | 1 = which === 'A' ? (a === 1 ? 0 : 1) : a;
    const nextB: 0 | 1 = which === 'B' ? (b === 1 ? 0 : 1) : b;
    const nextY: 0 | 1 = nextA === 1 && nextB === 1 ? 0 : 1;
    setAutoMode(false);
    setManualA(nextA);
    setManualB(nextB);
    setHistory((hist) => [...hist.slice(1), { a: nextA, b: nextB, y: nextY }]);
  };

  const waveA = buildSquareWavePath(
    history.map((s) => s.a),
    34,
    33,
    24,
    12
  );
  const waveB = buildSquareWavePath(
    history.map((s) => s.b),
    34,
    33,
    48,
    36
  );
  const waveY = buildSquareWavePath(
    history.map((s) => s.y),
    34,
    33,
    72,
    60
  );

  return (
    <div
      data-testid="live-ic-visualizer"
      className="bg-canvas border border-ink/10 rounded-[5px] overflow-hidden flex flex-col justify-between"
    >
      {/* Top Instrument Strip */}
      <div className="px-4 py-2.5 bg-surface-subtle/70 dark:bg-surface/80 border-b border-ink/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
            {autoMode && (
              <span className="animate-clock-ring absolute inline-flex h-full w-full rounded-full bg-accent" />
            )}
            <span className="relative inline-flex rounded-full h-2 w-2 bg-accent" />
          </span>
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink/75 truncate">
            Live IC Bus · 7400 NAND
          </span>
        </div>

        <button
          type="button"
          onClick={() => setAutoMode((v) => !v)}
          className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] px-2 py-0.5 rounded-[3px] border border-ink/15 bg-surface hover:border-accent/50 text-ink/70 hover:text-accent transition-colors cursor-pointer shrink-0"
          title={autoMode ? 'Switch to manual input probing' : 'Resume automatic 1 Hz test cycle'}
        >
          {autoMode ? 'Auto · 1Hz' : 'Manual'}
        </button>
      </div>

      {/* Interactive DIP-14 Signal Flow Schematic */}
      <div className="px-3.5 pt-3 pb-2">
        <svg
          viewBox="0 0 320 124"
          className="w-full h-auto block select-none"
          role="img"
          aria-label={`Live 7400 NAND IC simulation: Input A is ${a}, Input B is ${b}, Output Y is ${y}`}
        >
          {/* Subtle architectural dot grid */}
          <defs>
            <pattern id="ic-vis-grid" width="16" height="16" patternUnits="userSpaceOnUse">
              <circle cx="1" cy="1" r="0.65" fill="var(--sch-cavity-stroke)" opacity="0.55" />
            </pattern>
          </defs>
          <rect x="0" y="0" width="320" height="124" fill="url(#ic-vis-grid)" rx="3" />

          {/* +5V & GND subtle power rail taps */}
          <path
            d="M 160 8 L 160 22"
            stroke="var(--sch-accent)"
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity="0.85"
          />
          <text
            x="167"
            y="14"
            fill="var(--sch-accent)"
            fontSize="7.5"
            fontFamily="var(--font-mono)"
            fontWeight="700"
          >
            +5V
          </text>
          <path
            d="M 160 102 L 160 116"
            stroke="var(--sch-wire-ctl)"
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity="0.7"
          />
          <text
            x="167"
            y="115"
            fill="var(--sch-ink-muted)"
            fontSize="7.5"
            fontFamily="var(--font-mono)"
            fontWeight="600"
          >
            GND
          </text>

          {/* Input A Trace */}
          <path
            d="M 32 42 L 104 42"
            fill="none"
            stroke={a === 1 ? 'var(--sch-wire-in)' : 'var(--sch-cavity-stroke)'}
            strokeWidth="2"
            strokeLinecap="round"
          />
          {a === 1 && (
            <path
              d="M 32 42 L 104 42"
              fill="none"
              stroke="var(--sch-accent)"
              strokeWidth="2.2"
              strokeLinecap="round"
              className="animate-signal-flow"
            />
          )}

          {/* Input B Trace */}
          <path
            d="M 32 82 L 104 82"
            fill="none"
            stroke={b === 1 ? 'var(--sch-wire-in)' : 'var(--sch-cavity-stroke)'}
            strokeWidth="2"
            strokeLinecap="round"
          />
          {b === 1 && (
            <path
              d="M 32 82 L 104 82"
              fill="none"
              stroke="var(--sch-accent)"
              strokeWidth="2.2"
              strokeLinecap="round"
              className="animate-signal-flow"
            />
          )}

          {/* Output Y Trace */}
          <path
            d="M 216 62 L 284 62"
            fill="none"
            stroke={y === 1 ? 'var(--sch-wire-out)' : 'var(--sch-cavity-stroke)'}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          {y === 1 && (
            <path
              d="M 216 62 L 284 62"
              fill="none"
              stroke="var(--sch-wire-out)"
              strokeWidth="2.8"
              strokeLinecap="round"
              className="animate-signal-flow"
              opacity="0.95"
            />
          )}

          {/* Left Input Terminal Nodes */}
          <g>
            <circle
              cx="26"
              cy="42"
              r="11"
              fill={a === 1 ? 'var(--sch-accent)' : 'var(--sch-pin-bg)'}
              stroke={a === 1 ? 'var(--sch-accent)' : 'var(--sch-pin-stroke)'}
              strokeWidth="1.2"
            />
            <text
              x="26"
              y="45.5"
              textAnchor="middle"
              fill={a === 1 ? '#ffffff' : 'var(--sch-ink)'}
              fontSize="9"
              fontFamily="var(--font-mono)"
              fontWeight="700"
            >
              {a}
            </text>
            <text
              x="26"
              y="26"
              textAnchor="middle"
              fill="var(--sch-ink-muted)"
              fontSize="7.5"
              fontFamily="var(--font-mono)"
              fontWeight="600"
            >
              IN A
            </text>
          </g>

          <g>
            <circle
              cx="26"
              cy="82"
              r="11"
              fill={b === 1 ? 'var(--sch-accent)' : 'var(--sch-pin-bg)'}
              stroke={b === 1 ? 'var(--sch-accent)' : 'var(--sch-pin-stroke)'}
              strokeWidth="1.2"
            />
            <text
              x="26"
              y="85.5"
              textAnchor="middle"
              fill={b === 1 ? '#ffffff' : 'var(--sch-ink)'}
              fontSize="9"
              fontFamily="var(--font-mono)"
              fontWeight="700"
            >
              {b}
            </text>
            <text
              x="26"
              y="104"
              textAnchor="middle"
              fill="var(--sch-ink-muted)"
              fontSize="7.5"
              fontFamily="var(--font-mono)"
              fontWeight="600"
            >
              IN B
            </text>
          </g>

          {/* Center DIP-14 IC Package */}
          <g>
            {/* Top & bottom metallic DIP leads */}
            {[118, 132, 146, 160, 174, 188, 202].map((px) => (
              <React.Fragment key={px}>
                <rect
                  x={px - 2.2}
                  y="19"
                  width="4.4"
                  height="5"
                  rx="0.8"
                  fill="var(--sch-pin-bg)"
                  stroke="var(--sch-pin-stroke)"
                  strokeWidth="0.9"
                />
                <rect
                  x={px - 2.2}
                  y="100"
                  width="4.4"
                  height="5"
                  rx="0.8"
                  fill="var(--sch-pin-bg)"
                  stroke="var(--sch-pin-stroke)"
                  strokeWidth="0.9"
                />
              </React.Fragment>
            ))}

            {/* IC Molded Body */}
            <rect
              x="104"
              y="24"
              width="112"
              height="76"
              rx="4"
              fill="var(--sch-body-bg)"
              stroke="var(--sch-body-stroke)"
              strokeWidth="1.5"
            />

            {/* Pin-1 orientation notch */}
            <path
              d="M 104 54 A 8 8 0 0 1 104 70"
              fill="var(--sch-notch-bg)"
              stroke="var(--sch-body-stroke)"
              strokeWidth="1.1"
            />
            <circle cx="114" cy="34" r="2.2" fill="var(--sch-accent)" />

            {/* Internal IEEE NAND gate symbol */}
            <path
              d="M 138 48 L 154 48 A 14 14 0 0 1 154 76 L 138 76 Z"
              fill="var(--sch-gate-bg)"
              stroke="var(--sch-gate-stroke)"
              strokeWidth="1.4"
            />
            <circle
              cx="172"
              cy="62"
              r="3.2"
              fill="var(--sch-gate-bg)"
              stroke="var(--sch-gate-stroke)"
              strokeWidth="1.4"
            />
            {/* Internal leads to pins */}
            <path
              d="M 104 42 L 126 42 L 126 55 L 138 55"
              fill="none"
              stroke={a === 1 ? 'var(--sch-accent)' : 'var(--sch-cavity-stroke)'}
              strokeWidth="1.2"
            />
            <path
              d="M 104 82 L 126 82 L 126 69 L 138 69"
              fill="none"
              stroke={b === 1 ? 'var(--sch-accent)' : 'var(--sch-cavity-stroke)'}
              strokeWidth="1.2"
            />
            <path
              d="M 175.5 62 L 216 62"
              fill="none"
              stroke={y === 1 ? 'var(--sch-wire-out)' : 'var(--sch-cavity-stroke)'}
              strokeWidth="1.4"
            />

            {/* Chip Silkscreen Marking */}
            <text
              x="160"
              y="36"
              textAnchor="middle"
              fill="var(--sch-ink)"
              fontSize="8"
              fontFamily="var(--font-mono)"
              fontWeight="700"
              letterSpacing="0.06em"
            >
              SN74LS00N
            </text>
            <text
              x="160"
              y="92"
              textAnchor="middle"
              fill="var(--sch-ink-muted)"
              fontSize="6.8"
              fontFamily="var(--font-mono)"
            >
              DIP-14 · QUAD NAND
            </text>
          </g>

          {/* Right Output LED Indicator Node */}
          <g>
            {y === 1 && (
              <circle
                cx="292"
                cy="62"
                r="16"
                fill="var(--sch-wire-out)"
                opacity="0.16"
              />
            )}
            <circle
              cx="292"
              cy="62"
              r="11.5"
              fill={y === 1 ? 'var(--sch-wire-out)' : 'var(--sch-pin-bg)'}
              stroke={y === 1 ? 'var(--sch-wire-out)' : 'var(--sch-pin-stroke)'}
              strokeWidth="1.3"
            />
            <text
              x="292"
              y="65.5"
              textAnchor="middle"
              fill={y === 1 ? '#ffffff' : 'var(--sch-ink)'}
              fontSize="9.5"
              fontFamily="var(--font-mono)"
              fontWeight="700"
            >
              {y}
            </text>
            <text
              x="292"
              y="44"
              textAnchor="middle"
              fill="var(--sch-ink-muted)"
              fontSize="7.5"
              fontFamily="var(--font-mono)"
              fontWeight="600"
            >
              OUT Y
            </text>
          </g>
        </svg>
      </div>

      {/* Live Scrolling 3-Channel Timing Scope */}
      <div className="px-3.5 pb-2.5 border-t border-ink/8 pt-2">
        <svg
          viewBox="0 0 304 82"
          className="w-full h-auto block select-none"
          aria-hidden="true"
        >
          {/* Vertical time-division hairlines */}
          {[34, 67, 100, 133, 166, 199, 232, 265, 298].map((x) => (
            <line
              key={x}
              x1={x}
              y1="6"
              x2={x}
              y2="78"
              stroke="var(--sch-cavity-stroke)"
              strokeWidth="0.6"
              strokeDasharray="2 3"
              opacity="0.65"
            />
          ))}

          {/* Channel labels */}
          <text x="6" y="21" fill="var(--sch-sig-in)" fontSize="8.5" fontFamily="var(--font-mono)" fontWeight="700">
            1A
          </text>
          <text x="6" y="45" fill="var(--sch-sig-in)" fontSize="8.5" fontFamily="var(--font-mono)" fontWeight="700">
            1B
          </text>
          <text x="6" y="69" fill="var(--sch-sig-out)" fontSize="8.5" fontFamily="var(--font-mono)" fontWeight="700">
            1Y
          </text>

          {/* Square-wave paths */}
          <path d={waveA} fill="none" stroke="var(--sch-wire-in)" strokeWidth="1.6" strokeLinejoin="round" />
          <path d={waveB} fill="none" stroke="var(--sch-accent)" strokeWidth="1.6" strokeLinejoin="round" />
          <path d={waveY} fill="none" stroke="var(--sch-wire-out)" strokeWidth="1.8" strokeLinejoin="round" />

          {/* Live right-edge sample cursor dots */}
          <circle cx="298" cy={a === 1 ? 12 : 24} r="2.4" fill="var(--sch-wire-in)" />
          <circle cx="298" cy={b === 1 ? 36 : 48} r="2.4" fill="var(--sch-accent)" />
          <circle cx="298" cy={y === 1 ? 60 : 72} r="2.6" fill="var(--sch-wire-out)" />
        </svg>
      </div>

      {/* Bottom Interactive Probe Controls */}
      <div className="px-3.5 py-2.5 bg-surface-subtle/50 dark:bg-surface/60 border-t border-ink/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => toggleInput('A')}
            className={`px-2 py-1 rounded-[3px] font-mono text-[10px] font-bold uppercase tracking-wider border transition-colors cursor-pointer ${
              a === 1
                ? 'bg-accent text-white border-accent'
                : 'bg-surface text-ink/70 border-ink/15 hover:border-accent/50'
            }`}
          >
            A: {a}
          </button>
          <button
            type="button"
            onClick={() => toggleInput('B')}
            className={`px-2 py-1 rounded-[3px] font-mono text-[10px] font-bold uppercase tracking-wider border transition-colors cursor-pointer ${
              b === 1
                ? 'bg-accent text-white border-accent'
                : 'bg-surface text-ink/70 border-ink/15 hover:border-accent/50'
            }`}
          >
            B: {b}
          </button>
        </div>

        <div className="font-mono text-[10.5px] text-ink/70 flex items-center gap-1.5">
          <LogicText text="Y = ~(A·B)" className="text-ink/55" />
          <span className="text-ink/30">→</span>
          <span className={`font-bold ${y === 1 ? 'text-sig-out' : 'text-ink/60'}`}>
            {y === 1 ? '1 (HI)' : '0 (LO)'}
          </span>
        </div>
      </div>
    </div>
  );
};
