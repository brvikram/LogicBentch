import React, { useEffect, useId, useRef, useState } from 'react';
import {
  buildHistorySquareWavePath,
  buildPeriodicSquareWavePath,
  WaveTransitionSample,
} from '../trainer/waveformEngine';

export interface LiveOscilloscopeTraceProps {
  x: number;
  y: number;
  width: number;
  height: number;
  powerOn: boolean;
  /** 'periodic' for Auto Clock / Aux Pulse; 'history' for Manual / Single-Step Clock */
  mode: 'periodic' | 'history';
  running: boolean;
  frequencyHz: number;
  dutyCyclePercent: number;
  level: 0 | 1;
  color: string;
  glowColor: string;
  testId?: string;
}

/**
 * Isolated 60fps oscilloscope trace renderer for the Clock & Pulse Generator panel.
 * Animates its own local state via requestAnimationFrame so the rest of TrainerBoardSVG
 * never re-renders while waveforms scroll smoothly in real time.
 */
export const LiveOscilloscopeTrace: React.FC<LiveOscilloscopeTraceProps> = ({
  x,
  y,
  width,
  height,
  powerOn,
  mode,
  running,
  frequencyHz,
  dutyCyclePercent,
  level,
  color,
  glowColor,
  testId,
}) => {
  const clipId = useId().replace(/:/g, '');
  const [phaseCycles, setPhaseCycles] = useState(0.25);
  const [nowMs, setNowMs] = useState(() => (typeof performance !== 'undefined' ? performance.now() : 0));

  const samplesRef = useRef<WaveTransitionSample[]>([]);
  const lastLevelRef = useRef<0 | 1>(level);
  const lastTransitionMsRef = useRef<number>(0);

  // Record every real logic transition for manual / single-step live scrolling
  useEffect(() => {
    if (level !== lastLevelRef.current) {
      lastLevelRef.current = level;
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      lastTransitionMsRef.current = now;
      const cutoff = now - 5000;
      const next = samplesRef.current.filter((s) => s.tMs >= cutoff);
      next.push({ tMs: now, level });
      samplesRef.current = next;
      setNowMs(now);
    }
  }, [level]);

  // Continuous 60fps scrolling when periodic oscillator is running or manual pulse recently fired
  useEffect(() => {
    if (!powerOn) return;
    if (typeof window === 'undefined' || typeof requestAnimationFrame === 'undefined') return;
    const reducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    const shouldAnimatePeriodic = mode === 'periodic' && running;
    const shouldAnimateHistory = mode === 'history';
    if (!shouldAnimatePeriodic && !shouldAnimateHistory) return;

    let rafId = 0;
    let lastFrameMs = performance.now();

    const tick = (frameMs: number) => {
      const dtSec = Math.min(0.1, Math.max(0, (frameMs - lastFrameMs) / 1000));
      lastFrameMs = frameMs;

      if (shouldAnimatePeriodic) {
        const freq = Math.max(0.25, Math.min(20, frequencyHz));
        setPhaseCycles((prev) => (prev + dtSec * freq) % 10000);
        rafId = requestAnimationFrame(tick);
      } else if (shouldAnimateHistory) {
        // Keep scrolling smoothly while button is held HIGH or for 3.2s after last pulse edge
        const ageMs = frameMs - lastTransitionMsRef.current;
        if (lastLevelRef.current === 1 || ageMs < 3200) {
          setNowMs(frameMs);
          rafId = requestAnimationFrame(tick);
        }
      }
    };

    if (shouldAnimatePeriodic || lastLevelRef.current === 1 || performance.now() - lastTransitionMsRef.current < 3200) {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [powerOn, mode, running, frequencyHz, level]);

  const isActive = powerOn && (mode === 'periodic' ? running : level === 1 || nowMs - lastTransitionMsRef.current < 3200);
  const waveResult =
    mode === 'periodic'
      ? buildPeriodicSquareWavePath({
          x,
          y,
          width,
          height,
          frequencyHz,
          dutyCyclePercent,
          phaseCycles,
          windowSeconds: 1.8,
        })
      : buildHistorySquareWavePath({
          x,
          y,
          width,
          height,
          samples: samplesRef.current,
          currentLevel: level,
          nowMs,
          windowMs: 2600,
        });

  const yHi = y + 7;
  const yLo = y + Math.max(15, height - 7);
  const yMid = (yHi + yLo) / 2;
  const rightX = x + Math.max(16, width - 4);
  const strokeColor = !powerOn ? '#36404A' : isActive ? color : '#5B6D7E';

  return (
    <g
      data-testid={testId}
      data-wave-active={isActive ? 'true' : 'false'}
      data-wave-freq={frequencyHz.toFixed(1)}
      pointerEvents="none"
    >
      <defs>
        <clipPath id={`scope-clip-${clipId}`}>
          <rect x={x + 1.5} y={y + 1.5} width={Math.max(8, width - 3)} height={Math.max(8, height - 3)} rx={2.2} />
        </clipPath>
      </defs>

      {/* Recessed 3D CRT/OLED Oscilloscope Bezel */}
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx={3.5}
        fill="#0D1217"
        stroke="#46525E"
        strokeWidth={1.05}
      />
      {/* Top inner shadow bezel */}
      <line x1={x + 2} y1={y + 1.4} x2={x + width - 2} y2={y + 1.4} stroke="rgba(0,0,0,0.75)" strokeWidth={1.3} />
      <line x1={x + 2} y1={y + height - 1.2} x2={x + width - 2} y2={y + height - 1.2} stroke="rgba(255,255,255,0.08)" strokeWidth={0.8} />

      <g clipPath={`url(#scope-clip-${clipId})`}>
        {/* Subtle calibrated oscilloscope graticule grid */}
        <line x1={x + 3} y1={yHi} x2={x + width - 3} y2={yHi} stroke="#1E2933" strokeWidth={0.7} strokeDasharray="2 3" />
        <line x1={x + 3} y1={yMid} x2={x + width - 3} y2={yMid} stroke="#19222A" strokeWidth={0.65} />
        <line x1={x + 3} y1={yLo} x2={x + width - 3} y2={yLo} stroke="#1E2933" strokeWidth={0.7} strokeDasharray="2 3" />
        {[0.25, 0.5, 0.75].map((frac) => (
          <line
            key={frac}
            x1={x + width * frac}
            y1={y + 3}
            x2={x + width * frac}
            y2={y + height - 3}
            stroke="#19222A"
            strokeWidth={0.65}
          />
        ))}

        {/* Soft phosphor under-fill beneath HI segments */}
        {powerOn && (
          <path
            d={waveResult.fillD}
            fill={isActive ? glowColor : 'rgba(91, 109, 126, 0.08)'}
          />
        )}

        {/* Outer phosphor bloom when actively oscillating */}
        {isActive && (
          <path
            d={waveResult.pathD}
            fill="none"
            stroke={color}
            strokeOpacity={0.32}
            strokeWidth={4.2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}

        {/* Sharp primary square-wave trace */}
        <path
          d={waveResult.pathD}
          fill="none"
          stroke={strokeColor}
          strokeWidth={1.7}
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {/* Live write-head electron beam dot at right edge */}
        {powerOn && (
          <>
            {isActive && (
              <circle cx={rightX} cy={waveResult.rightEdgeY} r={4.4} fill={color} fillOpacity={0.28} />
            )}
            <circle
              cx={rightX}
              cy={waveResult.rightEdgeY}
              r={2.1}
              fill={waveResult.rightEdgeLevel === 1 || isActive ? '#FFFFFF' : '#6A7B8C'}
              stroke={strokeColor}
              strokeWidth={0.9}
            />
          </>
        )}

        {/* Subtle curved glass reflection across upper oscilloscope screen */}
        <path
          d={`M ${x + 2} ${y + 2} L ${x + width - 2} ${y + 2} L ${x + width - 2} ${y + 11} Q ${x + width / 2} ${y + 7} ${x + 2} ${y + 13} Z`}
          fill="rgba(255,255,255,0.04)"
        />
      </g>
    </g>
  );
};
