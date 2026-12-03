import React, { useMemo, useState } from 'react';
import { BookOpen, Search, X } from 'lucide-react';
import {
  canInsertIntoZif,
  CATEGORY_LABELS,
  filterICDefinitions,
  getICDefinition,
} from '../ic-library';
import { ICCategory, ICDefinition, PinDirection } from '../types/circuit';
import { ICInternalDiagram } from './ICInternalDiagram';
import { LogicText, SvgLogicText } from './LogicLabel';

/**
 * Computes exact world-space input and output attachment coordinates for renderMiniGateInPackage
 * at any scale factor so every wire terminates flush on the gate boundary without gaps or overlaps.
 */
function getMiniGatePorts(
  gateType: 'NAND' | 'NOR' | 'NOT' | 'AND' | 'OR' | 'XOR' | 'XNOR',
  cx: number,
  cy: number,
  pointing: 'left' | 'right',
  scale = 1
) {
  const s = pointing === 'right' ? 1 : -1;
  const hasBubble =
    gateType === 'NAND' || gateType === 'NOR' || gateType === 'NOT' || gateType === 'XNOR';
  const isOrFamily =
    gateType === 'OR' || gateType === 'NOR' || gateType === 'XOR' || gateType === 'XNOR';
  const isXorFamily = gateType === 'XOR' || gateType === 'XNOR';

  const inXAt = (localY: number): number => {
    if (gateType === 'NOT') {
      return cx - s * 11 * scale;
    }
    if (!isOrFamily) {
      return cx - s * 13 * scale;
    }
    // Quadratic back curve from (-13*s, ±11) with control (-7.5*s, 0) -> x(y) = -s * (10.25 + 2.75*(y/11)^2)
    const ratio = Math.min(1, Math.abs(localY) / 11);
    const baseBack = 10.25 + 2.75 * ratio * ratio;
    const xorOffset = isXorFamily ? 4.2 : 0;
    return cx - s * (baseBack + xorOffset) * scale;
  };

  let localOut = 11;
  if (gateType === 'NOT') {
    localOut = 15.4;
  } else if (!isOrFamily) {
    localOut = hasBubble ? 16.1 : 11;
  } else {
    localOut = hasBubble ? 17.5 : 12.2;
  }

  return {
    inXAt,
    outX: cx + s * localOut * scale,
    yAt: (localY: number) => cy + localY * scale,
  };
}

/**
 * Draws a crisp IEEE/ANSI logic gate symbol centered at (cx, cy) inside the DIP package body.
 * Supports arbitrary scale factor while keeping stroke weight balanced and bubble tangent.
 */
function renderMiniGateInPackage(
  gateType: 'NAND' | 'NOR' | 'NOT' | 'AND' | 'OR' | 'XOR' | 'XNOR',
  cx: number,
  cy: number,
  pointing: 'left' | 'right',
  scale = 1
): React.ReactNode {
  const s = pointing === 'right' ? 1 : -1;
  const stroke = 'var(--sch-gate-stroke)';
  const fill = 'var(--sch-gate-bg)';
  const sw = 1.65 / Math.pow(scale, 0.45);
  const hasBubble =
    gateType === 'NAND' || gateType === 'NOR' || gateType === 'NOT' || gateType === 'XNOR';
  const isOrFamily =
    gateType === 'OR' || gateType === 'NOR' || gateType === 'XOR' || gateType === 'XNOR';
  const isXorFamily = gateType === 'XOR' || gateType === 'XNOR';

  if (gateType === 'NOT') {
    const xBack = -s * 11;
    const xTip = s * 9.8;
    const xBub = s * 12.6;
    return (
      <g transform={`translate(${cx}, ${cy}) scale(${scale})`}>
        <path
          d={`M ${xBack} -9 L ${xTip} 0 L ${xBack} 9 Z`}
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
          strokeLinejoin="round"
        />
        <circle cx={xBub} cy={0} r={2.8} fill={fill} stroke={stroke} strokeWidth={sw} />
      </g>
    );
  }

  if (!isOrFamily) {
    // AND / NAND: flat back at -13*s, semicircle centered at (0,0) with r=11 -> front tip at +11*s
    const xBack = -s * 13;
    const xMid = 0;
    const sweep = pointing === 'right' ? 1 : 0;
    return (
      <g transform={`translate(${cx}, ${cy}) scale(${scale})`}>
        <path
          d={`M ${xBack} -11 L ${xMid} -11 A 11 11 0 0 ${sweep} ${xMid} 11 L ${xBack} 11 Z`}
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
          strokeLinejoin="round"
        />
        {hasBubble && (
          <circle
            cx={s * 13.6}
            cy={0}
            r={2.6}
            fill={fill}
            stroke={stroke}
            strokeWidth={sw}
          />
        )}
      </g>
    );
  }

  // OR / NOR / XOR / XNOR
  const xBack = -s * 13;
  const xTip = s * 12.2;
  return (
    <g transform={`translate(${cx}, ${cy}) scale(${scale})`}>
      {isXorFamily && (
        <path
          d={`M ${xBack - s * 4.2} -11 Q ${xBack + s * 1.3} 0 ${xBack - s * 4.2} 11`}
          fill="none"
          stroke={stroke}
          strokeWidth={sw}
          strokeLinecap="round"
        />
      )}
      <path
        d={`M ${xBack} -11 L ${-s * 3} -11 Q ${s * 7} -10 ${xTip} 0 Q ${s * 7} 10 ${-s * 3} 11 L ${xBack} 11 Q ${xBack + s * 5.5} 0 ${xBack} -11 Z`}
        fill={fill}
        stroke={stroke}
        strokeWidth={sw}
        strokeLinejoin="round"
      />
      {hasBubble && (
        <circle
          cx={s * 14.85}
          cy={0}
          r={2.65}
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
        />
      )}
    </g>
  );
}

/**
 * Reusable IEEE Flip-Flop symbol (D, JK, SR, T) with dynamic clock indicator (>CK),
 * optional negative-edge clock bubble, active-low preset (~PRE) / clear (~CLR) bubbles,
 * non-overlapping center labels, and Q / ~Q output terminals for inside-package schematics.
 */
function renderFlipFlopSymbol(
  x: number,
  y: number,
  w: number,
  h: number,
  typeLabel: string,
  opts?: {
    negEdgeClk?: boolean;
    hasPre?: boolean;
    hasClr?: boolean;
    swapPreClr?: boolean;
    mirrored?: boolean;
    subLabel?: string;
    inLabels?: Array<{ text: string; yOff: number }>;
  }
) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const mirrored = Boolean(opts?.mirrored);
  const topIsClr = Boolean(opts?.swapPreClr);
  const topLabel = topIsClr ? '~CLR' : '~PRE';
  const botLabel = topIsClr ? '~PRE' : '~CLR';
  const showTop = topIsClr ? opts?.hasClr : opts?.hasPre;
  const showBot = topIsClr ? opts?.hasPre : opts?.hasClr;

  return (
    <g>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={3}
        fill="var(--sch-gate-bg)"
        stroke="var(--sch-gate-stroke)"
        strokeWidth={1.6}
      />
      {/* Top & Bottom Async Control Bubbles (~PRE / ~CLR) */}
      {showTop && (
        <g>
          <circle cx={cx - 14} cy={y - 3} r={2.8} fill="var(--sch-gate-bg)" stroke="var(--sch-gate-stroke)" strokeWidth={1.3} />
          <SvgLogicText
            x={cx - 14}
            y={y + 11}
            text={topLabel}
            textAnchor="middle"
            fill="var(--sch-sig-warn)"
            fontSize={6.5}
            fontWeight={700}
            fontFamily="IBM Plex Mono, monospace"
          />
        </g>
      )}
      {showBot && (
        <g>
          <circle cx={cx + 14} cy={y + h + 3} r={2.8} fill="var(--sch-gate-bg)" stroke="var(--sch-gate-stroke)" strokeWidth={1.3} />
          <SvgLogicText
            x={cx + 14}
            y={y + h - 4}
            text={botLabel}
            textAnchor="middle"
            fill="var(--sch-sig-warn)"
            fontSize={6.5}
            fontWeight={700}
            fontFamily="IBM Plex Mono, monospace"
          />
        </g>
      )}
      {/* Clock Triangle on Input Edge */}
      {!mirrored ? (
        <>
          {opts?.negEdgeClk && (
            <circle cx={x - 3} cy={cy} r={2.8} fill="var(--sch-gate-bg)" stroke="var(--sch-gate-stroke)" strokeWidth={1.3} />
          )}
          <polygon
            points={`${x},${cy - 4.5} ${x + 6.5},${cy} ${x},${cy + 4.5}`}
            fill="none"
            stroke="var(--sch-gate-stroke)"
            strokeWidth={1.3}
          />
        </>
      ) : (
        <>
          {opts?.negEdgeClk && (
            <circle cx={x + w + 3} cy={cy} r={2.8} fill="var(--sch-gate-bg)" stroke="var(--sch-gate-stroke)" strokeWidth={1.3} />
          )}
          <polygon
            points={`${x + w},${cy - 4.5} ${x + w - 6.5},${cy} ${x + w},${cy + 4.5}`}
            fill="none"
            stroke="var(--sch-gate-stroke)"
            strokeWidth={1.3}
          />
        </>
      )}
      {/* Optional Input Terminal Labels */}
      {opts?.inLabels?.map((lbl) => (
        <text
          key={lbl.text}
          x={mirrored ? x + w - 6 : x + 6}
          y={y + lbl.yOff + 3}
          textAnchor={mirrored ? 'end' : 'start'}
          fill="var(--sch-sig-in)"
          fontSize={7.2}
          fontWeight={700}
          fontFamily="IBM Plex Mono, monospace"
        >
          {lbl.text}
        </text>
      ))}
      {/* Center Flip-Flop Identifier */}
      <text
        x={cx}
        y={opts?.subLabel ? cy - 2 : cy + 3}
        textAnchor="middle"
        fill="var(--sch-ink)"
        fontSize={8.2}
        fontWeight={700}
        fontFamily="IBM Plex Mono, monospace"
      >
        {typeLabel}
      </text>
      {opts?.subLabel && (
        <text
          x={cx}
          y={cy + 9}
          textAnchor="middle"
          fill="var(--sch-ink-muted)"
          fontSize={6.5}
          fontWeight={700}
          fontFamily="IBM Plex Mono, monospace"
        >
          {opts.subLabel}
        </text>
      )}
      {/* Q and ~Q Output Indicators */}
      <text
        x={mirrored ? x + 5 : x + w - 5}
        y={y + 15}
        textAnchor={mirrored ? 'start' : 'end'}
        fill="var(--sch-sig-out)"
        fontSize={7.4}
        fontWeight={700}
        fontFamily="IBM Plex Mono, monospace"
      >
        Q
      </text>
      <circle
        cx={mirrored ? x - 2.8 : x + w + 2.8}
        cy={y + h - 12}
        r={2.6}
        fill="var(--sch-gate-bg)"
        stroke="var(--sch-gate-stroke)"
        strokeWidth={1.3}
      />
      <SvgLogicText
        x={mirrored ? x + 5 : x + w - 5}
        y={y + h - 9}
        text="~Q"
        textAnchor={mirrored ? 'start' : 'end'}
        fill="var(--sch-sig-out)"
        fontSize={7.2}
        fontWeight={700}
        fontFamily="IBM Plex Mono, monospace"
      />
    </g>
  );
}

interface ArchStageBox {
  heading: string;
  subline: string;
  footer?: string;
  y: number;
  h: number;
}

interface ArchPinLink {
  pin: number;
  stageIdx: number;
  role: 'in' | 'out' | 'ctl' | 'bidir';
}

/**
 * Renders clean, datasheet-grade architectural functional stage blocks (matching ICInternalDiagram's
 * visual polish) connected by nested, collision-free orthogonal Manhattan traces inside the DIP cavity.
 */
function renderArchStagePackage(
  stages: ArchStageBox[],
  links: ArchPinLink[],
  half: number,
  bodyX: number,
  bodyRight: number,
  cx: number,
  pinY: (p: number) => number,
  interStageArrows = true
): React.ReactNode {
  const gutter = 64;
  const stageX = bodyX + gutter;
  const stageW = bodyRight - bodyX - gutter * 2;
  const stageRight = stageX + stageW;

  const strokeForRole = (role: ArchPinLink['role']) =>
    role === 'out' || role === 'bidir'
      ? 'var(--sch-wire-out)'
      : role === 'ctl'
      ? 'var(--sch-wire-ctl)'
      : 'var(--sch-wire-in)';

  const leftLinks = links.filter((l) => l.pin <= half);
  const rightLinks = links.filter((l) => l.pin > half);

  const routeSideLinks = (sideLinks: ArchPinLink[], side: 'left' | 'right') => {
    const pinEdgeX = side === 'left' ? bodyX : bodyRight;
    const blockEdgeX = side === 'left' ? stageX : stageRight;

    // Classify every link as direct horizontal (within stage body below the 21px header),
    // routing downward into top ports, or routing upward into bottom ports.
    const aboveByStage = new Map<number, ArchPinLink[]>();
    const belowByStage = new Map<number, ArchPinLink[]>();
    const directLinks: Array<{ lnk: ArchPinLink; py: number }> = [];

    for (const lnk of sideLinks) {
      const st = stages[lnk.stageIdx] ?? stages[0];
      const py = pinY(lnk.pin);
      const minPortY = st.y + 28;
      const maxPortY = st.y + st.h - 10;
      if (py >= minPortY && py <= maxPortY) {
        directLinks.push({ lnk, py });
      } else if (py < minPortY) {
        const list = aboveByStage.get(lnk.stageIdx) ?? [];
        list.push(lnk);
        aboveByStage.set(lnk.stageIdx, list);
      } else {
        const list = belowByStage.get(lnk.stageIdx) ?? [];
        list.push(lnk);
        belowByStage.set(lnk.stageIdx, list);
      }
    }

    const totalJogs =
      Array.from(aboveByStage.values()).reduce((acc, a) => acc + a.length, 0) +
      Array.from(belowByStage.values()).reduce((acc, a) => acc + a.length, 0);

    const usableGutter = gutter - 20; // keep lanes strictly outside stage border
    const laneStep = totalJogs > 1 ? Math.min(7.5, usableGutter / (totalJogs - 1)) : 0;

    type RoutedTrace = { lnk: ArchPinLink; py: number; portY: number; d: string };
    const traces: RoutedTrace[] = [];
    let globalJogIdx = 0;

    // 1. Direct horizontal traces
    for (const { lnk, py } of directLinks) {
      traces.push({
        lnk,
        py,
        portY: py,
        d: `M ${pinEdgeX} ${py} L ${blockEdgeX} ${py}`,
      });
    }

    // 2. Above-stage traces: sort top-to-bottom so highest pin gets outermost lane & topmost port (zero crossing)
    const stageIndices = Array.from(new Set([...aboveByStage.keys(), ...belowByStage.keys()])).sort(
      (a, b) => a - b
    );
    for (const sIdx of stageIndices) {
      const st = stages[sIdx] ?? stages[0];
      const minPortY = st.y + 28;
      const maxPortY = st.y + st.h - 10;

      const above = (aboveByStage.get(sIdx) ?? []).sort((a, b) => pinY(a.pin) - pinY(b.pin));
      const aboveSpacing = above.length > 1 ? Math.min(9, (maxPortY - minPortY) * 0.45 / above.length) : 0;
      above.forEach((lnk, idx) => {
        const py = pinY(lnk.pin);
        const portY = minPortY + idx * aboveSpacing;
        const laneOffset = 12 + globalJogIdx * laneStep;
        globalJogIdx += 1;
        const laneX = side === 'left' ? bodyX + laneOffset : bodyRight - laneOffset;
        traces.push({
          lnk,
          py,
          portY,
          d: `M ${pinEdgeX} ${py} L ${laneX} ${py} L ${laneX} ${portY} L ${blockEdgeX} ${portY}`,
        });
      });

      const below = (belowByStage.get(sIdx) ?? []).sort((a, b) => pinY(b.pin) - pinY(a.pin));
      const belowSpacing = below.length > 1 ? Math.min(9, (maxPortY - minPortY) * 0.45 / below.length) : 0;
      below.forEach((lnk, idx) => {
        const py = pinY(lnk.pin);
        const portY = maxPortY - idx * belowSpacing;
        const laneOffset = 12 + globalJogIdx * laneStep;
        globalJogIdx += 1;
        const laneX = side === 'left' ? bodyX + laneOffset : bodyRight - laneOffset;
        traces.push({
          lnk,
          py,
          portY,
          d: `M ${pinEdgeX} ${py} L ${laneX} ${py} L ${laneX} ${portY} L ${blockEdgeX} ${portY}`,
        });
      });
    }

    return traces.map(({ lnk, py, portY, d }) => {
      const wireColor = strokeForRole(lnk.role);
      return (
        <g key={`${side}-${lnk.pin}`}>
          <path d={d} fill="none" stroke={wireColor} strokeWidth={1.45} />
          <circle cx={blockEdgeX} cy={portY} r={2.3} fill={wireColor} />
          {lnk.role === 'bidir' && (
            <polygon
              points={
                side === 'left'
                  ? `${bodyX + 12},${py - 3.6} ${bodyX + 12},${py + 3.6} ${bodyX + 5},${py}`
                  : `${bodyRight - 12},${py - 3.6} ${bodyRight - 12},${py + 3.6} ${bodyRight - 5},${py}`
              }
              fill="var(--sch-gate-bg)"
              stroke={wireColor}
              strokeWidth={1.1}
            />
          )}
        </g>
      );
    });
  };

  return (
    <g>
      {/* Clean Nested Orthogonal Pin Traces */}
      {routeSideLinks(leftLinks, 'left')}
      {routeSideLinks(rightLinks, 'right')}

      {/* Inter-Stage Flow Arrows */}
      {interStageArrows &&
        stages.slice(0, -1).map((st, idx) => {
          const next = stages[idx + 1];
          const y1 = st.y + st.h;
          const y2 = next.y;
          if (y2 - y1 < 8) return null;
          return (
            <g key={`flow-${idx}`}>
              <line x1={cx} y1={y1} x2={cx} y2={y2 - 3} stroke="var(--sch-wire-in)" strokeWidth={1.6} />
              <polygon points={`${cx - 3.5},${y2 - 5} ${cx + 3.5},${y2 - 5} ${cx},${y2}`} fill="var(--sch-wire-in)" />
            </g>
          );
        })}

      {/* Structured Functional Stage Cards */}
      {stages.map((st, idx) => (
        <g key={`stage-${idx}`}>
          <rect
            x={stageX}
            y={st.y}
            width={stageW}
            height={st.h}
            rx={4}
            fill="var(--sch-stage-bg)"
            stroke="var(--sch-stage-stroke)"
            strokeWidth={1.4}
          />
          <rect
            x={stageX}
            y={st.y}
            width={stageW}
            height={21}
            rx={3.5}
            fill="var(--sch-stage-header)"
          />
          <line
            x1={stageX}
            y1={st.y + 21}
            x2={stageRight}
            y2={st.y + 21}
            stroke="var(--sch-stage-divider)"
            strokeWidth={1}
          />
          <SvgLogicText
            x={cx}
            y={st.y + 13.8}
            text={st.heading}
            textAnchor="middle"
            fill="var(--sch-ink)"
            fontSize={7.6}
            fontWeight={700}
            fontFamily="IBM Plex Mono, monospace"
          />
          <SvgLogicText
            x={cx}
            y={st.footer ? st.y + 21 + (st.h - 21) * 0.42 : st.y + 21 + (st.h - 21) * 0.56}
            text={st.subline}
            textAnchor="middle"
            fill="var(--sch-ink-secondary)"
            fontSize={6.8}
            fontWeight={600}
            fontFamily="IBM Plex Mono, monospace"
          />
          {st.footer && (
            <SvgLogicText
              x={cx}
              y={st.y + 21 + (st.h - 21) * 0.74}
              text={st.footer}
              textAnchor="middle"
              fill="var(--sch-sig-in)"
              fontSize={6.6}
              fontWeight={700}
              fontFamily="IBM Plex Mono, monospace"
            />
          )}
        </g>
      ))}
    </g>
  );
}

/**
 * Full-height DIP Package Pinout & Internal Pin-Wired Diagram rendered right beside the
 * Pin Configuration Table so both cards have balanced visual weight and show cleanly how
 * every physical pin maps inside the IC.
 */
const DIPPinoutDiagram: React.FC<{ ic: ICDefinition }> = ({ ic }) => {
  const half = ic.pinCount / 2;
  const rowH = 58;
  const topPad = 36;
  const botPad = 34;
  const bodyH = (half - 1) * rowH + 56;
  const svgH = bodyH + topPad + botPad;
  const svgW = 548;
  const bodyX = 104;
  const bodyW = 340;
  const bodyRight = bodyX + bodyW; // 444
  const cx = svgW / 2; // 274

  const pinY = (pinNum: number): number => {
    if (pinNum <= half) {
      return topPad + 28 + (pinNum - 1) * rowH;
    }
    const rightIdx = ic.pinCount - pinNum;
    return topPad + 28 + rightIdx * rowH;
  };

  const pinColor = (dir: string) =>
    dir === 'power-vcc'
      ? 'var(--sch-accent)'
      : dir === 'power-gnd'
      ? 'var(--sch-ink-muted)'
      : dir === 'output' || dir === 'open-collector' || dir === 'bidirectional'
      ? 'var(--sch-sig-out)'
      : 'var(--sch-sig-in)';

  // Render internal gate-level, flip-flop, or datasheet stage schematics for all 25 ICs
  const renderInternalGateWiring = () => {
    const p = ic.partNumber;
    const wireIn = 'var(--sch-wire-in)';
    const wireOut = 'var(--sch-wire-out)';
    const wireInternal = 'var(--sch-wire-ctl)';

    // 1. Standard Quad 2-Input Gates: 7400 (NAND), 7408 (AND), 7432 (OR), 7486 (XOR)
    if (p === '7400' || p === '7408' || p === '7432' || p === '7486') {
      const gType =
        p === '7400' ? 'NAND' : p === '7408' ? 'AND' : p === '7432' ? 'OR' : 'XOR';
      const gateScale = 1.6;
      const leftPairs = [
        { inA: 1, inB: 2, outY: 3, gx: bodyX + 102, gy: (pinY(1) + pinY(2)) / 2 + 8 },
        { inA: 4, inB: 5, outY: 6, gx: bodyX + 102, gy: (pinY(4) + pinY(5)) / 2 + 8 },
      ];
      const rightPairs = [
        { inA: 13, inB: 12, outY: 11, gx: bodyRight - 102, gy: (pinY(13) + pinY(12)) / 2 + 8 },
        { inA: 10, inB: 9, outY: 8, gx: bodyRight - 102, gy: (pinY(10) + pinY(9)) / 2 + 8 },
      ];

      return (
        <g>
          {leftPairs.map((g, idx) => {
            const yA = pinY(g.inA);
            const yB = pinY(g.inB);
            const yOut = pinY(g.outY);
            const ports = getMiniGatePorts(gType, g.gx, g.gy, 'right', gateScale);
            const inTopY = ports.yAt(-5);
            const inBotY = ports.yAt(5);
            const inX = ports.inXAt(5);
            const outTurnX = g.gx + 46;
            return (
              <g key={`lg-${idx}`}>
                <path
                  d={`M ${bodyX} ${yA} L ${bodyX + 42} ${yA} L ${bodyX + 42} ${inTopY} L ${inX} ${inTopY}`}
                  fill="none"
                  stroke={wireIn}
                  strokeWidth={1.7}
                />
                <path
                  d={`M ${bodyX} ${yB} L ${bodyX + 24} ${yB} L ${bodyX + 24} ${inBotY} L ${inX} ${inBotY}`}
                  fill="none"
                  stroke={wireIn}
                  strokeWidth={1.7}
                />
                <path
                  d={`M ${ports.outX} ${g.gy} L ${outTurnX} ${g.gy} L ${outTurnX} ${yOut} L ${bodyX} ${yOut}`}
                  fill="none"
                  stroke={wireOut}
                  strokeWidth={1.85}
                />
                {renderMiniGateInPackage(gType, g.gx, g.gy, 'right', gateScale)}
              </g>
            );
          })}

          {rightPairs.map((g, idx) => {
            const yA = pinY(g.inA);
            const yB = pinY(g.inB);
            const yOut = pinY(g.outY);
            const ports = getMiniGatePorts(gType, g.gx, g.gy, 'left', gateScale);
            const inTopY = ports.yAt(-5);
            const inBotY = ports.yAt(5);
            const inX = ports.inXAt(5);
            const outTurnX = g.gx - 46;
            return (
              <g key={`rg-${idx}`}>
                <path
                  d={`M ${bodyRight} ${yA} L ${bodyRight - 42} ${yA} L ${bodyRight - 42} ${inTopY} L ${inX} ${inTopY}`}
                  fill="none"
                  stroke={wireIn}
                  strokeWidth={1.7}
                />
                <path
                  d={`M ${bodyRight} ${yB} L ${bodyRight - 24} ${yB} L ${bodyRight - 24} ${inBotY} L ${inX} ${inBotY}`}
                  fill="none"
                  stroke={wireIn}
                  strokeWidth={1.7}
                />
                <path
                  d={`M ${ports.outX} ${g.gy} L ${outTurnX} ${g.gy} L ${outTurnX} ${yOut} L ${bodyRight} ${yOut}`}
                  fill="none"
                  stroke={wireOut}
                  strokeWidth={1.85}
                />
                {renderMiniGateInPackage(gType, g.gx, g.gy, 'left', gateScale)}
              </g>
            );
          })}
        </g>
      );
    }

    // 2. 7402 Quad 2-Input NOR (Reversed pinout: 2,3->1; 5,6->4; 12,11->13; 9,8->10)
    if (p === '7402') {
      const gateScale = 1.6;
      const leftPairs = [
        { inA: 2, inB: 3, outY: 1, gx: bodyX + 102, gy: (pinY(2) + pinY(3)) / 2 - 8 },
        { inA: 5, inB: 6, outY: 4, gx: bodyX + 102, gy: (pinY(5) + pinY(6)) / 2 - 8 },
      ];
      const rightPairs = [
        { inA: 12, inB: 11, outY: 13, gx: bodyRight - 102, gy: (pinY(12) + pinY(11)) / 2 - 8 },
        { inA: 9, inB: 8, outY: 10, gx: bodyRight - 102, gy: (pinY(9) + pinY(8)) / 2 - 8 },
      ];
      return (
        <g>
          {leftPairs.map((g, idx) => {
            const yA = pinY(g.inA);
            const yB = pinY(g.inB);
            const yOut = pinY(g.outY);
            const ports = getMiniGatePorts('NOR', g.gx, g.gy, 'right', gateScale);
            const inTopY = ports.yAt(-5);
            const inBotY = ports.yAt(5);
            const inX = ports.inXAt(5);
            const outTurnX = g.gx + 46;
            return (
              <g key={`nor-l-${idx}`}>
                <path
                  d={`M ${bodyX} ${yA} L ${bodyX + 24} ${yA} L ${bodyX + 24} ${inTopY} L ${inX} ${inTopY}`}
                  fill="none"
                  stroke={wireIn}
                  strokeWidth={1.7}
                />
                <path
                  d={`M ${bodyX} ${yB} L ${bodyX + 42} ${yB} L ${bodyX + 42} ${inBotY} L ${inX} ${inBotY}`}
                  fill="none"
                  stroke={wireIn}
                  strokeWidth={1.7}
                />
                <path
                  d={`M ${ports.outX} ${g.gy} L ${outTurnX} ${g.gy} L ${outTurnX} ${yOut} L ${bodyX} ${yOut}`}
                  fill="none"
                  stroke={wireOut}
                  strokeWidth={1.85}
                />
                {renderMiniGateInPackage('NOR', g.gx, g.gy, 'right', gateScale)}
              </g>
            );
          })}
          {rightPairs.map((g, idx) => {
            const yA = pinY(g.inA);
            const yB = pinY(g.inB);
            const yOut = pinY(g.outY);
            const ports = getMiniGatePorts('NOR', g.gx, g.gy, 'left', gateScale);
            const inTopY = ports.yAt(-5);
            const inBotY = ports.yAt(5);
            const inX = ports.inXAt(5);
            const outTurnX = g.gx - 46;
            return (
              <g key={`nor-r-${idx}`}>
                <path
                  d={`M ${bodyRight} ${yA} L ${bodyRight - 24} ${yA} L ${bodyRight - 24} ${inTopY} L ${inX} ${inTopY}`}
                  fill="none"
                  stroke={wireIn}
                  strokeWidth={1.7}
                />
                <path
                  d={`M ${bodyRight} ${yB} L ${bodyRight - 42} ${yB} L ${bodyRight - 42} ${inBotY} L ${inX} ${inBotY}`}
                  fill="none"
                  stroke={wireIn}
                  strokeWidth={1.7}
                />
                <path
                  d={`M ${ports.outX} ${g.gy} L ${outTurnX} ${g.gy} L ${outTurnX} ${yOut} L ${bodyRight} ${yOut}`}
                  fill="none"
                  stroke={wireOut}
                  strokeWidth={1.85}
                />
                {renderMiniGateInPackage('NOR', g.gx, g.gy, 'left', gateScale)}
              </g>
            );
          })}
        </g>
      );
    }

    // 3. 4077 Quad CMOS XNOR (G1: 1,2->3; G2: 5,6->4; G3: 8,9->10; G4: 12,13->11)
    if (p === '4077') {
      const gateScale = 1.6;
      const leftGates = [
        { inA: 1, inB: 2, outY: 3, gx: bodyX + 102, gy: (pinY(1) + pinY(2)) / 2 + 8 },
        { inA: 5, inB: 6, outY: 4, gx: bodyX + 102, gy: (pinY(5) + pinY(6)) / 2 - 8 },
      ];
      const rightGates = [
        { inA: 13, inB: 12, outY: 11, gx: bodyRight - 102, gy: (pinY(13) + pinY(12)) / 2 + 8 },
        { inA: 9, inB: 8, outY: 10, gx: bodyRight - 102, gy: (pinY(9) + pinY(8)) / 2 - 8 },
      ];
      return (
        <g>
          {leftGates.map((g, idx) => {
            const ports = getMiniGatePorts('XNOR', g.gx, g.gy, 'right', gateScale);
            const inTopY = ports.yAt(-5);
            const inBotY = ports.yAt(5);
            const inX = ports.inXAt(5);
            const outTurnX = g.gx + 46;
            return (
              <g key={`xnor-l-${idx}`}>
                <path
                  d={`M ${bodyX} ${pinY(g.inA)} L ${bodyX + 26} ${pinY(g.inA)} L ${bodyX + 26} ${inTopY} L ${inX} ${inTopY}`}
                  fill="none"
                  stroke={wireIn}
                  strokeWidth={1.7}
                />
                <path
                  d={`M ${bodyX} ${pinY(g.inB)} L ${bodyX + 42} ${pinY(g.inB)} L ${bodyX + 42} ${inBotY} L ${inX} ${inBotY}`}
                  fill="none"
                  stroke={wireIn}
                  strokeWidth={1.7}
                />
                <path
                  d={`M ${ports.outX} ${g.gy} L ${outTurnX} ${g.gy} L ${outTurnX} ${pinY(g.outY)} L ${bodyX} ${pinY(g.outY)}`}
                  fill="none"
                  stroke={wireOut}
                  strokeWidth={1.85}
                />
                {renderMiniGateInPackage('XNOR', g.gx, g.gy, 'right', gateScale)}
              </g>
            );
          })}
          {rightGates.map((g, idx) => {
            const ports = getMiniGatePorts('XNOR', g.gx, g.gy, 'left', gateScale);
            const inTopY = ports.yAt(-5);
            const inBotY = ports.yAt(5);
            const inX = ports.inXAt(5);
            const outTurnX = g.gx - 46;
            return (
              <g key={`xnor-r-${idx}`}>
                <path
                  d={`M ${bodyRight} ${pinY(g.inA)} L ${bodyRight - 26} ${pinY(g.inA)} L ${bodyRight - 26} ${inTopY} L ${inX} ${inTopY}`}
                  fill="none"
                  stroke={wireIn}
                  strokeWidth={1.7}
                />
                <path
                  d={`M ${bodyRight} ${pinY(g.inB)} L ${bodyRight - 42} ${pinY(g.inB)} L ${bodyRight - 42} ${inBotY} L ${inX} ${inBotY}`}
                  fill="none"
                  stroke={wireIn}
                  strokeWidth={1.7}
                />
                <path
                  d={`M ${ports.outX} ${g.gy} L ${outTurnX} ${g.gy} L ${outTurnX} ${pinY(g.outY)} L ${bodyRight} ${pinY(g.outY)}`}
                  fill="none"
                  stroke={wireOut}
                  strokeWidth={1.85}
                />
                {renderMiniGateInPackage('XNOR', g.gx, g.gy, 'left', gateScale)}
              </g>
            );
          })}
        </g>
      );
    }

    // 4. 7404 Hex Inverter (6 NOT gates)
    if (p === '7404') {
      const gateScale = 1.55;
      const leftNot = [
        { inP: 1, outP: 2 },
        { inP: 3, outP: 4 },
        { inP: 5, outP: 6 },
      ];
      const rightNot = [
        { inP: 13, outP: 12 },
        { inP: 11, outP: 10 },
        { inP: 9, outP: 8 },
      ];
      const gxL = bodyX + 102;
      const gxR = bodyRight - 102;
      return (
        <g>
          {leftNot.map((g, idx) => {
            const yIn = pinY(g.inP);
            const yOut = pinY(g.outP);
            const gy = (yIn + yOut) / 2;
            const gx = gxL;
            const ports = getMiniGatePorts('NOT', gx, gy, 'right', gateScale);
            return (
              <g key={`not-l-${idx}`}>
                <path
                  d={`M ${bodyX} ${yIn} L ${gx - 38} ${yIn} L ${gx - 38} ${gy} L ${ports.inXAt(0)} ${gy}`}
                  fill="none"
                  stroke={wireIn}
                  strokeWidth={1.7}
                />
                <path
                  d={`M ${ports.outX} ${gy} L ${gx + 44} ${gy} L ${gx + 44} ${yOut} L ${bodyX} ${yOut}`}
                  fill="none"
                  stroke={wireOut}
                  strokeWidth={1.85}
                />
                {renderMiniGateInPackage('NOT', gx, gy, 'right', gateScale)}
              </g>
            );
          })}
          {rightNot.map((g, idx) => {
            const yIn = pinY(g.inP);
            const yOut = pinY(g.outP);
            const gy = (yIn + yOut) / 2;
            const gx = gxR;
            const ports = getMiniGatePorts('NOT', gx, gy, 'left', gateScale);
            return (
              <g key={`not-r-${idx}`}>
                <path
                  d={`M ${bodyRight} ${yIn} L ${gx + 38} ${yIn} L ${gx + 38} ${gy} L ${ports.inXAt(0)} ${gy}`}
                  fill="none"
                  stroke={wireIn}
                  strokeWidth={1.7}
                />
                <path
                  d={`M ${ports.outX} ${gy} L ${gx - 44} ${gy} L ${gx - 44} ${yOut} L ${bodyRight} ${yOut}`}
                  fill="none"
                  stroke={wireOut}
                  strokeWidth={1.85}
                />
                {renderMiniGateInPackage('NOT', gx, gy, 'left', gateScale)}
              </g>
            );
          })}
        </g>
      );
    }

    // 5. 7410 (Triple 3-Input NAND), 7411 (Triple 3-Input AND) & 7427 (Triple 3-Input NOR)
    // G1 placed at y=(pinY(1)+pinY(2))/2 so Pin 13 routes cleanly below G1 without colliding with G1->12 output trace
    if (p === '7410' || p === '7411' || p === '7427') {
      const gType = p === '7410' ? 'NAND' : p === '7411' ? 'AND' : 'NOR';
      const gateScale = 1.55;
      const g1x = cx;
      const g1y = (pinY(1) + pinY(2)) / 2; // 93 (strictly above Pin 13 at 122)
      const g2x = bodyX + 102;
      const g2y = pinY(4);
      const g3x = bodyRight - 102;
      const g3y = pinY(10);

      const p1 = getMiniGatePorts(gType, g1x, g1y, 'right', gateScale);
      const p2 = getMiniGatePorts(gType, g2x, g2y, 'right', gateScale);
      const p3 = getMiniGatePorts(gType, g3x, g3y, 'left', gateScale);

      return (
        <g>
          {/* Gate 1: Pins 1, 2 (left) + Pin 13 (right) -> Pin 12 (right) */}
          <path
            d={`M ${bodyX} ${pinY(1)} L ${g1x - 42} ${pinY(1)} L ${g1x - 42} ${p1.yAt(-6)} L ${p1.inXAt(-6)} ${p1.yAt(-6)}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.7}
          />
          <path
            d={`M ${bodyX} ${pinY(2)} L ${g1x - 42} ${pinY(2)} L ${g1x - 42} ${p1.yAt(0)} L ${p1.inXAt(0)} ${p1.yAt(0)}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.7}
          />
          <path
            d={`M ${bodyRight} ${pinY(13)} L ${g1x - 32} ${pinY(13)} L ${g1x - 32} ${p1.yAt(6)} L ${p1.inXAt(6)} ${p1.yAt(6)}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.7}
          />
          <path
            d={`M ${p1.outX} ${g1y} L ${g1x + 56} ${g1y} L ${g1x + 56} ${pinY(12)} L ${bodyRight} ${pinY(12)}`}
            fill="none"
            stroke={wireOut}
            strokeWidth={1.85}
          />
          {renderMiniGateInPackage(gType, g1x, g1y, 'right', gateScale)}

          {/* Gate 2: Pins 3, 4, 5 (left) -> Pin 6 (left) */}
          <path
            d={`M ${bodyX} ${pinY(3)} L ${bodyX + 34} ${pinY(3)} L ${bodyX + 34} ${p2.yAt(-6)} L ${p2.inXAt(-6)} ${p2.yAt(-6)}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.7}
          />
          <path
            d={`M ${bodyX} ${pinY(4)} L ${p2.inXAt(0)} ${pinY(4)}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.7}
          />
          <path
            d={`M ${bodyX} ${pinY(5)} L ${bodyX + 34} ${pinY(5)} L ${bodyX + 34} ${p2.yAt(6)} L ${p2.inXAt(6)} ${p2.yAt(6)}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.7}
          />
          <path
            d={`M ${p2.outX} ${g2y} L ${g2x + 46} ${g2y} L ${g2x + 46} ${pinY(6)} L ${bodyX} ${pinY(6)}`}
            fill="none"
            stroke={wireOut}
            strokeWidth={1.85}
          />
          {renderMiniGateInPackage(gType, g2x, g2y, 'right', gateScale)}

          {/* Gate 3: Pins 11, 10, 9 (right) -> Pin 8 (right) */}
          <path
            d={`M ${bodyRight} ${pinY(11)} L ${bodyRight - 34} ${pinY(11)} L ${bodyRight - 34} ${p3.yAt(-6)} L ${p3.inXAt(-6)} ${p3.yAt(-6)}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.7}
          />
          <path
            d={`M ${bodyRight} ${pinY(10)} L ${p3.inXAt(0)} ${pinY(10)}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.7}
          />
          <path
            d={`M ${bodyRight} ${pinY(9)} L ${bodyRight - 34} ${pinY(9)} L ${bodyRight - 34} ${p3.yAt(6)} L ${p3.inXAt(6)} ${p3.yAt(6)}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.7}
          />
          <path
            d={`M ${p3.outX} ${g3y} L ${g3x - 46} ${g3y} L ${g3x - 46} ${pinY(8)} L ${bodyRight} ${pinY(8)}`}
            fill="none"
            stroke={wireOut}
            strokeWidth={1.85}
          />
          {renderMiniGateInPackage(gType, g3x, g3y, 'left', gateScale)}
        </g>
      );
    }

    // 6. 7420 Dual 4-Input NAND
    if (p === '7420') {
      const gateScale = 1.7;
      const g1x = bodyX + 104;
      const g1y = pinY(3);
      const g2x = bodyRight - 104;
      const g2y = pinY(11);
      const p1 = getMiniGatePorts('NAND', g1x, g1y, 'right', gateScale);
      const p2 = getMiniGatePorts('NAND', g2x, g2y, 'left', gateScale);
      return (
        <g>
          {[1, 2, 4, 5].map((pin, idx) => {
            const offsets = [-7.5, -2.5, 2.5, 7.5];
            const localY = offsets[idx];
            const xTurn = bodyX + 20 + idx * 9;
            return (
              <path
                key={pin}
                d={`M ${bodyX} ${pinY(pin)} L ${xTurn} ${pinY(pin)} L ${xTurn} ${p1.yAt(localY)} L ${p1.inXAt(localY)} ${p1.yAt(localY)}`}
                fill="none"
                stroke={wireIn}
                strokeWidth={1.65}
              />
            );
          })}
          <path
            d={`M ${p1.outX} ${g1y} L ${g1x + 48} ${g1y} L ${g1x + 48} ${pinY(6)} L ${bodyX} ${pinY(6)}`}
            fill="none"
            stroke={wireOut}
            strokeWidth={1.85}
          />
          {renderMiniGateInPackage('NAND', g1x, g1y, 'right', gateScale)}

          {[13, 12, 10, 9].map((pin, idx) => {
            const offsets = [-7.5, -2.5, 2.5, 7.5];
            const localY = offsets[idx];
            const xTurn = bodyRight - 20 - idx * 9;
            return (
              <path
                key={pin}
                d={`M ${bodyRight} ${pinY(pin)} L ${xTurn} ${pinY(pin)} L ${xTurn} ${p2.yAt(localY)} L ${p2.inXAt(localY)} ${p2.yAt(localY)}`}
                fill="none"
                stroke={wireIn}
                strokeWidth={1.65}
              />
            );
          })}
          <path
            d={`M ${p2.outX} ${g2y} L ${g2x - 48} ${g2y} L ${g2x - 48} ${pinY(8)} L ${bodyRight} ${pinY(8)}`}
            fill="none"
            stroke={wireOut}
            strokeWidth={1.85}
          />
          {renderMiniGateInPackage('NAND', g2x, g2y, 'left', gateScale)}
        </g>
      );
    }

    // 7. 7474 Dual D Positive-Edge Flip-Flop — Zero-crossing symmetric half-chip architecture
    if (p === '7474') {
      const ffW = 90;
      const ffH = 104;
      const ff1X = bodyX + 54; // 158..248
      const ff1Y = topPad + 46; // 82..186
      const ff1Cx = ff1X + ffW / 2;

      const ff2X = bodyRight - 54 - ffW; // 300..390
      const ff2Y = topPad + 180; // 216..320
      const ff2Cx = ff2X + ffW / 2;

      return (
        <g>
          {/* D-FF 1 (Top-Left, pins 1..6): ~CLR top, D/CLK left, ~PRE bottom, Q/~Q exit right and loop cleanly */}
          <path
            d={`M ${bodyX} ${pinY(1)} L ${ff1Cx - 14} ${pinY(1)} L ${ff1Cx - 14} ${ff1Y - 6}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.5}
          />
          <path
            d={`M ${bodyX} ${pinY(2)} L ${ff1X - 20} ${pinY(2)} L ${ff1X - 20} ${ff1Y + 26} L ${ff1X} ${ff1Y + 26}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.55}
          />
          <path
            d={`M ${bodyX} ${pinY(3)} L ${ff1X - 12} ${pinY(3)} L ${ff1X - 12} ${ff1Y + ffH / 2} L ${ff1X} ${ff1Y + ffH / 2}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.55}
          />
          <path
            d={`M ${bodyX} ${pinY(4)} L ${ff1Cx + 14} ${pinY(4)} L ${ff1Cx + 14} ${ff1Y + ffH + 6}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.5}
          />
          <path
            d={`M ${ff1X + ffW} ${ff1Y + 13} L ${ff1X + ffW + 10} ${ff1Y + 13} L ${ff1X + ffW + 10} ${ff1Y + ffH + 74} L ${bodyX + 26} ${ff1Y + ffH + 74} L ${bodyX + 26} ${pinY(5)} L ${bodyX} ${pinY(5)}`}
            fill="none"
            stroke={wireOut}
            strokeWidth={1.6}
          />
          <path
            d={`M ${ff1X + ffW + 6} ${ff1Y + ffH - 12} L ${ff1X + ffW + 18} ${ff1Y + ffH - 12} L ${ff1X + ffW + 18} ${pinY(6)} L ${bodyX} ${pinY(6)}`}
            fill="none"
            stroke={wireOut}
            strokeWidth={1.6}
          />
          {renderFlipFlopSymbol(ff1X, ff1Y, ffW, ffH, 'D-FF 1', {
            hasPre: true,
            hasClr: true,
            swapPreClr: true,
            subLabel: 'POS-EDGE',
            inLabels: [{ text: '1D', yOff: 26 }],
          })}

          {/* D-FF 2 (Bottom-Right mirrored, pins 13..8): ~CLR top, D/CLK right, ~PRE bottom, Q/~Q exit left */}
          <path
            d={`M ${bodyRight} ${pinY(13)} L ${ff2Cx - 14} ${pinY(13)} L ${ff2Cx - 14} ${ff2Y - 6}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.5}
          />
          <path
            d={`M ${bodyRight} ${pinY(12)} L ${ff2X + ffW + 14} ${pinY(12)} L ${ff2X + ffW + 14} ${ff2Y + 26} L ${ff2X + ffW} ${ff2Y + 26}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.55}
          />
          <path
            d={`M ${bodyRight} ${pinY(11)} L ${ff2X + ffW + 24} ${pinY(11)} L ${ff2X + ffW + 24} ${ff2Y + ffH / 2} L ${ff2X + ffW} ${ff2Y + ffH / 2}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.55}
          />
          <path
            d={`M ${bodyRight} ${pinY(10)} L ${ff2X + ffW + 34} ${pinY(10)} L ${ff2X + ffW + 34} ${ff2Y + ffH + 14} L ${ff2Cx + 14} ${ff2Y + ffH + 14} L ${ff2Cx + 14} ${ff2Y + ffH + 6}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.5}
          />
          <path
            d={`M ${ff2X} ${ff2Y + 13} L ${ff2X - 12} ${ff2Y + 13} L ${ff2X - 12} ${pinY(9) + 14} L ${bodyRight - 28} ${pinY(9) + 14} L ${bodyRight - 28} ${pinY(9)} L ${bodyRight} ${pinY(9)}`}
            fill="none"
            stroke={wireOut}
            strokeWidth={1.6}
          />
          <path
            d={`M ${ff2X - 6} ${ff2Y + ffH - 12} L ${ff2X - 20} ${ff2Y + ffH - 12} L ${ff2X - 20} ${pinY(8)} L ${bodyRight} ${pinY(8)}`}
            fill="none"
            stroke={wireOut}
            strokeWidth={1.6}
          />
          {renderFlipFlopSymbol(ff2X, ff2Y, ffW, ffH, 'D-FF 2', {
            hasPre: true,
            hasClr: true,
            swapPreClr: true,
            mirrored: true,
            subLabel: 'POS-EDGE',
            inLabels: [{ text: '2D', yOff: 26 }],
          })}
        </g>
      );
    }

    // 8. 7476 Dual JK Master-Slave Flip-Flop — Clean orthogonal channels around JK-FF 1 & JK-FF 2
    if (p === '7476') {
      const ffW = 94;
      const ffH = 114;
      const ffX = cx - ffW / 2; // 227..321
      const ff1Y = topPad + 56; // 92..206
      const ff2Y = topPad + 270; // 306..420
      return (
        <g>
          {/* JK-FF 1: 1CLK(1), ~1PRE(2), ~1CLR(3), 1J(4), 1K(16) -> 1Q(15), 1~Q(14) */}
          <path
            d={`M ${bodyX} ${pinY(1)} L ${ffX - 72} ${pinY(1)} L ${ffX - 72} ${ff1Y + ffH / 2} L ${ffX - 6} ${ff1Y + ffH / 2}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.55}
          />
          <path
            d={`M ${bodyX} ${pinY(2)} L ${ffX - 88} ${pinY(2)} L ${ffX - 88} ${ff1Y - 12} L ${cx - 14} ${ff1Y - 12} L ${cx - 14} ${ff1Y - 6}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.45}
          />
          <path
            d={`M ${bodyX} ${pinY(3)} L ${ffX - 88} ${pinY(3)} L ${ffX - 88} ${ff1Y + ffH + 12} L ${cx + 14} ${ff1Y + ffH + 12} L ${cx + 14} ${ff1Y + ffH + 6}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.45}
          />
          <path
            d={`M ${bodyX} ${pinY(4)} L ${ffX - 54} ${pinY(4)} L ${ffX - 54} ${ff1Y + 26} L ${ffX} ${ff1Y + 26}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.55}
          />
          <path
            d={`M ${bodyRight} ${pinY(16)} L ${bodyRight - 32} ${pinY(16)} L ${bodyRight - 32} ${ff1Y - 36} L ${ffX - 36} ${ff1Y - 36} L ${ffX - 36} ${ff1Y + ffH - 26} L ${ffX} ${ff1Y + ffH - 26}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.45}
          />
          <path
            d={`M ${ffX + ffW} ${ff1Y + 13} L ${ffX + ffW + 24} ${ff1Y + 13} L ${ffX + ffW + 24} ${pinY(15)} L ${bodyRight} ${pinY(15)}`}
            fill="none"
            stroke={wireOut}
            strokeWidth={1.6}
          />
          <path
            d={`M ${ffX + ffW + 6} ${ff1Y + ffH - 12} L ${ffX + ffW + 34} ${ff1Y + ffH - 12} L ${ffX + ffW + 34} ${pinY(14)} L ${bodyRight} ${pinY(14)}`}
            fill="none"
            stroke={wireOut}
            strokeWidth={1.6}
          />
          {renderFlipFlopSymbol(ffX, ff1Y, ffW, ffH, 'JK-FF 1', {
            negEdgeClk: true,
            hasPre: true,
            hasClr: true,
            subLabel: 'NEG-EDGE',
            inLabels: [
              { text: '1J', yOff: 26 },
              { text: '1K', yOff: ffH - 26 },
            ],
          })}

          {/* JK-FF 2: 2CLK(6), ~2PRE(7), ~2CLR(8), 2J(9), 2K(12) -> 2Q(11), 2~Q(10) */}
          <path
            d={`M ${bodyX} ${pinY(6)} L ${ffX - 18} ${pinY(6)} L ${ffX - 18} ${ff2Y + ffH / 2} L ${ffX - 6} ${ff2Y + ffH / 2}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.55}
          />
          <path
            d={`M ${bodyX} ${pinY(7)} L ${ffX - 88} ${pinY(7)} L ${ffX - 88} ${ff2Y - 12} L ${cx - 14} ${ff2Y - 12} L ${cx - 14} ${ff2Y - 6}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.45}
          />
          <path
            d={`M ${bodyX} ${pinY(8)} L ${ffX - 88} ${pinY(8)} L ${ffX - 88} ${ff2Y + ffH + 12} L ${cx + 14} ${ff2Y + ffH + 12} L ${cx + 14} ${ff2Y + ffH + 6}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.45}
          />
          <path
            d={`M ${bodyRight} ${pinY(9)} L ${bodyRight - 30} ${pinY(9)} L ${bodyRight - 30} ${ff2Y + ffH + 24} L ${ffX - 54} ${ff2Y + ffH + 24} L ${ffX - 54} ${ff2Y + 26} L ${ffX} ${ff2Y + 26}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.45}
          />
          <path
            d={`M ${bodyRight} ${pinY(12)} L ${bodyRight - 30} ${pinY(12)} L ${bodyRight - 30} ${ff2Y - 24} L ${ffX - 36} ${ff2Y - 24} L ${ffX - 36} ${ff2Y + ffH - 26} L ${ffX} ${ff2Y + ffH - 26}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.45}
          />
          <path
            d={`M ${ffX + ffW} ${ff2Y + 13} L ${ffX + ffW + 24} ${ff2Y + 13} L ${ffX + ffW + 24} ${pinY(11)} L ${bodyRight} ${pinY(11)}`}
            fill="none"
            stroke={wireOut}
            strokeWidth={1.6}
          />
          <path
            d={`M ${ffX + ffW + 6} ${ff2Y + ffH - 12} L ${ffX + ffW + 34} ${ff2Y + ffH - 12} L ${ffX + ffW + 34} ${pinY(10)} L ${bodyRight} ${pinY(10)}`}
            fill="none"
            stroke={wireOut}
            strokeWidth={1.6}
          />
          {renderFlipFlopSymbol(ffX, ff2Y, ffW, ffH, 'JK-FF 2', {
            negEdgeClk: true,
            hasPre: true,
            hasClr: true,
            subLabel: 'NEG-EDGE',
            inLabels: [
              { text: '2J', yOff: 26 },
              { text: '2K', yOff: ffH - 26 },
            ],
          })}
        </g>
      );
    }

    // 9. 7490 BCD Decade Counter — Datasheet ÷2 + ÷5 Stages, Non-Overlapping Outputs, Connected R0 CLR & R9 SET-9 Buses
    if (p === '7490') {
      const ffW = 82;
      const ffH = 50;
      const ffX = 254; // 254..336
      const ffs = [
        { name: 'FF-A', sub: '÷2', y: 92, hasPre: true, hasClr: true },
        { name: 'FF-B', sub: '÷5 B0', y: 154, hasPre: false, hasClr: true },
        { name: 'FF-C', sub: '÷5 B1', y: 248, hasPre: false, hasClr: true },
        { name: 'FF-D', sub: '÷5 B2', y: 328, hasPre: true, hasClr: true },
      ];
      const r0GateX = 148;
      const r0GateY = (pinY(2) + pinY(3)) / 2; // 151
      const r9GateX = 148;
      const r9GateY = (pinY(6) + pinY(7)) / 2; // 383
      const clrRailX = 186;
      const preRailX = 198;
      const ckbX = 212;
      const cascadeX = 228;

      return (
        <g>
          {/* CKA(14) -> routes cleanly at y=72 over FF-A to FF-A Clock */}
          <path
            d={`M ${bodyRight} ${pinY(14)} L ${bodyRight - 30} ${pinY(14)} L ${bodyRight - 30} 72 L ${ffX - 16} 72 L ${ffX - 16} ${ffs[0].y + ffH / 2} L ${ffX - 6} ${ffs[0].y + ffH / 2}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.55}
          />

          {/* CKB(1) -> drives FF-B Clock AND FF-D Clock (authentic 7490 ÷5 clocking) */}
          <path
            d={`M ${bodyX} ${pinY(1)} L ${ckbX} ${pinY(1)} L ${ckbX} ${ffs[3].y + ffH / 2} L ${ffX - 6} ${ffs[3].y + ffH / 2}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.55}
          />
          <line x1={ckbX} y1={ffs[1].y + ffH / 2} x2={ffX - 6} y2={ffs[1].y + ffH / 2} stroke={wireIn} strokeWidth={1.55} />
          <circle cx={ckbX} cy={ffs[1].y + ffH / 2} r={2} fill={wireIn} />

          {/* R0(1)(2) & R0(2)(3) -> Master Reset NAND Gate -> Continuous CLR Bus to All 4 FFs */}
          <path
            d={`M ${bodyX} ${pinY(2)} L ${r0GateX - 24} ${pinY(2)} L ${r0GateX - 24} ${r0GateY - 5} L ${r0GateX - 13} ${r0GateY - 5}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.45}
          />
          <path
            d={`M ${bodyX} ${pinY(3)} L ${r0GateX - 24} ${pinY(3)} L ${r0GateX - 24} ${r0GateY + 5} L ${r0GateX - 13} ${r0GateY + 5}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.45}
          />
          {renderMiniGateInPackage('NAND', r0GateX, r0GateY, 'right')}
          <line x1={r0GateX + 16} y1={r0GateY} x2={clrRailX} y2={r0GateY} stroke="var(--sch-sig-warn)" strokeWidth={1.35} />
          <circle cx={clrRailX} cy={r0GateY} r={2} fill="var(--sch-sig-warn)" />
          <line
            x1={clrRailX}
            y1={ffs[0].y + ffH + 8}
            x2={clrRailX}
            y2={ffs[3].y + ffH + 8}
            stroke="var(--sch-sig-warn)"
            strokeWidth={1.35}
            strokeDasharray="3 1.5"
          />
          {ffs.map((f) => (
            <path
              key={`clr-${f.name}`}
              d={`M ${clrRailX} ${f.y + ffH + 8} L ${ffX + ffW / 2 + 14} ${f.y + ffH + 8} L ${ffX + ffW / 2 + 14} ${f.y + ffH + 6}`}
              fill="none"
              stroke="var(--sch-sig-warn)"
              strokeWidth={1.25}
              strokeDasharray="2.5 1.5"
            />
          ))}

          {/* R9(1)(6) & R9(2)(7) -> Set-to-9 NAND Gate -> ~PRE Bus to FF-A (QA=1) & FF-D (QD=1) */}
          <path
            d={`M ${bodyX} ${pinY(6)} L ${r9GateX - 24} ${pinY(6)} L ${r9GateX - 24} ${r9GateY - 5} L ${r9GateX - 13} ${r9GateY - 5}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.45}
          />
          <path
            d={`M ${bodyX} ${pinY(7)} L ${r9GateX - 24} ${pinY(7)} L ${r9GateX - 24} ${r9GateY + 5} L ${r9GateX - 13} ${r9GateY + 5}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.45}
          />
          {renderMiniGateInPackage('NAND', r9GateX, r9GateY, 'right')}
          <path
            d={`M ${r9GateX + 16} ${r9GateY} L ${preRailX} ${r9GateY} L ${preRailX} ${ffs[0].y - 10} L ${ffX + ffW / 2 - 14} ${ffs[0].y - 10} L ${ffX + ffW / 2 - 14} ${ffs[0].y - 6}`}
            fill="none"
            stroke="var(--sch-sig-warn)"
            strokeWidth={1.3}
            strokeDasharray="2.5 1.5"
          />
          <path
            d={`M ${preRailX} ${ffs[3].y - 10} L ${ffX + ffW / 2 - 14} ${ffs[3].y - 10} L ${ffX + ffW / 2 - 14} ${ffs[3].y - 6}`}
            fill="none"
            stroke="var(--sch-sig-warn)"
            strokeWidth={1.3}
            strokeDasharray="2.5 1.5"
          />
          <circle cx={preRailX} cy={ffs[3].y - 10} r={2} fill="var(--sch-sig-warn)" />

          {/* Internal ÷5 Cascade: QB -> FF-C Clock, and QC -> FF-D Steering */}
          <path
            d={`M ${ffX + ffW} ${ffs[1].y + 12} L ${ffX + ffW + 10} ${ffs[1].y + 12} L ${ffX + ffW + 10} 226 L ${cascadeX} 226 L ${cascadeX} ${ffs[2].y + ffH / 2} L ${ffX - 6} ${ffs[2].y + ffH / 2}`}
            fill="none"
            stroke={wireInternal}
            strokeWidth={1.35}
            strokeDasharray="3 1.5"
          />
          <path
            d={`M ${ffX + ffW} ${ffs[2].y + 12} L ${ffX + ffW + 10} ${ffs[2].y + 12} L ${ffX + ffW + 10} 310 L ${cascadeX} 310 L ${cascadeX} ${ffs[3].y + 13} L ${ffX} ${ffs[3].y + 13}`}
            fill="none"
            stroke={wireInternal}
            strokeWidth={1.35}
            strokeDasharray="3 1.5"
          />

          {/* Non-Overlapping Right Output Tracks: QA(12), QD(11), QB(9), QC(8) */}
          <path d={`M ${ffX + ffW} ${ffs[0].y + 12} L 352 ${ffs[0].y + 12} L 352 ${pinY(12)} L ${bodyRight} ${pinY(12)}`} fill="none" stroke={wireOut} strokeWidth={1.6} />
          <path d={`M ${ffX + ffW} ${ffs[1].y + 12} L 366 ${ffs[1].y + 12} L 366 ${pinY(9)} L ${bodyRight} ${pinY(9)}`} fill="none" stroke={wireOut} strokeWidth={1.6} />
          <path d={`M ${ffX + ffW} ${ffs[2].y + 12} L 380 ${ffs[2].y + 12} L 380 ${pinY(8)} L ${bodyRight} ${pinY(8)}`} fill="none" stroke={wireOut} strokeWidth={1.6} />
          <path d={`M ${ffX + ffW} ${ffs[3].y + 12} L 352 ${ffs[3].y + 12} L 352 ${pinY(11)} L ${bodyRight} ${pinY(11)}`} fill="none" stroke={wireOut} strokeWidth={1.6} />

          {ffs.map((f) => (
            <g key={f.name}>
              {renderFlipFlopSymbol(ffX, f.y, ffW, ffH, f.name, {
                negEdgeClk: true,
                hasPre: f.hasPre,
                hasClr: f.hasClr,
                subLabel: f.sub,
              })}
            </g>
          ))}
        </g>
      );
    }

    // 10. 7495 4-Bit Parallel-Access Shift Register — Authentic 2:1 S/P MUX Stages + AND-OR Clock Steering
    if (p === '7495') {
      const muxX = 204;
      const muxW = 34;
      const muxH = 28;
      const xMode = 221;
      const clkBusX = 264;
      const ffX = 280;
      const ffW = 78;
      const ffH = 40;
      const xSer = 186;
      const xTap = 374;

      const stages = [
        { name: 'SR-A', inPin: 2, outPin: 13, py: pinY(2) },
        { name: 'SR-B', inPin: 3, outPin: 12, py: pinY(3) },
        { name: 'SR-C', inPin: 4, outPin: 11, py: pinY(4) },
        { name: 'SR-D', inPin: 5, outPin: 10, py: pinY(5) },
      ];

      return (
        <g>
          {/* Serial Input SER(1) -> MUX-A S Port */}
          <path
            d={`M ${bodyX} ${pinY(1)} L ${xSer} ${pinY(1)} L ${xSer} ${stages[0].py - 8} L ${muxX} ${stages[0].py - 8}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.5}
          />

          {/* MODE(6) Vertical Select Rail -> Feeds all 4 S/P MUXes + Bottom Clock Steering */}
          <path
            d={`M ${bodyX} ${pinY(6)} L ${xMode} ${pinY(6)} L ${xMode} ${stages[0].py + muxH / 2}`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.45}
          />
          <circle cx={xMode} cy={pinY(6)} r={2} fill={wireIn} />

          {/* Clock Steering: CLK = (~MODE · ~CLK1) + (MODE · ~CLK2) */}
          <path
            d={`M ${xMode} ${pinY(6)} L ${xMode} 428 L 398 428 L 398 364 L 393 364`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.35}
          />
          <path
            d={`M 368 428 L 368 407 L 359 407`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.35}
          />
          <circle cx={368} cy={428} r={2} fill={wireIn} />
          {renderMiniGateInPackage('NOT', 382, 364, 'left')}
          <path
            d={`M 366.5 364 L 363 364 L 363 359 L 359 359`}
            fill="none"
            stroke={wireInternal}
            strokeWidth={1.35}
          />
          <path
            d={`M ${bodyRight} ${pinY(9)} L ${bodyRight - 36} ${pinY(9)} L ${bodyRight - 36} 349 L 359 349`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.4}
          />
          <path
            d={`M ${bodyRight} ${pinY(8)} L ${bodyRight - 36} ${pinY(8)} L ${bodyRight - 36} 417 L 359 417`}
            fill="none"
            stroke={wireIn}
            strokeWidth={1.4}
          />
          {renderMiniGateInPackage('AND', 346, 354, 'left')}
          {renderMiniGateInPackage('AND', 346, 412, 'left')}
          <path d={`M 335 354 L 316 354 L 316 378 L 300 378`} fill="none" stroke={wireInternal} strokeWidth={1.35} />
          <path d={`M 335 412 L 316 412 L 316 388 L 300 388`} fill="none" stroke={wireInternal} strokeWidth={1.35} />
          {renderMiniGateInPackage('OR', 290, 383, 'left')}
          <path
            d={`M 277 383 L ${clkBusX} 383 L ${clkBusX} ${stages[0].py}`}
            fill="none"
            stroke={wireInternal}
            strokeWidth={1.45}
          />

          {/* 4 Aligned MUX + Flip-Flop Stages */}
          {stages.map((st, idx) => {
            const muxY = st.py - muxH / 2;
            const ffY = st.py - ffH / 2;
            return (
              <g key={st.name}>
                {/* Parallel Input A..D straight into MUX P port */}
                <line x1={bodyX} y1={st.py} x2={muxX} y2={st.py} stroke={wireIn} strokeWidth={1.5} />

                {/* 2:1 S/P MUX Box */}
                <rect x={muxX} y={muxY} width={muxW} height={muxH} rx={2.5} fill="var(--sch-gate-bg)" stroke="var(--sch-ink-muted)" strokeWidth={1.35} />
                <text x={muxX + 4} y={st.py - 5} fill="var(--sch-ink-muted)" fontSize={6.5} fontWeight={700} fontFamily="IBM Plex Mono, monospace">S</text>
                <text x={muxX + 4} y={st.py + 3} fill="var(--sch-sig-in)" fontSize={6.5} fontWeight={700} fontFamily="IBM Plex Mono, monospace">P</text>
                <text x={muxX + muxW - 4} y={st.py + 2.5} textAnchor="end" fill="var(--sch-ink)" fontSize={6.3} fontWeight={700} fontFamily="IBM Plex Mono, monospace">MUX</text>
                <circle cx={xMode} cy={muxY + muxH} r={1.8} fill={wireIn} />

                {/* MUX -> FF D Input (cleanly above >CLK) */}
                <path
                  d={`M ${muxX + muxW} ${st.py} L ${muxX + muxW + 12} ${st.py} L ${muxX + muxW + 12} ${ffY + 10} L ${ffX} ${ffY + 10}`}
                  fill="none"
                  stroke={wireInternal}
                  strokeWidth={1.35}
                />

                {/* Clock Bus Tap -> FF Negative-Edge Clock */}
                <line x1={clkBusX} y1={st.py} x2={ffX - 6} y2={st.py} stroke={wireInternal} strokeWidth={1.35} />
                {idx > 0 && <circle cx={clkBusX} cy={st.py} r={1.8} fill={wireInternal} />}

                {/* Q Output -> Right Output Pin */}
                <line x1={ffX + ffW} y1={st.py} x2={bodyRight} y2={st.py} stroke={wireOut} strokeWidth={1.6} />

                {/* Serial Cascade Q[i] -> MUX[i+1] S Port via Clean Inter-Row Channel */}
                {idx < 3 && (
                  <g>
                    <path
                      d={`M ${xTap} ${st.py} L ${xTap} ${st.py + 29} L ${xSer} ${st.py + 29} L ${xSer} ${stages[idx + 1].py - 8} L ${muxX} ${stages[idx + 1].py - 8}`}
                      fill="none"
                      stroke={wireInternal}
                      strokeWidth={1.25}
                      strokeDasharray="3 1.5"
                    />
                    <circle cx={xTap} cy={st.py} r={1.8} fill={wireOut} />
                  </g>
                )}

                {renderFlipFlopSymbol(ffX, ffY, ffW, ffH, st.name, { negEdgeClk: true })}
              </g>
            );
          })}
        </g>
      );
    }

    // 11. 74138 3-to-8 Line Decoder / Demultiplexer — Authentic Enable AND Gate + Select Buses + 8 IEEE NAND Gates
    if (p === '74138') {
      const xA = cx - 72; // 202 (all rails cleanly left of central notch 256..292)
      const xB = cx - 58; // 216
      const xC = cx - 44; // 230
      const xEN = cx - 30; // 244
      const enGateX = bodyX + 64; // 168
      const enGateY = pinY(5); // 296
      const gateRX = bodyRight - 72; // 372
      const gateLX = bodyX + 64; // 168

      return (
        <g>
          {/* Bus Labels (placed cleanly clear of top notch and pin wires) */}
          <text x={xA} y={topPad + 19} textAnchor="middle" fill={wireIn} fontSize={7} fontWeight={700} fontFamily="IBM Plex Mono, monospace">A</text>
          <text x={xB} y={topPad + 19} textAnchor="middle" fill={wireIn} fontSize={7} fontWeight={700} fontFamily="IBM Plex Mono, monospace">B</text>
          <text x={xC} y={topPad + 19} textAnchor="middle" fill={wireIn} fontSize={7} fontWeight={700} fontFamily="IBM Plex Mono, monospace">C</text>
          <text x={xEN} y={pinY(15) - 12} textAnchor="middle" fill={wireInternal} fontSize={6.8} fontWeight={700} fontFamily="IBM Plex Mono, monospace">EN</text>

          {/* Select Buses A(1), B(2), C(3) ending cleanly at bottom tap and reaching top ~Y0 taps */}
          <path d={`M ${bodyX} ${pinY(1)} L ${xA} ${pinY(1)} L ${xA} ${pinY(9) - 6}`} fill="none" stroke={wireIn} strokeWidth={1.45} />
          <path d={`M ${bodyX} ${pinY(2)} L ${xB} ${pinY(2)}`} fill="none" stroke={wireIn} strokeWidth={1.45} />
          <line x1={xB} y1={pinY(15) - 2} x2={xB} y2={pinY(9) - 2} stroke={wireIn} strokeWidth={1.45} />
          <path d={`M ${bodyX} ${pinY(3)} L ${xC} ${pinY(3)}`} fill="none" stroke={wireIn} strokeWidth={1.45} />
          <line x1={xC} y1={pinY(15) + 2} x2={xC} y2={pinY(9) + 2} stroke={wireIn} strokeWidth={1.45} />

          {/* Enable Gating: ~G2A(4), ~G2B(5), G1(6) -> AND Gate -> Vertical EN Bus */}
          <path d={`M ${bodyX} ${pinY(4)} L ${enGateX - 28} ${pinY(4)} L ${enGateX - 28} ${enGateY - 6} L ${enGateX - 13} ${enGateY - 6}`} fill="none" stroke={wireIn} strokeWidth={1.45} />
          <path d={`M ${bodyX} ${pinY(5)} L ${enGateX - 13} ${pinY(5)}`} fill="none" stroke={wireIn} strokeWidth={1.45} />
          <path d={`M ${bodyX} ${pinY(6)} L ${enGateX - 28} ${pinY(6)} L ${enGateX - 28} ${enGateY + 6} L ${enGateX - 13} ${enGateY + 6}`} fill="none" stroke={wireIn} strokeWidth={1.45} />
          <path d={`M ${enGateX + 11} ${enGateY} L ${xEN} ${enGateY}`} fill="none" stroke={wireInternal} strokeWidth={1.45} />
          <line x1={xEN} y1={pinY(15) + 6} x2={xEN} y2={pinY(9) + 6} stroke={wireInternal} strokeWidth={1.45} />
          {renderMiniGateInPackage('AND', enGateX, enGateY, 'right')}

          {/* 7 Right-Side Active-Low NAND Decoders (~Y0=15 .. ~Y6=9) */}
          {[15, 14, 13, 12, 11, 10, 9].map((outPin) => {
            const py = pinY(outPin);
            return (
              <g key={outPin}>
                <line x1={xA} y1={py - 6} x2={gateRX - 13} y2={py - 6} stroke={wireInternal} strokeWidth={1.15} />
                <line x1={xB} y1={py - 2} x2={gateRX - 13} y2={py - 2} stroke={wireInternal} strokeWidth={1.15} />
                <line x1={xC} y1={py + 2} x2={gateRX - 13} y2={py + 2} stroke={wireInternal} strokeWidth={1.15} />
                <line x1={xEN} y1={py + 6} x2={gateRX - 13} y2={py + 6} stroke={wireInternal} strokeWidth={1.15} />
                <circle cx={xA} cy={py - 6} r={1.8} fill={wireInternal} />
                <circle cx={xB} cy={py - 2} r={1.8} fill={wireInternal} />
                <circle cx={xC} cy={py + 2} r={1.8} fill={wireInternal} />
                <circle cx={xEN} cy={py + 6} r={1.8} fill={wireInternal} />
                <line x1={gateRX + 16} y1={py} x2={bodyRight} y2={py} stroke={wireOut} strokeWidth={1.65} />
                {renderMiniGateInPackage('NAND', gateRX, py, 'right')}
              </g>
            );
          })}

          {/* Left-Side Decoder Gate 8 (~Y7 = Pin 7) */}
          {(() => {
            const py = pinY(7);
            return (
              <g>
                <line x1={xA} y1={py - 6} x2={gateLX + 13} y2={py - 6} stroke={wireInternal} strokeWidth={1.15} />
                <line x1={xB} y1={py - 2} x2={gateLX + 13} y2={py - 2} stroke={wireInternal} strokeWidth={1.15} />
                <line x1={xC} y1={py + 2} x2={gateLX + 13} y2={py + 2} stroke={wireInternal} strokeWidth={1.15} />
                <line x1={xEN} y1={py + 6} x2={gateLX + 13} y2={py + 6} stroke={wireInternal} strokeWidth={1.15} />
                <circle cx={xA} cy={py - 6} r={1.8} fill={wireInternal} />
                <circle cx={xB} cy={py - 2} r={1.8} fill={wireInternal} />
                <circle cx={xC} cy={py + 2} r={1.8} fill={wireInternal} />
                <circle cx={xEN} cy={py + 6} r={1.8} fill={wireInternal} />
                <line x1={gateLX - 16} y1={py} x2={bodyX} y2={py} stroke={wireOut} strokeWidth={1.65} />
                {renderMiniGateInPackage('NAND', gateLX, py, 'left')}
              </g>
            );
          })()}
        </g>
      );
    }

    // 12. 74139 Dual 2-to-4 Line Decoder — Clean orthogonal input rails + 8 NAND gates
    if (p === '74139') {
      const busL1 = cx - 58; // ~1G
      const busL2 = cx - 45; // 1A
      const busL3 = cx - 32; // 1B
      const gateLX = bodyX + 68; // 172 (points left to pins 4..7)

      const busR1 = cx + 32; // 2B
      const busR2 = cx + 45; // 2A
      const busR3 = cx + 58; // ~2G
      const gateRX = bodyRight - 68; // 376 (points right to pins 12..9)

      return (
        <g>
          {/* Rail Identifiers (cleanly separated from top central notch) */}
          <text x={busL1} y={topPad + 19} textAnchor="middle" fill={wireIn} fontSize={6.3} fontWeight={700} fontFamily="IBM Plex Mono, monospace">1G</text>
          <text x={busL2} y={topPad + 19} textAnchor="middle" fill={wireIn} fontSize={6.5} fontWeight={700} fontFamily="IBM Plex Mono, monospace">1A</text>
          <text x={busL3} y={topPad + 19} textAnchor="middle" fill={wireIn} fontSize={6.5} fontWeight={700} fontFamily="IBM Plex Mono, monospace">1B</text>
          <text x={busR1} y={topPad + 19} textAnchor="middle" fill={wireIn} fontSize={6.5} fontWeight={700} fontFamily="IBM Plex Mono, monospace">2B</text>
          <text x={busR2} y={topPad + 19} textAnchor="middle" fill={wireIn} fontSize={6.5} fontWeight={700} fontFamily="IBM Plex Mono, monospace">2A</text>
          <text x={busR3} y={topPad + 19} textAnchor="middle" fill={wireIn} fontSize={6.3} fontWeight={700} fontFamily="IBM Plex Mono, monospace">2G</text>

          {/* Decoder 1 Vertical Rails (~1G=1, 1A=2, 1B=3) */}
          <path d={`M ${bodyX} ${pinY(1)} L ${busL1} ${pinY(1)} L ${busL1} ${pinY(7) - 5}`} fill="none" stroke={wireIn} strokeWidth={1.45} />
          <path d={`M ${bodyX} ${pinY(2)} L ${busL2} ${pinY(2)} L ${busL2} ${pinY(7)}`} fill="none" stroke={wireIn} strokeWidth={1.45} />
          <path d={`M ${bodyX} ${pinY(3)} L ${busL3} ${pinY(3)} L ${busL3} ${pinY(7) + 5}`} fill="none" stroke={wireIn} strokeWidth={1.45} />
          {[4, 5, 6, 7].map((outPin) => {
            const py = pinY(outPin);
            return (
              <g key={outPin}>
                <line x1={busL1} y1={py - 5} x2={gateLX + 13} y2={py - 5} stroke={wireInternal} strokeWidth={1.2} />
                <line x1={busL2} y1={py} x2={gateLX + 13} y2={py} stroke={wireInternal} strokeWidth={1.2} />
                <line x1={busL3} y1={py + 5} x2={gateLX + 13} y2={py + 5} stroke={wireInternal} strokeWidth={1.2} />
                <circle cx={busL1} cy={py - 5} r={1.8} fill={wireInternal} />
                <circle cx={busL2} cy={py} r={1.8} fill={wireInternal} />
                <circle cx={busL3} cy={py + 5} r={1.8} fill={wireInternal} />
                <line x1={gateLX - 16} y1={py} x2={bodyX} y2={py} stroke={wireOut} strokeWidth={1.65} />
                {renderMiniGateInPackage('NAND', gateLX, py, 'left')}
              </g>
            );
          })}

          {/* Decoder 2 Vertical Rails (~2G=15, 2A=14, 2B=13) */}
          <path d={`M ${bodyRight} ${pinY(15)} L ${busR3} ${pinY(15)} L ${busR3} ${pinY(9) - 5}`} fill="none" stroke={wireIn} strokeWidth={1.45} />
          <path d={`M ${bodyRight} ${pinY(14)} L ${busR2} ${pinY(14)} L ${busR2} ${pinY(9)}`} fill="none" stroke={wireIn} strokeWidth={1.45} />
          <path d={`M ${bodyRight} ${pinY(13)} L ${busR1} ${pinY(13)} L ${busR1} ${pinY(9) + 5}`} fill="none" stroke={wireIn} strokeWidth={1.45} />
          {[12, 11, 10, 9].map((outPin) => {
            const py = pinY(outPin);
            return (
              <g key={outPin}>
                <line x1={busR3} y1={py - 5} x2={gateRX - 13} y2={py - 5} stroke={wireInternal} strokeWidth={1.2} />
                <line x1={busR2} y1={py} x2={gateRX - 13} y2={py} stroke={wireInternal} strokeWidth={1.2} />
                <line x1={busR1} y1={py + 5} x2={gateRX - 13} y2={py + 5} stroke={wireInternal} strokeWidth={1.2} />
                <circle cx={busR3} cy={py - 5} r={1.8} fill={wireInternal} />
                <circle cx={busR2} cy={py} r={1.8} fill={wireInternal} />
                <circle cx={busR1} cy={py + 5} r={1.8} fill={wireInternal} />
                <line x1={gateRX + 16} y1={py} x2={bodyRight} y2={py} stroke={wireOut} strokeWidth={1.65} />
                {renderMiniGateInPackage('NAND', gateRX, py, 'right')}
              </g>
            );
          })}
        </g>
      );
    }

    // 13. 74153 Dual 4-to-1 Multiplexer — Central True/Complement Select Decoder (B, ~B, A, ~A) + Zero Dangling Tails
    if (p === '74153') {
      const xB = 253;
      const xBn = 267;
      const xA = 281;
      const xAn = 295;
      const railEndY = pinY(10) + 19; // 431 (exact bottom select tap)

      const xG1 = 128;
      const andLX = 184;
      const trunkLX = 216;
      const orLX = 178;

      const xG2 = 420;
      const andRX = 364;
      const trunkRX = 332;
      const orRX = 370;

      const mux1Rows = [
        { pin: 3, selB: xB, selA: xA },   // 1C3: B·A
        { pin: 4, selB: xB, selA: xAn },  // 1C2: B·~A
        { pin: 5, selB: xBn, selA: xA },  // 1C1: ~B·A
        { pin: 6, selB: xBn, selA: xAn }, // 1C0: ~B·~A
      ];
      const mux2Rows = [
        { pin: 13, selB: xB, selA: xA },   // 2C3: B·A
        { pin: 12, selB: xB, selA: xAn },  // 2C2: B·~A
        { pin: 11, selB: xBn, selA: xA },  // 2C1: ~B·A
        { pin: 10, selB: xBn, selA: xAn }, // 2C0: ~B·~A
      ];

      return (
        <g>
          {/* Central Select Decoder: B(2) -> B & ~B rails; A(14) -> A & ~A rails */}
          <path d={`M ${bodyX} ${pinY(2)} L ${xB} ${pinY(2)} L ${xB} ${railEndY}`} fill="none" stroke={wireIn} strokeWidth={1.4} />
          <path d={`M 218 ${pinY(2)} L 218 98 L 225 98`} fill="none" stroke={wireIn} strokeWidth={1.35} />
          <circle cx={218} cy={pinY(2)} r={2} fill={wireIn} />
          {renderMiniGateInPackage('NOT', 236, 98, 'right')}
          <path d={`M 251.5 98 L ${xBn} 98 L ${xBn} ${railEndY}`} fill="none" stroke={wireInternal} strokeWidth={1.35} strokeDasharray="3 1.5" />

          <path d={`M ${bodyRight} ${pinY(14)} L 332 ${pinY(14)} L 332 138 L ${xA} 138 L ${xA} ${railEndY}`} fill="none" stroke={wireIn} strokeWidth={1.4} />
          <path d={`M 332 138 L 332 108 L 325 108`} fill="none" stroke={wireIn} strokeWidth={1.35} />
          <circle cx={332} cy={138} r={2} fill={wireIn} />
          {renderMiniGateInPackage('NOT', 314, 108, 'left')}
          <path d={`M 298.5 108 L ${xAn} 108 L ${xAn} ${railEndY}`} fill="none" stroke={wireInternal} strokeWidth={1.35} strokeDasharray="3 1.5" />

          {/* Clean Rail Identifiers below Select Bus */}
          <text x={xB} y={railEndY + 14} textAnchor="middle" fill={wireIn} fontSize={7} fontWeight={700} fontFamily="IBM Plex Mono, monospace">B</text>
          <SvgLogicText x={xBn} y={railEndY + 14} text="~B" textAnchor="middle" fill={wireInternal} fontSize={7} fontWeight={700} fontFamily="IBM Plex Mono, monospace" />
          <text x={xA} y={railEndY + 14} textAnchor="middle" fill={wireIn} fontSize={7} fontWeight={700} fontFamily="IBM Plex Mono, monospace">A</text>
          <SvgLogicText x={xAn} y={railEndY + 14} text="~A" textAnchor="middle" fill={wireInternal} fontSize={7} fontWeight={700} fontFamily="IBM Plex Mono, monospace" />

          {/* Strobe Rails ~1G(1) & ~2G(15) terminating cleanly at bottom gate tap */}
          <path d={`M ${bodyX} ${pinY(1)} L ${xG1} ${pinY(1)} L ${xG1} ${pinY(6) - 2}`} fill="none" stroke={wireIn} strokeWidth={1.4} />
          <path d={`M ${bodyRight} ${pinY(15)} L ${xG2} ${pinY(15)} L ${xG2} ${pinY(10) - 2}`} fill="none" stroke={wireIn} strokeWidth={1.4} />

          {/* MUX 1: 4 Decoded Product AND Gates (1C3..1C0) -> OR Gate -> 1Y(7) */}
          {mux1Rows.map(({ pin, selB, selA }) => {
            const py = pinY(pin);
            return (
              <g key={pin}>
                <path d={`M ${bodyX} ${py} L 116 ${py} L 116 ${py - 6} L ${andLX - 13} ${py - 6}`} fill="none" stroke={wireIn} strokeWidth={1.45} />
                <line x1={xG1} y1={py - 2} x2={andLX - 13} y2={py - 2} stroke={wireIn} strokeWidth={1.15} />
                <circle cx={xG1} cy={py - 2} r={1.8} fill={wireIn} />
                <path d={`M ${selB} ${py + 14} L 158 ${py + 14} L 158 ${py + 2} L ${andLX - 13} ${py + 2}`} fill="none" stroke={wireInternal} strokeWidth={1.15} />
                <circle cx={selB} cy={py + 14} r={1.8} fill={wireInternal} />
                <path d={`M ${selA} ${py + 19} L 164 ${py + 19} L 164 ${py + 6} L ${andLX - 13} ${py + 6}`} fill="none" stroke={wireInternal} strokeWidth={1.15} />
                <circle cx={selA} cy={py + 19} r={1.8} fill={wireInternal} />
                <line x1={andLX + 11} y1={py} x2={trunkLX} y2={py} stroke={wireOut} strokeWidth={1.45} />
                {renderMiniGateInPackage('AND', andLX, py, 'right')}
              </g>
            );
          })}
          <line x1={trunkLX} y1={pinY(3)} x2={trunkLX} y2={pinY(7)} stroke={wireOut} strokeWidth={1.65} />
          <line x1={trunkLX} y1={pinY(7)} x2={orLX + 10} y2={pinY(7)} stroke={wireOut} strokeWidth={1.65} />
          <line x1={orLX - 12} y1={pinY(7)} x2={bodyX} y2={pinY(7)} stroke={wireOut} strokeWidth={1.75} />
          {renderMiniGateInPackage('OR', orLX, pinY(7), 'left')}

          {/* MUX 2: 4 Decoded Product AND Gates (2C3..2C0) -> OR Gate -> 2Y(9) */}
          {mux2Rows.map(({ pin, selB, selA }) => {
            const py = pinY(pin);
            return (
              <g key={pin}>
                <path d={`M ${bodyRight} ${py} L ${bodyRight - 12} ${py} L ${bodyRight - 12} ${py - 6} L ${andRX + 13} ${py - 6}`} fill="none" stroke={wireIn} strokeWidth={1.45} />
                <line x1={xG2} y1={py - 2} x2={andRX + 13} y2={py - 2} stroke={wireIn} strokeWidth={1.15} />
                <circle cx={xG2} cy={py - 2} r={1.8} fill={wireIn} />
                <path d={`M ${selB} ${py + 14} L 390 ${py + 14} L 390 ${py + 2} L ${andRX + 13} ${py + 2}`} fill="none" stroke={wireInternal} strokeWidth={1.15} />
                <circle cx={selB} cy={py + 14} r={1.8} fill={wireInternal} />
                <path d={`M ${selA} ${py + 19} L 384 ${py + 19} L 384 ${py + 6} L ${andRX + 13} ${py + 6}`} fill="none" stroke={wireInternal} strokeWidth={1.15} />
                <circle cx={selA} cy={py + 19} r={1.8} fill={wireInternal} />
                <line x1={andRX - 11} y1={py} x2={trunkRX} y2={py} stroke={wireOut} strokeWidth={1.45} />
                {renderMiniGateInPackage('AND', andRX, py, 'left')}
              </g>
            );
          })}
          <line x1={trunkRX} y1={pinY(13)} x2={trunkRX} y2={pinY(9)} stroke={wireOut} strokeWidth={1.65} />
          <line x1={trunkRX} y1={pinY(9)} x2={orRX - 10} y2={pinY(9)} stroke={wireOut} strokeWidth={1.65} />
          <line x1={orRX + 12} y1={pinY(9)} x2={bodyRight} y2={pinY(9)} stroke={wireOut} strokeWidth={1.75} />
          {renderMiniGateInPackage('OR', orRX, pinY(9), 'right')}
        </g>
      );
    }

    // 14. 7483 4-Bit Binary Full Adder — Crisp 3-stage datasheet blocks with aligned orthogonal pin wiring
    if (p === '7483') {
      return renderArchStagePackage(
        [
          {
            heading: 'FA4 & FA3 ADDERS',
            subline: 'FA4(A4,B4,C3)->S4,Cout · FA3->S3',
            footer: 'XOR Half-Sum + Carry Propagate',
            y: topPad + 16,
            h: 196,
          },
          {
            heading: 'FAST LOOKAHEAD CARRY',
            subline: 'Cin(13) -> Internal C1..Cout',
            y: topPad + 224,
            h: 62,
          },
          {
            heading: 'FA2 & FA1 ADDERS',
            subline: 'FA2(A2,B2,C1)->Σ2 · FA1->Σ1',
            footer: 'Σ = A ⊕ B ⊕ C_in',
            y: topPad + 298,
            h: 158,
          },
        ],
        [
          { pin: 1, stageIdx: 0, role: 'in' },
          { pin: 2, stageIdx: 0, role: 'out' },
          { pin: 3, stageIdx: 0, role: 'in' },
          { pin: 4, stageIdx: 0, role: 'in' },
          { pin: 16, stageIdx: 0, role: 'in' },
          { pin: 15, stageIdx: 0, role: 'out' },
          { pin: 14, stageIdx: 0, role: 'out' },
          { pin: 13, stageIdx: 1, role: 'in' },
          { pin: 6, stageIdx: 2, role: 'out' },
          { pin: 7, stageIdx: 2, role: 'in' },
          { pin: 8, stageIdx: 2, role: 'in' },
          { pin: 11, stageIdx: 2, role: 'in' },
          { pin: 10, stageIdx: 2, role: 'in' },
          { pin: 9, stageIdx: 2, role: 'out' },
        ],
        half,
        bodyX,
        bodyRight,
        cx,
        pinY,
        true
      );
    }

    // 15. 74192 Presettable Decade Up/Down Counter — Structured datasheet stages with nested orthogonal routing
    if (p === '74192') {
      return renderArchStagePackage(
        [
          {
            heading: 'LOWER STAGES (Q0, Q1)',
            subline: 'P0(15)->Q0(3) · P1(1)->Q1(2)',
            footer: 'Sync Load + Async CLR(14)',
            y: topPad + 16,
            h: 144,
          },
          {
            heading: 'UP / DOWN & CARRY LOGIC',
            subline: 'UP(5), DOWN(4) -> Clock Steering',
            footer: 'Terminal ~BO(13) · ~CO(12)',
            y: topPad + 176,
            h: 108,
          },
          {
            heading: 'UPPER BCD (Q2, Q3)',
            subline: 'P2(10)->Q2(6) · P3(9)->Q3(7)',
            footer: 'Mod-10 BCD (0..9) · ~LOAD(11)',
            y: topPad + 300,
            h: 156,
          },
        ],
        [
          { pin: 1, stageIdx: 0, role: 'in' },
          { pin: 2, stageIdx: 0, role: 'out' },
          { pin: 3, stageIdx: 0, role: 'out' },
          { pin: 15, stageIdx: 0, role: 'in' },
          { pin: 14, stageIdx: 0, role: 'ctl' },
          { pin: 4, stageIdx: 1, role: 'ctl' },
          { pin: 5, stageIdx: 1, role: 'ctl' },
          { pin: 13, stageIdx: 1, role: 'out' },
          { pin: 12, stageIdx: 1, role: 'out' },
          { pin: 6, stageIdx: 2, role: 'out' },
          { pin: 7, stageIdx: 2, role: 'out' },
          { pin: 11, stageIdx: 2, role: 'ctl' },
          { pin: 10, stageIdx: 2, role: 'in' },
          { pin: 9, stageIdx: 2, role: 'in' },
        ],
        half,
        bodyX,
        bodyRight,
        cx,
        pinY,
        true
      );
    }

    // 16. 7485 4-Bit Magnitude Comparator — Datasheet Bitwise XNOR + Cascade Priority Tree
    if (p === '7485') {
      return renderArchStagePackage(
        [
          {
            heading: 'MSB EQUALITY (A3=B3, A2=B2)',
            subline: 'XNOR Bitwise Equality Comparators',
            y: topPad + 16,
            h: 120,
          },
          {
            heading: 'PRIORITY & CASCADE LOGIC',
            subline: 'IA<B(2), IA=B(3), IA>B(4)',
            footer: 'Outputs A>B(5), A=B(6), A<B(7)',
            y: topPad + 154,
            h: 162,
          },
          {
            heading: 'LSB EQUALITY (A1=B1, A0=B0)',
            subline: 'XNOR Bitwise Equality Comparators',
            y: topPad + 334,
            h: 120,
          },
        ],
        [
          { pin: 1, stageIdx: 0, role: 'in' },
          { pin: 15, stageIdx: 0, role: 'in' },
          { pin: 14, stageIdx: 0, role: 'in' },
          { pin: 13, stageIdx: 0, role: 'in' },
          { pin: 2, stageIdx: 1, role: 'in' },
          { pin: 3, stageIdx: 1, role: 'in' },
          { pin: 4, stageIdx: 1, role: 'in' },
          { pin: 5, stageIdx: 1, role: 'out' },
          { pin: 6, stageIdx: 1, role: 'out' },
          { pin: 7, stageIdx: 1, role: 'out' },
          { pin: 12, stageIdx: 2, role: 'in' },
          { pin: 11, stageIdx: 2, role: 'in' },
          { pin: 10, stageIdx: 2, role: 'in' },
          { pin: 9, stageIdx: 2, role: 'in' },
        ],
        half,
        bodyX,
        bodyRight,
        cx,
        pinY,
        true
      );
    }

    // 17. 74148 8-to-3 Priority Encoder
    if (p === '74148') {
      return renderArchStagePackage(
        [
          {
            heading: 'HIGH PRIORITY (~I4..~I7)',
            subline: 'Enable ~EI(5) & High Requests',
            footer: 'Outputs ~GS(14), ~EO(15)',
            y: topPad + 16,
            h: 204,
          },
          {
            heading: 'PRIORITY & BINARY ENCODE',
            subline: '~I0(10)..~I3(13) Priority Mask',
            footer: 'Code Out ~A2(6), ~A1(7), ~A0(9)',
            y: topPad + 238,
            h: 216,
          },
        ],
        [
          { pin: 1, stageIdx: 0, role: 'in' },
          { pin: 2, stageIdx: 0, role: 'in' },
          { pin: 3, stageIdx: 0, role: 'in' },
          { pin: 4, stageIdx: 0, role: 'in' },
          { pin: 5, stageIdx: 0, role: 'ctl' },
          { pin: 15, stageIdx: 0, role: 'out' },
          { pin: 14, stageIdx: 0, role: 'out' },
          { pin: 13, stageIdx: 1, role: 'in' },
          { pin: 12, stageIdx: 1, role: 'in' },
          { pin: 11, stageIdx: 1, role: 'in' },
          { pin: 10, stageIdx: 1, role: 'in' },
          { pin: 9, stageIdx: 1, role: 'out' },
          { pin: 7, stageIdx: 1, role: 'out' },
          { pin: 6, stageIdx: 1, role: 'out' },
        ],
        half,
        bodyX,
        bodyRight,
        cx,
        pinY,
        true
      );
    }

    // 18. 74151 8-to-1 Data Multiplexer
    if (p === '74151') {
      return renderArchStagePackage(
        [
          {
            heading: 'DATA CHANNELS D0..D7',
            subline: 'D0(4)..D3(1), D4(15)..D7(12)',
            footer: '8× AND Product Steering Gates',
            y: topPad + 16,
            h: 196,
          },
          {
            heading: 'SELECT DECODE & OUTPUT',
            subline: 'Sel S0(11), S1(10), S2(9) · ~EN(7)',
            footer: 'OR -> Y(5) & Inverted ~Y(6)',
            y: topPad + 230,
            h: 224,
          },
        ],
        [
          { pin: 1, stageIdx: 0, role: 'in' },
          { pin: 2, stageIdx: 0, role: 'in' },
          { pin: 3, stageIdx: 0, role: 'in' },
          { pin: 4, stageIdx: 0, role: 'in' },
          { pin: 15, stageIdx: 0, role: 'in' },
          { pin: 14, stageIdx: 0, role: 'in' },
          { pin: 13, stageIdx: 0, role: 'in' },
          { pin: 12, stageIdx: 0, role: 'in' },
          { pin: 5, stageIdx: 1, role: 'out' },
          { pin: 6, stageIdx: 1, role: 'out' },
          { pin: 7, stageIdx: 1, role: 'ctl' },
          { pin: 11, stageIdx: 1, role: 'in' },
          { pin: 10, stageIdx: 1, role: 'in' },
          { pin: 9, stageIdx: 1, role: 'in' },
        ],
        half,
        bodyX,
        bodyRight,
        cx,
        pinY,
        true
      );
    }

    // 19. 7446 & 7447 BCD-to-7-Segment Decoders / Drivers
    if (p === '7446' || p === '7447') {
      return renderArchStagePackage(
        [
          {
            heading: 'BCD INPUT & BLANKING',
            subline: 'BCD D(6), C(2), B(1), A(7)',
            footer: '~LT(3) · ~BI/~RBO(4) · ~RBI(5)',
            y: topPad + 16,
            h: 204,
          },
          {
            heading: '7-SEG DECODE DRIVERS',
            subline: 'NAND Matrix (0..9 + Symbols)',
            footer: 'Open-Collector Out ~a..~g',
            y: topPad + 238,
            h: 216,
          },
        ],
        [
          { pin: 1, stageIdx: 0, role: 'in' },
          { pin: 2, stageIdx: 0, role: 'in' },
          { pin: 3, stageIdx: 0, role: 'ctl' },
          { pin: 4, stageIdx: 0, role: 'ctl' },
          { pin: 5, stageIdx: 0, role: 'ctl' },
          { pin: 6, stageIdx: 0, role: 'in' },
          { pin: 7, stageIdx: 0, role: 'in' },
          { pin: 15, stageIdx: 1, role: 'out' },
          { pin: 14, stageIdx: 1, role: 'out' },
          { pin: 13, stageIdx: 1, role: 'out' },
          { pin: 12, stageIdx: 1, role: 'out' },
          { pin: 11, stageIdx: 1, role: 'out' },
          { pin: 10, stageIdx: 1, role: 'out' },
          { pin: 9, stageIdx: 1, role: 'out' },
        ],
        half,
        bodyX,
        bodyRight,
        cx,
        pinY,
        true
      );
    }

    // 20. 6116 2K × 8 Static CMOS RAM (DIP-24)
    if (p === '6116') {
      return renderArchStagePackage(
        [
          {
            heading: 'ADDRESS ROW/COL DECODERS',
            subline: 'A0..A10 -> 2,048 Byte Words',
            footer: 'Pins 1..8, 23, 22, 19',
            y: topPad + 12,
            h: 168,
          },
          {
            heading: '16K-BIT 6T CMOS MATRIX',
            subline: '128 × 128 Static Latch Array',
            footer: 'Cross-Coupled CMOS SRAM Cells',
            y: topPad + 198,
            h: 146,
          },
          {
            heading: 'BUS CONTROL & TRI-STATE',
            subline: '~CE(18), ~RD(20), ~WR(21)',
            footer: 'Bidirectional Data Bus D0..D7',
            y: topPad + 362,
            h: 288,
          },
        ],
        [
          { pin: 1, stageIdx: 0, role: 'in' },
          { pin: 2, stageIdx: 0, role: 'in' },
          { pin: 3, stageIdx: 0, role: 'in' },
          { pin: 4, stageIdx: 0, role: 'in' },
          { pin: 5, stageIdx: 0, role: 'in' },
          { pin: 6, stageIdx: 0, role: 'in' },
          { pin: 7, stageIdx: 0, role: 'in' },
          { pin: 8, stageIdx: 0, role: 'in' },
          { pin: 23, stageIdx: 0, role: 'in' },
          { pin: 22, stageIdx: 0, role: 'in' },
          { pin: 19, stageIdx: 0, role: 'in' },
          { pin: 21, stageIdx: 2, role: 'ctl' },
          { pin: 20, stageIdx: 2, role: 'ctl' },
          { pin: 18, stageIdx: 2, role: 'ctl' },
          { pin: 9, stageIdx: 2, role: 'bidir' },
          { pin: 10, stageIdx: 2, role: 'bidir' },
          { pin: 11, stageIdx: 2, role: 'bidir' },
          { pin: 13, stageIdx: 2, role: 'bidir' },
          { pin: 14, stageIdx: 2, role: 'bidir' },
          { pin: 15, stageIdx: 2, role: 'bidir' },
          { pin: 16, stageIdx: 2, role: 'bidir' },
          { pin: 17, stageIdx: 2, role: 'bidir' },
        ],
        half,
        bodyX,
        bodyRight,
        cx,
        pinY,
        true
      );
    }

    return null;
  };

  return (
    <svg
      viewBox={`34 2 480 ${svgH - 4}`}
      preserveAspectRatio="xMidYMid meet"
      data-testid="package-pinout-svg"
      className="w-full h-auto block"
    >
      {/* Top Package Header */}
      <text
        x={cx}
        y={17}
        textAnchor="middle"
        fill="var(--sch-ink)"
        fontSize={10.4}
        fontWeight={700}
        fontFamily="IBM Plex Mono, monospace"
      >
        {ic.partNumber} ({ic.packageType}) — INTERNAL GATE &amp; PIN WIRING DIAGRAM
      </text>

      {/* DIP IC Molded Package Outline */}
      <rect
        x={bodyX}
        y={topPad}
        width={bodyW}
        height={bodyH}
        rx={7}
        fill="var(--sch-body-bg)"
        stroke="var(--sch-body-stroke)"
        strokeWidth={2.2}
      />

      {/* Inner Die Cavity Border */}
      <rect
        x={bodyX + 6}
        y={topPad + 6}
        width={bodyW - 12}
        height={bodyH - 12}
        rx={4.5}
        fill="none"
        stroke="var(--sch-cavity-stroke)"
        strokeWidth={1}
        strokeDasharray="4 3"
      />

      {/* Top Pin-1 Orientation Half-Moon Notch */}
      <path
        d={`M ${cx - 18} ${topPad} A 18 18 0 0 0 ${cx + 18} ${topPad}`}
        fill="var(--sch-notch-bg)"
        stroke="var(--sch-body-stroke)"
        strokeWidth={1.8}
      />
      <circle cx={bodyX + 16} cy={topPad + 14} r={3.5} fill="var(--sch-accent)" />

      {/* Internal Gate / Flip-Flop / Architectural Stage Wiring */}
      {renderInternalGateWiring()}

      {/* Left & Right Squarish-Rounded DIP Pin Boxes and Signal Labels */}
      {Array.from({ length: half }).map((_, idx) => {
        const leftPin = ic.pins.find((p) => p.pin === idx + 1)!;
        const rightPin = ic.pins.find((p) => p.pin === ic.pinCount - idx)!;
        const py = pinY(idx + 1);

        const leftIsActiveLow = leftPin.name.startsWith('~') || leftPin.name.includes('~');
        const rightIsActiveLow = rightPin.name.startsWith('~') || rightPin.name.includes('~');

        return (
          <g key={idx}>
            <rect
              x={bodyX - 24}
              y={py - 10.5}
              width={24}
              height={21}
              rx={4}
              fill="var(--sch-pin-bg)"
              stroke="var(--sch-pin-stroke)"
              strokeWidth={1.45}
            />
            <text
              x={bodyX - 12}
              y={py + 3.8}
              textAnchor="middle"
              fill="var(--sch-ink)"
              fontSize={10.5}
              fontWeight={700}
              fontFamily="IBM Plex Mono, monospace"
            >
              {leftPin.pin}
            </text>
            {leftIsActiveLow && (
              <circle
                cx={bodyX + 4}
                cy={py}
                r={3}
                fill="var(--sch-body-bg)"
                stroke="var(--sch-gate-stroke)"
                strokeWidth={1.3}
              />
            )}
            <SvgLogicText
              x={bodyX - 30}
              y={py + 4.0}
              text={leftPin.name}
              textAnchor="end"
              fill={pinColor(leftPin.direction)}
              fontSize={10.5}
              fontWeight={700}
              fontFamily="IBM Plex Mono, monospace"
            />

            <rect
              x={bodyRight}
              y={py - 10.5}
              width={24}
              height={21}
              rx={4}
              fill="var(--sch-pin-bg)"
              stroke="var(--sch-pin-stroke)"
              strokeWidth={1.45}
            />
            <text
              x={bodyRight + 12}
              y={py + 3.8}
              textAnchor="middle"
              fill="var(--sch-ink)"
              fontSize={10.5}
              fontWeight={700}
              fontFamily="IBM Plex Mono, monospace"
            >
              {rightPin.pin}
            </text>
            {rightIsActiveLow && (
              <circle
                cx={bodyRight - 4}
                cy={py}
                r={3}
                fill="var(--sch-body-bg)"
                stroke="var(--sch-gate-stroke)"
                strokeWidth={1.3}
              />
            )}
            <SvgLogicText
              x={bodyRight + 30}
              y={py + 4.0}
              text={rightPin.name}
              textAnchor="start"
              fill={pinColor(rightPin.direction)}
              fontSize={10.5}
              fontWeight={700}
              fontFamily="IBM Plex Mono, monospace"
            />
          </g>
        );
      })}

      {/* Bottom Legend Strip */}
      <text
        x={cx}
        y={svgH - 10}
        textAnchor="middle"
        fill="var(--sch-ink-muted)"
        fontSize={8.2}
        fontWeight={600}
        fontFamily="IBM Plex Mono, monospace"
      >
        Blue: Inputs/Controls · Green: Outputs/I/O · Orange: Supply ({ic.supplyVoltage})
      </text>
    </svg>
  );
};

function formatPinDirectionLabel(dir: PinDirection): { text: string; colorClass: string } {
  switch (dir) {
    case 'input':
      return { text: 'Input', colorClass: 'text-sig-in' };
    case 'output':
      return { text: 'Output', colorClass: 'text-sig-out' };
    case 'open-collector':
      return { text: 'Open-Col', colorClass: 'text-sig-out' };
    case 'bidirectional':
      return { text: 'I/O', colorClass: 'text-sig-out' };
    case 'power-vcc':
      return { text: 'VCC', colorClass: 'text-accent' };
    case 'power-gnd':
      return { text: 'GND', colorClass: 'text-ink/75' };
    case 'nc':
      return { text: 'NC', colorClass: 'text-ink/40' };
  }
}

export const ICLibraryView: React.FC = () => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ICCategory | 'all'>('all');
  const [selectedPart, setSelectedPart] = useState('7400');

  const filtered = useMemo(() => filterICDefinitions(query, category), [query, category]);
  const selectedIC = getICDefinition(selectedPart) ?? filtered[0] ?? getICDefinition('7400')!;
  const fits16PinSocket = canInsertIntoZif(selectedIC.partNumber, 'ZIF1').ok;

  const categories: Array<{ id: ICCategory | 'all'; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'logic-gates', label: 'Gates' },
    { id: 'combinational', label: 'Comb.' },
    { id: 'sequential', label: 'Seq.' },
    { id: 'memory', label: 'RAM' },
  ];

  // Collect structured column headers for the Functional Truth Table
  const truthTableSchema = useMemo(() => {
    const inputKeys: string[] = [];
    const outputKeys: string[] = [];
    for (const row of selectedIC.truthTablePreview) {
      for (const k of Object.keys(row.inputs)) {
        if (!inputKeys.includes(k)) inputKeys.push(k);
      }
      for (const k of Object.keys(row.outputs)) {
        if (!outputKeys.includes(k)) outputKeys.push(k);
      }
    }
    const hasNotes = selectedIC.truthTablePreview.some((r) => Boolean(r.note));
    return { inputKeys, outputKeys, hasNotes };
  }, [selectedIC]);

  const vccPin = selectedIC.pins.find((p) => p.direction === 'power-vcc');
  const gndPin = selectedIC.pins.find((p) => p.direction === 'power-gnd');
  const inputPinsList = selectedIC.pins.filter((p) => p.direction === 'input');
  const outputPinsList = selectedIC.pins.filter(
    (p) =>
      p.direction === 'output' ||
      p.direction === 'open-collector' ||
      p.direction === 'bidirectional'
  );
  const pinRowPadClass = selectedIC.pinCount >= 24 ? 'py-[4.5px]' : 'py-1.5';

  const renderPinRows = (pins: typeof selectedIC.pins) => (
    <table className="w-full flex-1 h-full text-left text-xs border-collapse tabular-nums">
      <thead className="bg-surface-subtle dark:bg-canvas text-ink/65 border-b border-ink/10 font-mono text-[10.5px]">
        <tr>
          <th className="py-1.5 px-3 w-12">Pin</th>
          <th className="py-1.5 px-2.5 w-24">Symbol</th>
          <th className="py-1.5 px-2.5 w-18">Type</th>
          <th className="py-1.5 px-3 font-sans font-semibold">Function</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-ink/10">
        {pins.map((pin) => {
          const dirMeta = formatPinDirectionLabel(pin.direction);
          return (
            <tr key={pin.pin} className="hover:bg-surface-subtle/60 dark:hover:bg-canvas/60">
              <td className={`${pinRowPadClass} px-3 font-mono font-bold text-accent`}>
                {pin.pin}
              </td>
              <td
                className={`${pinRowPadClass} px-2.5 font-mono font-semibold text-ink whitespace-nowrap`}
              >
                <LogicText text={pin.name} />
              </td>
              <td
                className={`${pinRowPadClass} px-2.5 font-mono text-[11px] font-semibold whitespace-nowrap ${dirMeta.colorClass}`}
              >
                {dirMeta.text}
              </td>
              <td className={`${pinRowPadClass} px-3 text-ink/80 leading-snug`}>
                <LogicText text={pin.description} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );

  return (
    <main className="flex-1 min-h-0 overflow-hidden bg-canvas text-ink flex flex-col lg:flex-row transition-colors duration-200">
      {/* Left Catalog Sidebar */}
      <aside className="w-full lg:w-76 border-b lg:border-b-0 lg:border-r border-ink/10 bg-surface text-ink flex flex-col max-h-64 lg:max-h-none shrink-0">
        <div className="p-3.5 border-b border-ink/10 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BookOpen className="w-3.5 h-3.5 text-accent shrink-0" />
              <h2 className="text-xs font-mono font-bold uppercase tracking-[0.12em] text-ink">
                IC Reference Manual
              </h2>
            </div>
            <span className="text-[11px] font-mono text-ink/60 tabular-nums">
              {filtered.length}/25
            </span>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-ink/45 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search 7400, NAND, JK, MUX, RAM..."
              aria-label="Search IC library"
              className="w-full pl-8 pr-7 py-1.5 text-xs bg-canvas border border-ink/15 rounded-[4px] text-ink placeholder-ink/40 focus:outline-none focus:border-accent"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear IC search"
                onClick={() => setQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-ink/50 hover:text-ink cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Single-Row Segmented Category Filter */}
          <div
            role="tablist"
            aria-label="Filter IC categories"
            className="grid grid-cols-5 gap-1 p-0.5 bg-surface-subtle dark:bg-canvas rounded-[4px] border border-ink/10"
          >
            {categories.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategory(cat.id)}
                  className={`py-1 px-1 text-[11px] font-mono uppercase rounded-[2px] whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-accent text-white font-bold'
                      : 'text-ink/65 hover:text-ink'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable IC List */}
        <div className="flex-1 overflow-y-auto divide-y divide-ink/10" data-testid="ic-library-list">
          {filtered.map((ic) => {
            const active = ic.partNumber === selectedIC.partNumber;
            return (
              <button
                key={ic.partNumber}
                type="button"
                data-testid={`library-ic-${ic.partNumber}`}
                onClick={() => setSelectedPart(ic.partNumber)}
                className={`w-full text-left px-3.5 py-2.5 transition-colors cursor-pointer ${
                  active
                    ? 'bg-surface-subtle dark:bg-canvas text-ink'
                    : 'hover:bg-surface-subtle/60 dark:hover:bg-canvas/60 text-ink/85'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    className={`font-mono text-sm font-bold tracking-tight ${
                      active ? 'text-accent' : 'text-ink'
                    }`}
                  >
                    {ic.partNumber}
                  </span>
                  <span
                    className={`font-mono text-[10.5px] ${
                      active ? 'text-ink/70' : 'text-ink/50'
                    }`}
                  >
                    {ic.family} · {ic.pinCount}P
                  </span>
                </div>
                <div
                  className={`text-xs mt-0.5 truncate ${
                    active ? 'text-ink/85' : 'text-ink/55'
                  }`}
                >
                  {ic.name}
                </div>
              </button>
            );
          })}
          {filtered.length === 0 && (
            <div className="p-6 text-center text-xs text-ink/60">
              No IC models match &ldquo;{query}&rdquo;.
            </div>
          )}
        </div>
      </aside>

      {/* Right Semiconductor Datasheet Studio (Pure Reference — Zero Direct Insertion) */}
      <section className="flex-1 min-w-0 overflow-y-auto p-4 lg:p-5" data-testid="ic-datasheet-view">
        <div className="max-w-6xl mx-auto space-y-4">
          {/* 1. Structured Dual-Theme Datasheet Header with Full-Width Title & Integrated Spec Bar */}
          <header
            data-testid="ic-datasheet-header"
            className="bg-surface border border-ink/10 rounded-[6px] overflow-hidden text-ink shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none"
          >
            {/* Top Identity Band */}
            <div className="px-5 py-4 sm:px-6 sm:py-5 space-y-2">
              <div className="text-[11px] font-mono text-accent uppercase tracking-[0.14em] flex items-center flex-wrap gap-x-2 gap-y-0.5">
                <span>{CATEGORY_LABELS[selectedIC.category]}</span>
                <span className="text-ink/30" aria-hidden="true">·</span>
                <span>{selectedIC.family} Logic</span>
                <span className="text-ink/30" aria-hidden="true">·</span>
                <span>{selectedIC.packageType}</span>
              </div>

              <h1 className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 text-xl sm:text-2xl tracking-tight leading-snug">
                <span className="font-mono font-bold text-accent shrink-0">
                  {selectedIC.partNumber}
                </span>
                <span className="text-ink/30 font-light select-none" aria-hidden="true">
                  —
                </span>
                <span className="font-sans font-semibold text-ink">
                  {selectedIC.name}
                </span>
              </h1>

              <p className="text-xs sm:text-[13.5px] text-ink/70 leading-relaxed max-w-3xl">
                <LogicText text={selectedIC.description} />
              </p>
            </div>

            {/* Integrated Full-Width 4-Column Hardware Specification Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 border-t border-ink/10 bg-surface-subtle dark:bg-surface-subtle divide-y sm:divide-y-0 sm:divide-x divide-ink/10 tabular-nums">
              <div className="px-5 py-3">
                <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-ink/55">
                  Package
                </div>
                <div className="text-sm font-mono font-bold text-ink mt-0.5 whitespace-nowrap">
                  {selectedIC.packageType}
                </div>
              </div>
              <div className="px-5 py-3">
                <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-ink/55">
                  Supply Voltage
                </div>
                <div className="text-sm font-mono font-bold text-ink mt-0.5 whitespace-nowrap">
                  {selectedIC.supplyVoltage}
                </div>
              </div>
              <div className="px-5 py-3">
                <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-ink/55">
                  Prop. Delay
                </div>
                <div className="text-sm font-mono font-bold text-ink mt-0.5 whitespace-nowrap">
                  {selectedIC.propagationDelayNs} ns
                </div>
              </div>
              <div className="px-5 py-3">
                <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-ink/55">
                  Socket Fit
                </div>
                <div className="text-sm font-mono font-bold text-accent mt-0.5 whitespace-nowrap">
                  {fits16PinSocket ? 'Soc-1..5' : 'Soc-5'}
                </div>
              </div>
            </div>
          </header>

          {/* 2. Row 1: Naturally Height-Matched Pair — Physical DIP Pinout (Left) + Pin-by-Pin Reference (Right) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
            {/* Left: Physical DIP Package Pinout & Internal Wiring */}
            <div
              data-testid="package-pinout-card"
              className="xl:col-span-5 bg-surface border border-ink/10 rounded-[4px] overflow-hidden flex flex-col shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none"
            >
              <div className="px-4 py-2.5 bg-surface-subtle dark:bg-canvas border-b border-ink/10 flex items-center justify-between gap-2 shrink-0">
                <h2 className="text-xs font-mono font-bold uppercase tracking-[0.1em] text-ink truncate min-w-0">
                  Package Pinout &amp; Wiring
                </h2>
                <span className="text-[11px] font-mono text-accent whitespace-nowrap shrink-0">
                  Top View · {selectedIC.pinCount}P
                </span>
              </div>
              <div className="p-2.5 flex-1 flex items-center justify-center bg-surface-canvas">
                <DIPPinoutDiagram ic={selectedIC} />
              </div>
            </div>

            {/* Right: Pin-by-Pin Function Reference */}
            <div
              data-testid="pin-config-table-card"
              className="xl:col-span-7 bg-surface border border-ink/10 rounded-[4px] overflow-hidden flex flex-col shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none"
            >
              <div className="px-4 py-2.5 bg-surface-subtle dark:bg-canvas border-b border-ink/10 flex items-center justify-between gap-2 shrink-0">
                <h2 className="text-xs font-mono font-bold uppercase tracking-[0.1em] text-ink truncate min-w-0">
                  Pin-by-Pin Function Reference
                </h2>
                <span className="text-[11px] font-mono text-accent whitespace-nowrap shrink-0">
                  VCC: Pin {vccPin?.pin ?? '—'} · GND: Pin {gndPin?.pin ?? '—'}
                </span>
              </div>
              <div className="overflow-x-auto flex-1 flex flex-col">
                {renderPinRows(selectedIC.pins)}
              </div>
            </div>
          </div>

          {/* 3. Row 2: Height-Matched Pair — Functional Summary & Truth Table (Left) + Internal Logic & Gate-Level Structure (Right) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
            {/* Left: Reference Overview, Structured Multi-Column Truth Table & Hardware Wiring Summary */}
            <div
              data-testid="functional-truth-table-card"
              className="xl:col-span-6 bg-surface border border-ink/10 rounded-[4px] overflow-hidden flex flex-col shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none"
            >
              <div className="px-4 py-2.5 bg-surface-subtle dark:bg-canvas border-b border-ink/10 flex items-center justify-between gap-2 shrink-0">
                <h2 className="text-xs font-mono font-bold uppercase tracking-[0.1em] text-ink truncate min-w-0">
                  Functional Summary &amp; Truth Table
                </h2>
                <span className="text-[11px] font-mono text-accent whitespace-nowrap shrink-0">
                  {selectedIC.family} · {selectedIC.packageType}
                </span>
              </div>
              <div className="px-4 py-2.5 border-b border-ink/10 bg-surface-canvas shrink-0">
                <p className="text-xs text-ink/80 leading-relaxed">
                  <LogicText text={selectedIC.datasheetSummary} />
                </p>
              </div>

              {selectedIC.truthTablePreview.length > 0 && (
                <div className="overflow-x-auto flex-1 flex flex-col">
                  <table className="w-full flex-1 h-full text-center text-xs font-mono border-collapse tabular-nums">
                    <thead>
                      <tr className="bg-surface-subtle dark:bg-canvas border-b border-ink/10 text-[11px] text-ink/75">
                        {truthTableSchema.inputKeys.map((k, idx) => (
                          <th
                            key={`in-${k}`}
                            className={`py-2 px-2.5 font-semibold whitespace-nowrap ${
                              idx === truthTableSchema.inputKeys.length - 1
                                ? 'border-r border-ink/10'
                                : ''
                            }`}
                          >
                            <LogicText text={k} />
                          </th>
                        ))}
                        {truthTableSchema.outputKeys.map((k, idx) => (
                          <th
                            key={`out-${k}`}
                            className={`py-2 px-2.5 font-semibold text-accent bg-surface-subtle dark:bg-canvas whitespace-nowrap ${
                              idx === truthTableSchema.outputKeys.length - 1 &&
                              truthTableSchema.hasNotes
                                ? 'border-r border-ink/10'
                                : ''
                            }`}
                          >
                            <LogicText text={k} />
                          </th>
                        ))}
                        {truthTableSchema.hasNotes && (
                          <th className="py-2 px-3 text-left font-sans font-semibold text-ink/65">
                            Behavior
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ink/10">
                      {selectedIC.truthTablePreview.map((row, idx) => (
                        <tr key={idx} className="hover:bg-surface-subtle/60 dark:hover:bg-canvas/60">
                          {truthTableSchema.inputKeys.map((k, cIdx) => (
                            <td
                              key={`in-v-${k}`}
                              className={`py-2 px-2.5 text-ink/85 ${
                                cIdx === truthTableSchema.inputKeys.length - 1
                                  ? 'border-r border-ink/10'
                                  : ''
                              }`}
                            >
                              <LogicText text={row.inputs[k] ?? '—'} />
                            </td>
                          ))}
                          {truthTableSchema.outputKeys.map((k, cIdx) => (
                            <td
                              key={`out-v-${k}`}
                              className={`py-2 px-2.5 font-semibold text-sig-out bg-surface-subtle/40 dark:bg-canvas/40 ${
                                cIdx === truthTableSchema.outputKeys.length - 1 &&
                                truthTableSchema.hasNotes
                                  ? 'border-r border-ink/10'
                                  : ''
                              }`}
                            >
                              <LogicText text={row.outputs[k] ?? '—'} />
                            </td>
                          ))}
                          {truthTableSchema.hasNotes && (
                            <td className="py-2 px-3 text-left font-sans text-[11px] text-ink/65">
                              <LogicText text={row.note ?? ''} />
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Hardware & Bench Wiring Quick-Reference Strip */}
              <div className="border-t border-ink/10 bg-surface-subtle dark:bg-canvas grid grid-cols-3 divide-x divide-ink/10 text-[11px] shrink-0">
                <div className="px-3 py-2">
                  <div className="text-[10px] text-ink/55">Supply &amp; Ground</div>
                  <div className="font-mono font-semibold text-ink mt-0.5 whitespace-nowrap">
                    VCC: {vccPin?.pin ?? '—'} · GND: {gndPin?.pin ?? '—'}
                  </div>
                </div>
                <div className="px-3 py-2">
                  <div className="text-[10px] text-ink/55">Signal Pins</div>
                  <div className="font-mono font-semibold text-sig-in mt-0.5 whitespace-nowrap">
                    {inputPinsList.length} IN · {outputPinsList.length} OUT
                  </div>
                </div>
                <div className="px-3 py-2">
                  <div className="text-[10px] text-ink/55">Bench Power</div>
                  <div className="font-mono font-semibold text-accent mt-0.5 whitespace-nowrap">
                    +5V &amp; GND ({fits16PinSocket ? 'Soc-1..5' : 'Soc-5'})
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Internal Logic & Gate-Level Structure with Internal Logic | DIP Pinout Toggle */}
            <div
              data-testid="internal-logic-card"
              className="xl:col-span-6 bg-surface border border-ink/10 rounded-[4px] overflow-hidden flex flex-col shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none"
            >
              <div className="px-4 py-2.5 bg-surface-subtle dark:bg-canvas border-b border-ink/10 flex items-center justify-between gap-2 shrink-0">
                <h2 className="text-xs font-mono font-bold uppercase tracking-[0.1em] text-ink truncate min-w-0">
                  Internal Logic &amp; Gate-Level Structure
                </h2>
                <span className="text-[11px] font-mono text-accent whitespace-nowrap shrink-0">
                  IEEE/ANSI Schematic
                </span>
              </div>
              <div className="p-3 flex-1 flex items-center justify-center bg-surface-canvas">
                <ICInternalDiagram ic={selectedIC} compact />
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
};
