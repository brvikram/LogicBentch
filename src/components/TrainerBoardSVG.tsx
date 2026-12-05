import React, { useEffect, useMemo, useRef, useState } from 'react';
import { canInsertIntoZif, getICDefinition } from '../ic-library';
import {
  getConnectedPinDisplayName,
  getDisplayedZifPinInfo,
} from '../simulation/netlist';
import { useLabStore } from '../store/useLabStore';
import {
  ALL_ZIF_SOCKETS,
  BOARD_HEIGHT,
  BOARD_WIDTH,
  buildTerminalRegistry,
  computeWirePath,
  getLedColX,
  getPatchCordGrabScale,
  getSwitchX,
  getTopRowLayout,
  getZifLayout,
  polylineIntersectsRect,
  rerouteDraggedWire,
  routeAllWires,
  TopRowLayout,
  WIRE_COLOR_HEX,
} from '../trainer/boardLayout';
import {
  computeCordElasticTension,
  CordSpringState,
  createCordSpringState,
  releaseCordSpring,
  stepCordSpring,
} from '../trainer/cordPhysics';
import { computeICThermalProfile } from '../trainer/icThermal';
import { LogicLevel, TerminalId, ZIFSocketId } from '../types/circuit';
import { LiveOscilloscopeTrace } from './LiveOscilloscopeTrace';
import { SvgLogicText, stripTildeText } from './LogicLabel';



function ledFill(lvl: LogicLevel, powerOn: boolean): { fill: string; ring: string; lit: boolean } {
  if (!powerOn) return { fill: 'url(#dkt-led-unlit)', ring: 'rgba(18, 22, 28, 0.88)', lit: false };
  if (lvl === 1) return { fill: 'url(#dkt-led-red)', ring: 'rgba(255, 68, 68, 0.65)', lit: true };
  if (lvl === 'X') return { fill: 'url(#dkt-led-warn)', ring: 'rgba(246, 198, 102, 0.55)', lit: true };
  return { fill: 'url(#dkt-led-unlit)', ring: 'rgba(18, 22, 28, 0.88)', lit: false };
}

function computePlugTangentDeg(
  pts: Array<{ x: number; y: number }> | undefined,
  atEnd: boolean,
  fallbackFrom: { x: number; y: number },
  fallbackTo: { x: number; y: number }
): number {
  if (pts && pts.length >= 2) {
    const anchor = atEnd ? pts[pts.length - 1] : pts[0];
    // Walk outward along the sampled curve until ~10px away for a smooth, stable boot angle
    const step = atEnd ? -1 : 1;
    let idx = atEnd ? pts.length - 2 : 1;
    let target = pts[idx];
    while (idx >= 0 && idx < pts.length) {
      const p = pts[idx];
      target = p;
      if (Math.hypot(p.x - anchor.x, p.y - anchor.y) >= 10) break;
      idx += step;
    }
    const dx = target.x - anchor.x;
    const dy = target.y - anchor.y;
    if (Math.hypot(dx, dy) > 0.5) {
      return (Math.atan2(dy, dx) * 180) / Math.PI;
    }
  }
  const dx = atEnd ? fallbackFrom.x - fallbackTo.x : fallbackTo.x - fallbackFrom.x;
  const dy = atEnd ? fallbackFrom.y - fallbackTo.y : fallbackTo.y - fallbackFrom.y;
  return (Math.atan2(dy, dx) * 180) / Math.PI;
}

function pinDirectionColor(dir: string | null): string {
  if (dir === 'power-vcc') return '#FF8A80';
  if (dir === 'power-gnd') return '#9CD0F5';
  if (dir === 'output' || dir === 'open-collector' || dir === 'bidirectional') return '#8EE3B0';
  return '#F4F3EE';
}

function formatBusHexFromLevels(levels: LogicLevel[], powerOn: boolean): string {
  if (!powerOn) return '----';
  const nibbles: string[] = [];
  // MSB nibble first (L15..L12, L11..L8, L7..L4, L3..L0)
  for (let n = 3; n >= 0; n--) {
    let val = 0;
    let hasX = false;
    let hasZ = false;
    for (let bit = 0; bit < 4; bit++) {
      const lvl = levels[n * 4 + bit] ?? 'Z';
      if (lvl === 1) val |= 1 << bit;
      else if (lvl === 'X') hasX = true;
      else if (lvl === 'Z') hasZ = true;
    }
    if (hasX) nibbles.push('X');
    else if (hasZ) nibbles.push('-');
    else nibbles.push(val.toString(16).toUpperCase());
  }
  return nibbles.join('');
}

function formatSwitchesHex(switches: Array<0 | 1>): string {
  let val = 0;
  for (let i = 0; i < 16; i++) {
    if (switches[i] === 1) val |= 1 << i;
  }
  return `0x${val.toString(16).toUpperCase().padStart(4, '0')}`;
}

interface SevenSegSVGProps {
  x: number;
  y: number;
  label: string;
  segments: { a: boolean; b: boolean; c: boolean; d: boolean; e: boolean; f: boolean; g: boolean; dp: boolean };
  powerOn: boolean;
}

const SevenSegDigitSVG: React.FC<SevenSegSVGProps> = ({ x, y, label, segments, powerOn }) => {
  const onColor = '#F34A3D';
  const onCore = '#FF9F8E';
  const onHalo = 'rgba(240, 68, 56, 0.42)';
  const offColor = '#251819';

  const renderSeg = (points: string, active: boolean) => {
    const lit = powerOn && active;
    return (
      <>
        {lit && (
          <polygon
            points={points}
            fill={onHalo}
            stroke={onHalo}
            strokeWidth={3.6}
            strokeLinejoin="round"
            filter="url(#dkt-led-bloom)"
          />
        )}
        <polygon points={points} fill={lit ? onColor : offColor} />
        {lit && (
          <polygon
            points={points}
            fill="none"
            stroke={onCore}
            strokeOpacity={0.34}
            strokeWidth={0.75}
            strokeLinejoin="round"
          />
        )}
      </>
    );
  };

  return (
    <g transform={`translate(${x}, ${y})`}>
      {/* 3D Extruded Smoked Acrylic Outer Housing & Soft Contact Shadow */}
      <rect x={1.2} y={1.8} width={74} height={106} rx={4} fill="rgba(2,5,8,0.56)" />
      <rect x={0} y={0} width={74} height={106} rx={4} fill="#14181D" stroke="#4D5763" strokeWidth={1.1} />
      {/* Upper-left machined housing chamfer catch-light */}
      <line x1={3} y1={0.9} x2={71} y2={0.9} stroke="rgba(255,255,255,0.2)" strokeWidth={0.8} pointerEvents="none" />
      <line x1={0.9} y1={3} x2={0.9} y2={103} stroke="rgba(255,255,255,0.12)" strokeWidth={0.7} pointerEvents="none" />
      {/* Deep recessed ruby-tinted optical filter well */}
      <rect x={4} y={4} width={66} height={98} rx={2.5} fill="#120B0C" stroke="#2D2022" strokeWidth={0.9} />
      {/* Top & left inner bezel cavity drop-shadow */}
      <line x1={5} y1={5.2} x2={69} y2={5.2} stroke="rgba(0,0,0,0.82)" strokeWidth={1.6} pointerEvents="none" />
      <line x1={5.2} y1={5} x2={5.2} y2={101} stroke="rgba(0,0,0,0.62)" strokeWidth={1.2} pointerEvents="none" />
      {/* Subtle diagonal anti-glare acrylic lens reflection */}
      <path d="M 5.5 5.5 L 52 5.5 L 5.5 54 Z" fill="rgba(255,255,255,0.042)" pointerEvents="none" />
      <path d="M 68.5 64 L 68.5 100.5 L 34 100.5 Z" fill="rgba(255,190,185,0.02)" pointerEvents="none" />
      <text x={8} y={16} fill="#9AA4AE" fontSize={9.5} fontWeight={700} fontFamily="IBM Plex Mono, monospace">
        {label}
      </text>
      {/* Mitered 7-segment LED bars (a..g) */}
      {renderSeg('21,18 51,18 46.5,24 25.5,24', segments.a)}
      {renderSeg('53,20 57.5,24.5 54,48 49.5,52 46.5,47.5 49.5,24.5', segments.b)}
      {renderSeg('49.5,55 54,59 50.5,83 46,87.5 43,82.5 46,59', segments.c)}
      {renderSeg('16.5,83.5 43.5,83.5 47,89.5 13,89.5', segments.d)}
      {renderSeg('15.5,55 20,59 17,82 12.5,86.5 9.5,82 12.5,59', segments.e)}
      {renderSeg('19,20 23.5,24.5 20.5,47.5 16,52 12.5,48 16,24.5', segments.f)}
      {renderSeg('20,50 47,50 50.5,53.5 46.5,57 19.5,57 16,53.5', segments.g)}
      {/* Decimal point */}
      {powerOn && segments.dp && (
        <circle cx={60} cy={87} r={5.8} fill={onHalo} filter="url(#dkt-led-bloom)" />
      )}
      <circle cx={60} cy={87} r={3.3} fill={powerOn && segments.dp ? onColor : offColor} />
    </g>
  );
};

interface DragICState {
  instanceId: string;
  partNumber: string;
  silkscreen: string;
  pinCount: number;
  pinStepY: number;
  originSocketId: ZIFSocketId;
  originX: number;
  originY: number;
  currentX: number;
  currentY: number;
  chipW: number;
  chipH: number;
  phase: 'dragging' | 'returning' | 'deleting-drop' | 'deleting-close';
}

function isPointOverDustbin(x: number, y: number, dustbin: TopRowLayout['dustbin']): boolean {
  const inBox =
    x >= dustbin.x - 18 &&
    x <= dustbin.x + dustbin.width + 18 &&
    y >= dustbin.y - 14 &&
    y <= dustbin.y + dustbin.height + 18;
  const dist = Math.hypot(x - dustbin.centerX, y - dustbin.centerY);
  return inBox || dist <= 82;
}

function findSocketAtPoint(x: number, y: number, boardWidth: number): ZIFSocketId | null {
  for (const sockId of ALL_ZIF_SOCKETS) {
    const layout = getZifLayout(sockId, boardWidth);
    if (
      x >= layout.baseX &&
      x <= layout.baseX + layout.width &&
      y >= layout.topY &&
      y <= layout.topY + layout.height
    ) {
      return sockId;
    }
  }
  return null;
}

export interface TrainerBoardSVGProps {
  boardWidth?: number;
}

export const TrainerBoardSVG: React.FC<TrainerBoardSVGProps> = ({ boardWidth = BOARD_WIDTH }) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const topRow = useMemo(() => getTopRowLayout(boardWidth), [boardWidth]);
  const terminalMap = useMemo(() => buildTerminalRegistry(boardWidth), [boardWidth]);
  const terminalList = useMemo(() => Object.values(terminalMap), [terminalMap]);
  const getTerm = (id: TerminalId) => terminalMap[id];
  const terminalMapRef = useRef(terminalMap);
  terminalMapRef.current = terminalMap;

  const project = useLabStore((s) => s.project);
  const simulation = useLabStore((s) => s.simulation);
  const wiringFrom = useLabStore((s) => s.wiringFrom);
  const selectedWireId = useLabStore((s) => s.selectedWireId);
  const selectedWireIds = useLabStore((s) => s.selectedWireIds);
  const selectedWireColor = useLabStore((s) => s.selectedWireColor);
  const pendingInsertIC = useLabStore((s) => s.pendingInsertIC);
  const selectedICInstanceId = useLabStore((s) => s.selectedICInstanceId);

  const togglePower = useLabStore((s) => s.togglePower);
  const toggleSwitch = useLabStore((s) => s.toggleSwitch);
  const setClockMode = useLabStore((s) => s.setClockMode);
  const triggerManualClockPress = useLabStore((s) => s.triggerManualClockPress);
  const triggerSingleStepClock = useLabStore((s) => s.triggerSingleStepClock);
  const toggleAutoClock = useLabStore((s) => s.toggleAutoClock);
  const togglePulseGenerator = useLabStore((s) => s.togglePulseGenerator);
  const insertIC = useLabStore((s) => s.insertIC);
  const moveICToSocket = useLabStore((s) => s.moveICToSocket);
  const removeIC = useLabStore((s) => s.removeIC);
  const openLibraryForSocket = useLabStore((s) => s.openLibraryForSocket);
  const setSelectedICInstanceId = useLabStore((s) => s.setSelectedICInstanceId);
  const startOrCompleteWiring = useLabStore((s) => s.startOrCompleteWiring);
  const cancelWiring = useLabStore((s) => s.cancelWiring);
  const setSelectedWireId = useLabStore((s) => s.setSelectedWireId);
  const setSelectedWireIds = useLabStore((s) => s.setSelectedWireIds);
  const toggleSelectedWireId = useLabStore((s) => s.toggleSelectedWireId);
  const removeWire = useLabStore((s) => s.removeWire);
  const removeWires = useLabStore((s) => s.removeWires);
  const updateWireOffset = useLabStore((s) => s.updateWireOffset);

  const [pointerSvg, setPointerSvg] = useState<{ x: number; y: number } | null>(null);
  const [hoverTerminal, setHoverTerminal] = useState<TerminalId | null>(null);
  const [hoverDustbin, setHoverDustbin] = useState(false);
  const [hoverEmptySocket, setHoverEmptySocket] = useState<ZIFSocketId | null>(null);
  const [draggingWireMid, setDraggingWireMid] = useState<{
    wireId: string;
    startX: number;
    startY: number;
    origDx: number;
    origDy: number;
    grabScale: number;
  } | null>(null);
  const [liveWireDrag, setLiveWireDrag] = useState<{
    wireId: string;
    dx: number;
    dy: number;
    tension: number;
    lift: number;
  } | null>(null);
  const liveWireDragRef = useRef<{ wireId: string; dx: number; dy: number; hasMoved: boolean } | null>(null);
  const cordSpringRef = useRef<CordSpringState | null>(null);
  const cordRafRef = useRef<number | null>(null);
  const cordLastTsRef = useRef<number | null>(null);

  const [marqueeBox, setMarqueeBox] = useState<{
    startX: number;
    startY: number;
    currX: number;
    currY: number;
  } | null>(null);
  const marqueeStartRef = useRef<{ startX: number; startY: number } | null>(null);
  const lastMarqueeHitsRef = useRef<string[]>([]);

  const [dragIC, setDragIC] = useState<DragICState | null>(null);

  const { circuit } = project;
  const wiresRef = useRef(circuit.wires);
  wiresRef.current = circuit.wires;
  const isMarqueeDragging = marqueeBox !== null;

  const baseRoutedWires = useMemo(
    () => routeAllWires(circuit.wires, terminalMap, boardWidth),
    [circuit.wires, terminalMap, boardWidth]
  );

  // O(1) incremental single-wire rerouting during active 60fps drag gestures
  const routedWires = useMemo(() => {
    if (!liveWireDrag) return baseRoutedWires;
    const targetWire = circuit.wires.find((w) => w.id === liveWireDrag.wireId);
    if (!targetWire) return baseRoutedWires;
    const fromG = terminalMap[targetWire.from];
    const toG = terminalMap[targetWire.to];
    if (!fromG || !toG) return baseRoutedWires;
    return {
      ...baseRoutedWires,
      [targetWire.id]: rerouteDraggedWire(
        fromG,
        toG,
        targetWire.kind,
        liveWireDrag.dx,
        liveWireDrag.dy,
        baseRoutedWires[targetWire.id],
        boardWidth
      ),
    };
  }, [baseRoutedWires, liveWireDrag, circuit.wires, terminalMap, boardWidth]);
  const routedWiresRef = useRef(routedWires);
  routedWiresRef.current = routedWires;

  const occupiedSockets = new Set<TerminalId>();
  for (const w of circuit.wires) {
    occupiedSockets.add(w.from);
    occupiedSockets.add(w.to);
  }
  const expandT = topRow.expandT;

  const toSvgCoords = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const ctm = svg.getScreenCTM();
    if (ctm && typeof DOMPoint !== 'undefined') {
      const pt = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
      return { x: pt.x, y: pt.y };
    }
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * boardWidth,
      y: ((clientY - rect.top) / rect.height) * BOARD_HEIGHT,
    };
  };

  // Trigger smooth multi-stage deletion animation into the Dustbin
  const triggerAnimatedBinDelete = (icState: DragICState) => {
    const binCenterX = topRow.dustbin.centerX;
    const binCenterY = topRow.dustbin.centerY;
    // Stage 1: Bin opens cap at an angle & zooms in; IC flies into bin mouth & zooms out small
    setDragIC({
      ...icState,
      currentX: binCenterX - 2,
      currentY: binCenterY - 4,
      phase: 'deleting-drop',
    });

    setTimeout(() => {
      // Stage 2: IC is inside bin; cap closes back down & bin zooms back to normal
      setDragIC((prev) =>
        prev && prev.instanceId === icState.instanceId
          ? {
              ...prev,
              currentX: binCenterX,
              currentY: binCenterY + 12,
              phase: 'deleting-close',
            }
          : prev
      );
    }, 340);

    setTimeout(() => {
      // Stage 3: Complete deletion in store (pushes undo state automatically)
      removeIC(icState.instanceId);
      setDragIC((prev) => (prev && prev.instanceId === icState.instanceId ? null : prev));
    }, 620);
  };

  // Window-level mouse move / mouse up listeners while actively dragging an IC
  useEffect(() => {
    if (!dragIC || dragIC.phase !== 'dragging') return;

    const onWindowMouseMove = (e: MouseEvent) => {
      const pt = toSvgCoords(e.clientX, e.clientY);
      if (!pt) return;
      setDragIC((prev) =>
        prev && prev.phase === 'dragging'
          ? { ...prev, currentX: pt.x, currentY: pt.y }
          : prev
      );
    };

    const onWindowMouseUp = (e: MouseEvent) => {
      const pt = toSvgCoords(e.clientX, e.clientY);
      const dropX = pt ? pt.x : dragIC.currentX;
      const dropY = pt ? pt.y : dragIC.currentY;

      // 1. Check if dropped into the Dustbin
      if (isPointOverDustbin(dropX, dropY, topRow.dustbin)) {
        triggerAnimatedBinDelete(dragIC);
        return;
      }

      // 2. Check if dropped onto another empty compatible ZIF socket
      const targetSocket = findSocketAtPoint(dropX, dropY, boardWidth);
      if (targetSocket && targetSocket !== dragIC.originSocketId) {
        const compat = canInsertIntoZif(dragIC.partNumber, targetSocket);
        const alreadyOccupied = circuit.placedICs.some(
          (p) =>
            p.instanceId !== dragIC.instanceId &&
            p.placement.kind === 'zif' &&
            p.placement.socketId === targetSocket
        );
        if (compat.ok && !alreadyOccupied) {
          moveICToSocket(dragIC.instanceId, targetSocket);
          setDragIC(null);
          return;
        }
      }

      // 3. If not dropped in Dustbin or valid empty socket (or if barely clicked/failed drop):
      // Smoothly animate back to its original socket
      const movedDist = Math.hypot(dropX - dragIC.originX, dropY - dragIC.originY);
      if (movedDist < 6) {
        setDragIC(null);
        return;
      }

      setDragIC((prev) =>
        prev
          ? {
              ...prev,
              currentX: prev.originX,
              currentY: prev.originY,
              phase: 'returning',
            }
          : null
      );
      setTimeout(() => {
        setDragIC((prev) => (prev && prev.phase === 'returning' ? null : prev));
      }, 280);
    };

    window.addEventListener('mousemove', onWindowMouseMove);
    window.addEventListener('mouseup', onWindowMouseUp);
    return () => {
      window.removeEventListener('mousemove', onWindowMouseMove);
      window.removeEventListener('mouseup', onWindowMouseUp);
    };
  }, [dragIC, circuit.placedICs, moveICToSocket, removeIC]);

  const prefersReducedMotion = () =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const stopCordSpringLoop = () => {
    if (cordRafRef.current !== null) {
      cancelAnimationFrame(cordRafRef.current);
      cordRafRef.current = null;
    }
    cordLastTsRef.current = null;
  };

  const startCordSpringLoop = () => {
    if (cordRafRef.current !== null) return;
    const tick = (now: number) => {
      const spring = cordSpringRef.current;
      if (!spring) {
        stopCordSpringLoop();
        setLiveWireDrag(null);
        return;
      }
      const targetWire = wiresRef.current.find((w) => w.id === spring.wireId);
      if (!targetWire) {
        cordSpringRef.current = null;
        stopCordSpringLoop();
        setLiveWireDrag(null);
        return;
      }
      const fromG = terminalMapRef.current[targetWire.from];
      const toG = terminalMapRef.current[targetWire.to];
      if (!fromG || !toG) {
        cordSpringRef.current = null;
        stopCordSpringLoop();
        setLiveWireDrag(null);
        return;
      }

      const dt =
        cordLastTsRef.current !== null ? Math.max(0.001, (now - cordLastTsRef.current) / 1000) : 1 / 60;
      cordLastTsRef.current = now;

      const next = stepCordSpring(spring, dt, prefersReducedMotion());
      cordSpringRef.current = next;

      if (next.settled) {
        cordSpringRef.current = null;
        stopCordSpringLoop();
        setLiveWireDrag(null);
        return;
      }

      const speedMag = Math.hypot(next.vx, next.vy);
      const rawTension = computeCordElasticTension(next.dx, next.dy, fromG, toG, speedMag);
      // During release settle, smoothly relax visual stretch & collar tug down to 0 so
      // the final frame hands off seamlessly to the resting cord with zero visual pop.
      const tensionEnvelope = next.dragging
        ? 1
        : Math.min(1, next.lift * 1.15 + Math.min(1, speedMag / 180) * 0.45);
      const tension = rawTension * tensionEnvelope;
      setLiveWireDrag({
        wireId: next.wireId,
        dx: next.dx,
        dy: next.dy,
        tension,
        lift: next.lift,
      });

      cordRafRef.current = requestAnimationFrame(tick);
    };

    cordLastTsRef.current = null;
    cordRafRef.current = requestAnimationFrame(tick);
  };

  useEffect(() => {
    return () => {
      stopCordSpringLoop();
    };
  }, []);

  // Window-level mouse move / mouse up listeners while dragging a patch cord from any point.
  // Drives subtle elastic spring follow during drag and damped settle on release, committing
  // the exact final controlOffset atomically on mouseup/blur.
  useEffect(() => {
    if (!draggingWireMid) return;

    const existingSpring = cordSpringRef.current;
    if (existingSpring && existingSpring.wireId === draggingWireMid.wireId) {
      cordSpringRef.current = {
        ...existingSpring,
        targetDx: draggingWireMid.origDx,
        targetDy: draggingWireMid.origDy,
        dragging: true,
        settled: false,
      };
    } else {
      stopCordSpringLoop();
      cordSpringRef.current = createCordSpringState(
        draggingWireMid.wireId,
        draggingWireMid.origDx,
        draggingWireMid.origDy
      );
    }

    const onWindowWireMove = (e: MouseEvent) => {
      const pt = toSvgCoords(e.clientX, e.clientY);
      if (!pt) return;
      const movedDist = Math.hypot(pt.x - draggingWireMid.startX, pt.y - draggingWireMid.startY);
      if (movedDist < 1.5 && !liveWireDragRef.current?.hasMoved) return;
      const dx = Math.max(
        -950,
        Math.min(
          950,
          Math.round(draggingWireMid.origDx + (pt.x - draggingWireMid.startX) * draggingWireMid.grabScale)
        )
      );
      const dy = Math.max(
        -950,
        Math.min(
          950,
          Math.round(draggingWireMid.origDy + (pt.y - draggingWireMid.startY) * draggingWireMid.grabScale)
        )
      );
      liveWireDragRef.current = { wireId: draggingWireMid.wireId, dx, dy, hasMoved: true };
      const spring =
        cordSpringRef.current && cordSpringRef.current.wireId === draggingWireMid.wireId
          ? cordSpringRef.current
          : createCordSpringState(draggingWireMid.wireId, draggingWireMid.origDx, draggingWireMid.origDy);
      cordSpringRef.current = {
        ...spring,
        targetDx: dx,
        targetDy: dy,
        dragging: true,
        settled: false,
      };
      startCordSpringLoop();
    };

    const commitAndEndWireDrag = () => {
      const latest = liveWireDragRef.current;
      const activeSpring = cordSpringRef.current;
      if (latest && latest.wireId === draggingWireMid.wireId && latest.hasMoved) {
        updateWireOffset(latest.wireId, latest.dx, latest.dy);
        const wireObj = wiresRef.current.find((w) => w.id === latest.wireId);
        const fromG = wireObj ? terminalMapRef.current[wireObj.from] : undefined;
        const toG = wireObj ? terminalMapRef.current[wireObj.to] : undefined;
        const releaseTension =
          fromG && toG && activeSpring
            ? computeCordElasticTension(
                activeSpring.dx,
                activeSpring.dy,
                fromG,
                toG,
                Math.hypot(activeSpring.vx, activeSpring.vy)
              )
            : 0.25;
        const baseSpring =
          activeSpring && activeSpring.wireId === latest.wireId
            ? activeSpring
            : createCordSpringState(latest.wireId, latest.dx, latest.dy);
        const released = releaseCordSpring(
          baseSpring,
          latest.dx,
          latest.dy,
          releaseTension,
          prefersReducedMotion()
        );
        if (released.settled) {
          cordSpringRef.current = null;
          stopCordSpringLoop();
          setLiveWireDrag(null);
        } else {
          cordSpringRef.current = released;
          startCordSpringLoop();
        }
      } else {
        cordSpringRef.current = null;
        stopCordSpringLoop();
        setLiveWireDrag(null);
      }
      liveWireDragRef.current = null;
      setDraggingWireMid(null);
    };

    window.addEventListener('mousemove', onWindowWireMove);
    window.addEventListener('mouseup', commitAndEndWireDrag);
    window.addEventListener('blur', commitAndEndWireDrag);
    return () => {
      window.removeEventListener('mousemove', onWindowWireMove);
      window.removeEventListener('mouseup', commitAndEndWireDrag);
      window.removeEventListener('blur', commitAndEndWireDrag);
    };
  }, [draggingWireMid, updateWireOffset]);

  // Window-level mouse move / mouse up listeners while dragging the multi-wire Marquee Selection Box
  // Bound once per drag gesture (depends only on isMarqueeDragging) for zero stutter
  useEffect(() => {
    if (!isMarqueeDragging) return;

    const getWiresInRect = (x1: number, y1: number, x2: number, y2: number): string[] => {
      const minX = Math.min(x1, x2);
      const maxX = Math.max(x1, x2);
      const minY = Math.min(y1, y2);
      const maxY = Math.max(y1, y2);
      if (maxX - minX < 4 && maxY - minY < 4) return [];

      const matched: string[] = [];
      for (const wire of wiresRef.current) {
        const routed = routedWiresRef.current[wire.id];
        if (!routed) continue;
        if (polylineIntersectsRect(routed.sampledPoints, minX, minY, maxX, maxY)) {
          matched.push(wire.id);
        }
      }
      return matched;
    };

    const applyHitsIfChanged = (hits: string[]) => {
      const prev = lastMarqueeHitsRef.current;
      if (hits.length === prev.length && hits.every((id, i) => id === prev[i])) {
        return;
      }
      lastMarqueeHitsRef.current = hits;
      setSelectedWireIds(hits);
    };

    const onWindowMarqueeMove = (e: MouseEvent) => {
      const start = marqueeStartRef.current;
      if (!start) return;
      const pt = toSvgCoords(e.clientX, e.clientY);
      if (!pt) return;
      setMarqueeBox({
        startX: start.startX,
        startY: start.startY,
        currX: pt.x,
        currY: pt.y,
      });
      const hits = getWiresInRect(start.startX, start.startY, pt.x, pt.y);
      applyHitsIfChanged(hits);
    };

    const onWindowMarqueeUp = (e: MouseEvent) => {
      const start = marqueeStartRef.current;
      const pt = toSvgCoords(e.clientX, e.clientY);
      if (start && pt) {
        const dist = Math.hypot(pt.x - start.startX, pt.y - start.startY);
        if (dist < 5) {
          lastMarqueeHitsRef.current = [];
          setSelectedWireIds([]);
        } else {
          const hits = getWiresInRect(start.startX, start.startY, pt.x, pt.y);
          lastMarqueeHitsRef.current = hits;
          setSelectedWireIds(hits);
        }
      }
      marqueeStartRef.current = null;
      setMarqueeBox(null);
    };

    window.addEventListener('mousemove', onWindowMarqueeMove);
    window.addEventListener('mouseup', onWindowMarqueeUp);
    return () => {
      window.removeEventListener('mousemove', onWindowMarqueeMove);
      window.removeEventListener('mouseup', onWindowMarqueeUp);
    };
  }, [isMarqueeDragging, setSelectedWireIds]);

  const handleSvgMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button !== 0 || wiringFrom || dragIC || draggingWireMid) return;
    const pt = toSvgCoords(e.clientX, e.clientY);
    if (!pt) return;
    setHoverTerminal(null);
    marqueeStartRef.current = { startX: pt.x, startY: pt.y };
    lastMarqueeHitsRef.current = [];
    setMarqueeBox({
      startX: pt.x,
      startY: pt.y,
      currX: pt.x,
      currY: pt.y,
    });
  };

  // Always clear pointerSvg whenever wiringFrom resets or changes so starting a new wire
  // never points back to the last completed connection's coordinates.
  useEffect(() => {
    if (!wiringFrom) {
      setPointerSvg(null);
      return;
    }
    const srcTerm = terminalMapRef.current[wiringFrom];
    if (srcTerm) {
      setPointerSvg({ x: srcTerm.x, y: srcTerm.y });
    }
  }, [wiringFrom]);

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const pt = toSvgCoords(e.clientX, e.clientY);
    if (!pt) return;
    if (wiringFrom) {
      setPointerSvg(pt);
    }
  };

  // Wire drag completion is handled exclusively by the window mouseup/blur listener
  // so releasing inside the SVG never cancels the commit before updateWireOffset runs.

  const handleSvgContextMenu = (e: React.MouseEvent<SVGSVGElement>) => {
    if (wiringFrom) {
      e.preventDefault();
      cancelWiring();
      setPointerSvg(null);
    }
  };

  const renderZifSocket = (socketId: ZIFSocketId) => {
    const layout = getZifLayout(socketId, boardWidth);
    const is24 = layout.maxPins === 24;
    const occupant = circuit.placedICs.find(
      (p) => p.placement.kind === 'zif' && p.placement.socketId === socketId
    );
    const occupantDef = occupant ? getICDefinition(occupant.partNumber) : undefined;
    const occupantRt = occupant ? simulation.icStates[occupant.instanceId] : undefined;
    const isBeingDragged = Boolean(occupant && dragIC && dragIC.instanceId === occupant.instanceId);
    const isShifted = Boolean(occupantDef && occupantDef.pinCount < layout.maxPins);
    const isEmptyHover = !occupant && !pendingInsertIC && !wiringFrom && hoverEmptySocket === socketId;

    // Highlight socket when dragging an IC over a compatible empty socket or when pendingInsertIC is set
    const draggedHoverSocket =
      dragIC && dragIC.phase === 'dragging'
        ? findSocketAtPoint(dragIC.currentX, dragIC.currentY, boardWidth) === socketId
        : false;
    const dragCompat =
      draggedHoverSocket && dragIC ? canInsertIntoZif(dragIC.partNumber, socketId) : null;

    const pendingCompat = pendingInsertIC ? canInsertIntoZif(pendingInsertIC, socketId) : null;
    const canInsertHere = Boolean(
      (pendingInsertIC && !occupant && pendingCompat?.ok) ||
        (draggedHoverSocket && !occupant && dragCompat?.ok)
    );
    const isIncompatible = Boolean(
      (pendingInsertIC && !occupant && pendingCompat && !pendingCompat.ok) ||
        (draggedHoverSocket && (occupant || (dragCompat && !dragCompat.ok)))
    );

    const titleText = is24
      ? isShifted
        ? `SOC-5 · ${occupantDef?.pinCount}P`
        : 'SOC-5 · 24-PIN'
      : `SOC-${layout.index + 1} · ${isShifted ? '14P' : '16-PIN'}`;

    const cradleCenterX = layout.bodyX + layout.bodyW / 2;
    const cradleCenterY = layout.cradleTopY + layout.cradleH / 2;
    const leverLocked = Boolean(occupant && !isBeingDragged);

    return (
      <g key={socketId} data-socket-id={socketId}>
        {/* Silkscreened Instrument Sub-Bay Perimeter (Authentic Front-Panel Enamel) */}
        <rect
          x={layout.baseX}
          y={layout.topY}
          width={layout.width}
          height={layout.height}
          rx={2.5}
          fill="url(#dkt-module-grad)"
          stroke={
            canInsertHere
              ? '#5CB37D'
              : isIncompatible
              ? '#D99B3D'
              : isEmptyHover
              ? '#8AB2C8'
              : 'rgba(218, 215, 206, 0.28)'
          }
          strokeWidth={canInsertHere || isIncompatible ? 2.0 : isEmptyHover ? 1.5 : 1.0}
        />
        {/* Recessed Milled Inner Top Edge Shadow */}
        <line
          x1={layout.baseX + 2}
          y1={layout.topY + 1.1}
          x2={layout.baseX + layout.width - 2}
          y2={layout.topY + 1.1}
          stroke="rgba(0,0,0,0.52)"
          strokeWidth={1.0}
          pointerEvents="none"
        />
        {/* Crisp Silkscreened Bay Header Rule */}
        <line
          x1={layout.baseX + 1}
          y1={layout.topY + 21}
          x2={layout.baseX + layout.width - 1}
          y2={layout.topY + 21}
          stroke="rgba(218, 215, 206, 0.18)"
          strokeWidth={0.85}
        />

        {/* Socket Power-Good Status Micro-LED */}
        <circle
          cx={layout.baseX + 12}
          cy={layout.topY + 11}
          r={3.0}
          fill={
            occupant
              ? circuit.powerOn && occupantRt?.powered
                ? '#52C478'
                : circuit.powerOn
                ? '#D99B3D'
                : '#30363C'
              : '#22272C'
          }
          stroke="rgba(0,0,0,0.65)"
          strokeWidth={0.75}
        />

        {/* Screen-Printed Socket Legend */}
        <text
          x={layout.baseX + 20}
          y={layout.topY + 14.6}
          fill="#EAE6DC"
          fontSize={Number((10.6 + layout.expandT * 1.1).toFixed(1))}
          fontWeight={700}
          letterSpacing="0.04em"
          fontFamily="IBM Plex Mono, monospace"
        >
          {titleText}
        </text>
        <text
          x={layout.baseX + layout.width - 9}
          y={layout.topY + 14.6}
          textAnchor="end"
          fill={occupant ? '#8CE0AC' : isEmptyHover ? '#A8CFE3' : '#8E959C'}
          fontSize={Number((10.2 + layout.expandT * 0.9).toFixed(1))}
          fontWeight={700}
          fontFamily="IBM Plex Mono, monospace"
        >
          {occupant ? `${occupant.partNumber} (${occupantDef?.pinCount}P)` : 'OPEN'}
        </text>

        {/* Top-Center +5V Silkscreen directly below the Red +5V Jack + Top Slotted Chassis Screw */}
        <g pointerEvents="none">
          <text
            x={layout.vccX}
            y={layout.vccY + 20}
            textAnchor="middle"
            fill="#F4F1EA"
            fontSize={10.4}
            fontWeight={700}
            letterSpacing="0.04em"
            fontFamily="IBM Plex Mono, monospace"
          >
            + 5V
          </text>
          {renderChassisScrew(cradleCenterX, layout.topScrewY)}
        </g>

        {/* Authentic Compact Textool Teal-Green ZIF Socket Housing Centered in the Bay */}
        {(() => {
          const slideY = leverLocked ? 1.25 : 0;
          const bx = layout.bodyX;
          const by = layout.cradleTopY;
          const bw = layout.bodyW;
          const bh = layout.cradleH;
          const deckX = bx + 3.0;
          const deckY = by + 3.0 + slideY;
          const deckW = bw - 6.0;
          const deckH = bh - 6.0;
          const troughW = Math.max(12, Math.round(bw * 0.21));
          const troughX = cradleCenterX - troughW / 2;
          const troughTopY = deckY + 17;
          const troughH = deckH - 34;
          return (
            <g pointerEvents="none">
              {/* Outer Molded Matte-Black / Dark-Charcoal Base Bezel Frame */}
              <rect
                x={bx - 1.5}
                y={by - 1.2}
                width={bw + 3.0}
                height={bh + 3.4}
                rx={4.2}
                fill="url(#dkt-zif-base-grad)"
                filter="url(#dkt-shadow-deep)"
              />
              {/* Left-shoulder cam-lever housing pocket */}
              <rect
                x={bx - 3.6}
                y={by + 2}
                width={6.4}
                height={bh * 0.42}
                rx={2.2}
                fill="#0E1318"
                stroke="rgba(180, 200, 210, 0.14)"
                strokeWidth={0.6}
              />
              <rect
                x={bx - 1.0}
                y={by - 0.8}
                width={bw + 2.0}
                height={bh + 2.2}
                rx={3.8}
                fill="none"
                stroke="rgba(210, 232, 238, 0.16)"
                strokeWidth={0.7}
              />

              {/* Extruded 3D Shadow Skirt under Sliding Textool Teal Actuator Plate */}
              <rect
                x={deckX + 1.2}
                y={deckY + 2.0}
                width={deckW}
                height={deckH}
                rx={3.0}
                fill="rgba(2, 8, 10, 0.78)"
                style={{ transition: 'y 220ms cubic-bezier(0.22, 1, 0.36, 1)' }}
              />
              <rect
                x={deckX + 0.6}
                y={deckY + 1.2}
                width={deckW}
                height={deckH}
                rx={3.0}
                fill="#0D4B46"
                style={{ transition: 'y 220ms cubic-bezier(0.22, 1, 0.36, 1)' }}
              />

              {/* Sliding Upper Textool Teal-Green ZIF Actuator Plate */}
              <rect
                x={deckX}
                y={deckY}
                width={deckW}
                height={deckH}
                rx={3.0}
                fill={isEmptyHover ? 'url(#dkt-zif-top-hover)' : 'url(#dkt-zif-top-grad)'}
                style={{ transition: 'y 220ms cubic-bezier(0.22, 1, 0.36, 1)' }}
              />
              {/* Molded 4-Side Chamfer Catch-Lights on Teal ZIF Body */}
              <line
                x1={deckX + 2.8}
                y1={deckY + 0.7}
                x2={deckX + deckW - 2.8}
                y2={deckY + 0.7}
                stroke="rgba(220, 255, 252, 0.42)"
                strokeWidth={0.9}
              />
              <line
                x1={deckX + 0.7}
                y1={deckY + 2.8}
                x2={deckX + 0.7}
                y2={deckY + deckH - 2.8}
                stroke="rgba(210, 252, 248, 0.28)"
                strokeWidth={0.8}
              />
              <line
                x1={deckX + 2.8}
                y1={deckY + deckH - 0.7}
                x2={deckX + deckW - 2.8}
                y2={deckY + deckH - 0.7}
                stroke="rgba(4, 24, 22, 0.78)"
                strokeWidth={1.1}
              />

              {/* Central Recessed Longitudinal Rectangular Trough between Dual Pin Columns */}
              <rect
                x={troughX}
                y={troughTopY}
                width={troughW}
                height={troughH}
                rx={1.5}
                fill="url(#dkt-zif-trough-grad)"
                stroke="rgba(6, 26, 24, 0.75)"
                strokeWidth={0.85}
              />
              <line
                x1={troughX + 0.8}
                y1={troughTopY + 1}
                x2={troughX + 0.8}
                y2={troughTopY + troughH - 1}
                stroke="rgba(2, 12, 11, 0.72)"
                strokeWidth={0.9}
              />
              <line
                x1={troughX + troughW - 0.8}
                y1={troughTopY + 1}
                x2={troughX + troughW - 0.8}
                y2={troughTopY + troughH - 1}
                stroke="rgba(180, 248, 242, 0.22)"
                strokeWidth={0.75}
              />

              {/* Top & Bottom Silver Slotted Faceplate Screws on Textool Teal Body */}
              {[deckY + 8.5, deckY + deckH - 8.5].map((sy, sIdx) => (
                <g key={sIdx}>
                  <circle cx={cradleCenterX} cy={sy} r={3.6} fill="#0B3B37" />
                  <circle cx={cradleCenterX} cy={sy} r={2.8} fill="url(#dkt-chrome-bezel)" />
                  <line
                    x1={cradleCenterX - 2.0}
                    y1={sy - 0.5}
                    x2={cradleCenterX + 2.0}
                    y2={sy + 0.5}
                    stroke="#10181C"
                    strokeWidth={0.95}
                    strokeLinecap="round"
                  />
                </g>
              ))}

              {/* Subtle Debossed TEXTOOL Lettering */}
              <text
                x={cradleCenterX}
                y={deckY + 15.2}
                textAnchor="middle"
                fill="rgba(220, 255, 252, 0.52)"
                fontSize={5.4}
                fontWeight={700}
                letterSpacing="0.14em"
                fontFamily="IBM Plex Mono, monospace"
              >
                TEXTOOL
              </text>
            </g>
          );
        })()}

        {/* Authentic Textool Top-Left Cam-Lock Lever with Chrome Shaft & Teal-Green Rounded Knob Tip */}
        {(() => {
          const pivotX = layout.bodyX + 1.5;
          const pivotY = layout.cradleTopY + 4.5;
          return (
            <g
              pointerEvents="none"
              data-testid={`zif-lever-${socketId}`}
              data-lever-state={leverLocked ? 'locked' : 'open'}
            >
              {/* Left-shoulder recessed cam clevis slot */}
              <rect
                x={pivotX - 3.6}
                y={pivotY - 2.6}
                width={7.2}
                height={9.5}
                rx={1.6}
                fill="#0D1217"
                stroke="rgba(180,200,212,0.28)"
                strokeWidth={0.7}
              />
              {!leverLocked ? (
                <g filter="url(#dkt-shadow-soft)">
                  {/* Toggled UP (OPEN): Chrome shaft extending up from top-left ZIF shoulder + Teal Ovoid Knob */}
                  <line
                    x1={pivotX}
                    y1={pivotY + 2}
                    x2={pivotX - 1.2}
                    y2={pivotY - 13.5}
                    stroke="url(#dkt-nickel-bat)"
                    strokeWidth={3.0}
                    strokeLinecap="round"
                  />
                  <ellipse
                    cx={pivotX - 1.5}
                    cy={pivotY - 17.5}
                    rx={4.4}
                    ry={6.2}
                    fill="url(#dkt-zif-knob-teal)"
                    stroke="#0A3D38"
                    strokeWidth={0.8}
                  />
                  <ellipse
                    cx={pivotX - 2.6}
                    cy={pivotY - 19.2}
                    rx={1.5}
                    ry={2.4}
                    fill="rgba(225, 255, 252, 0.45)"
                  />
                </g>
              ) : (
                <g filter="url(#dkt-shadow-soft)">
                  {/* Toggled DOWN (LOCKED): Cam lever folded neatly down into left shoulder slot */}
                  <line
                    x1={pivotX}
                    y1={pivotY}
                    x2={pivotX - 1.4}
                    y2={pivotY + 12.5}
                    stroke="url(#dkt-nickel-bat)"
                    strokeWidth={3.0}
                    strokeLinecap="round"
                  />
                  <ellipse
                    cx={pivotX - 1.6}
                    cy={pivotY + 15.8}
                    rx={4.2}
                    ry={5.6}
                    fill="url(#dkt-zif-knob-teal)"
                    stroke="#0A3D38"
                    strokeWidth={0.8}
                  />
                  <ellipse
                    cx={pivotX - 2.6}
                    cy={pivotY + 14.2}
                    rx={1.4}
                    ry={2.1}
                    fill="rgba(225, 255, 252, 0.4)"
                  />
                </g>
              )}
              <circle cx={pivotX} cy={pivotY + 1} r={2.1} fill="url(#dkt-bat-tip)" />
            </g>
          );
        })()}

        {/* Dual-Row Rectangular Textool ZIF Pin Slots + PCB Traces + Outer Blue Banana Jack Pin Labels */}
        {Array.from({ length: layout.rows }).map((_, rowIdx) => {
          const jackY = layout.pinStartY + rowIdx * layout.pinStepY;
          const zifY = layout.zifPinStartY + rowIdx * layout.zifPinStepY;
          const leftSocketPin = rowIdx + 1;
          const rightSocketPin = layout.maxPins - rowIdx;

          const leftInfo = getDisplayedZifPinInfo(socketId, leftSocketPin, circuit.placedICs);
          const rightInfo = getDisplayedZifPinInfo(socketId, rightSocketPin, circuit.placedICs);

          const leftIsNC = leftInfo.displayedPin === 'NC';
          const rightIsNC = rightInfo.displayedPin === 'NC';
          const et = layout.expandT;
          const numFontSize = Number(((is24 ? 10.6 : 11.6) + et * 1.8).toFixed(1));
          const getPinNameSize = (name: string) => {
            const visibleLen = stripTildeText(name).length;
            const boost = et * 1.5;
            if (visibleLen >= 5) return Number(((is24 ? 8.2 : 9.0) + boost).toFixed(1));
            if (visibleLen === 4) return Number(((is24 ? 9.0 : 10.0) + boost).toFixed(1));
            return Number(((is24 ? 9.8 : 10.6) + boost).toFixed(1));
          };
          const clampShift = leverLocked ? 0.65 : 0;
          const slotW = Math.max(9.5, Math.round(layout.bodyW * 0.22));
          const slotH = is24 ? 6.2 : 7.8;
          const leftSlotX = layout.bodyX + 6.5;
          const rightSlotX = layout.bodyX + layout.bodyW - 6.5 - slotW;

          return (
            <g key={rowIdx}>
              {/* Subtle Etched PCB Copper Trace routing from outer blue banana jack to compact ZIF pin slot */}
              <path
                d={`M ${layout.leftTermX} ${jackY} L ${layout.leftTermX + 26 + et * 8} ${jackY} L ${layout.bodyX - 4} ${zifY} L ${leftSlotX + 2} ${zifY}`}
                fill="none"
                stroke={leftIsNC ? 'rgba(65, 76, 88, 0.28)' : 'rgba(130, 152, 174, 0.36)'}
                strokeWidth={1.15}
              />
              <path
                d={`M ${layout.rightTermX} ${jackY} L ${layout.rightTermX - 26 - et * 8} ${jackY} L ${layout.bodyX + layout.bodyW + 4} ${zifY} L ${rightSlotX + slotW - 2} ${zifY}`}
                fill="none"
                stroke={rightIsNC ? 'rgba(65, 76, 88, 0.28)' : 'rgba(130, 152, 174, 0.36)'}
                strokeWidth={1.15}
              />

              {/* Left Rectangular Funnel-Entry Textool ZIF Pin Slot + Dual Metallic Wiper Contacts */}
              <rect
                x={leftSlotX}
                y={zifY - slotH / 2}
                width={slotW}
                height={slotH}
                rx={1.0}
                fill="#082422"
                stroke="rgba(190, 252, 246, 0.25)"
                strokeWidth={0.55}
              />
              <rect
                x={leftSlotX + 1.0}
                y={zifY - slotH / 2 + 0.9}
                width={slotW - 2.0}
                height={slotH - 1.8}
                rx={0.6}
                fill="#041110"
              />
              <rect
                x={leftSlotX + 2.2 + clampShift}
                y={zifY - 1.8}
                width={slotW - 4.4}
                height={1.15}
                rx={0.3}
                fill="url(#dkt-chrome-h)"
                opacity={0.9}
              />
              <rect
                x={leftSlotX + 2.2 + clampShift}
                y={zifY + 0.65}
                width={slotW - 4.4}
                height={1.15}
                rx={0.3}
                fill="url(#dkt-contact-gold)"
                opacity={0.88}
              />

              {/* Right Rectangular Funnel-Entry Textool ZIF Pin Slot + Dual Metallic Wiper Contacts */}
              <rect
                x={rightSlotX}
                y={zifY - slotH / 2}
                width={slotW}
                height={slotH}
                rx={1.0}
                fill="#082422"
                stroke="rgba(190, 252, 246, 0.25)"
                strokeWidth={0.55}
              />
              <rect
                x={rightSlotX + 1.0}
                y={zifY - slotH / 2 + 0.9}
                width={slotW - 2.0}
                height={slotH - 1.8}
                rx={0.6}
                fill="#041110"
              />
              <rect
                x={rightSlotX + 2.2 - clampShift}
                y={zifY - 1.8}
                width={slotW - 4.4}
                height={1.15}
                rx={0.3}
                fill="url(#dkt-chrome-h)"
                opacity={0.9}
              />
              <rect
                x={rightSlotX + 2.2 - clampShift}
                y={zifY + 0.65}
                width={slotW - 4.4}
                height={1.15}
                rx={0.3}
                fill="url(#dkt-contact-gold)"
                opacity={0.88}
              />

              {/* Left Pin Number & Function Label cleanly beside Left Blue Banana Jack */}
              <text
                x={layout.leftTermX + 12.2 + et * 2.5}
                y={jackY + 4.0}
                textAnchor="start"
                fill={leftIsNC ? '#68737E' : '#F4F1EA'}
                fontSize={numFontSize}
                fontWeight={700}
                fontFamily="IBM Plex Mono, monospace"
              >
                {leftInfo.displayedPin}
              </text>
              {leftInfo.icPinName && !leftIsNC && (
                <SvgLogicText
                  x={layout.leftTermX + 30 + et * 5.0}
                  y={jackY + 4.0}
                  text={leftInfo.icPinName}
                  textAnchor="start"
                  fill={pinDirectionColor(leftInfo.icPinDirection)}
                  fontSize={getPinNameSize(leftInfo.icPinName)}
                  fontWeight={700}
                  fontFamily="IBM Plex Mono, monospace"
                />
              )}

              {/* Right Pin Number & Function Label cleanly beside Right Blue Banana Jack */}
              <text
                x={layout.rightTermX - (12.2 + et * 2.5)}
                y={jackY + 4.0}
                textAnchor="end"
                fill={rightIsNC ? '#68737E' : isShifted ? '#F5CE78' : '#F4F1EA'}
                fontSize={numFontSize}
                fontWeight={700}
                fontFamily="IBM Plex Mono, monospace"
              >
                {rightInfo.displayedPin}
              </text>
              {rightInfo.icPinName && !rightIsNC && (
                <SvgLogicText
                  x={layout.rightTermX - (30 + et * 5.0)}
                  y={jackY + 4.0}
                  text={rightInfo.icPinName}
                  textAnchor="end"
                  fill={pinDirectionColor(rightInfo.icPinDirection)}
                  fontSize={getPinNameSize(rightInfo.icPinName)}
                  fontWeight={700}
                  fontFamily="IBM Plex Mono, monospace"
                />
              )}
            </g>
          );
        })}

        {/* Clean Industrial Click-to-Insert Surface inside Empty Textool ZIF Socket */}
        {!occupant && !pendingInsertIC && (
          <g
            role="button"
            tabIndex={0}
            aria-label={`Insert IC into Soc-${layout.index + 1}`}
            data-testid={`empty-socket-insert-${socketId}`}
            className={wiringFrom ? '' : 'cursor-pointer'}
            onMouseEnter={() => {
              if (!wiringFrom && !isMarqueeDragging) setHoverEmptySocket(socketId);
            }}
            onMouseLeave={() => setHoverEmptySocket((prev) => (prev === socketId ? null : prev))}
            onMouseDown={(e) => {
              if (!wiringFrom) e.stopPropagation();
            }}
            onClick={(e) => {
              if (wiringFrom) return;
              e.stopPropagation();
              openLibraryForSocket(socketId);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openLibraryForSocket(socketId);
              }
            }}
          >
            <rect
              x={layout.bodyX}
              y={layout.cradleTopY}
              width={layout.bodyW}
              height={layout.cradleH}
              rx={3.5}
              fill="transparent"
            />
            {isEmptyHover && (
              <rect
                x={layout.bodyX + 4}
                y={layout.cradleTopY + 4}
                width={layout.bodyW - 8}
                height={layout.cradleH - 8}
                rx={2.5}
                fill="rgba(180, 255, 248, 0.14)"
                stroke="rgba(210, 255, 250, 0.55)"
                strokeWidth={1.0}
                pointerEvents="none"
              />
            )}
          </g>
        )}

        {/* Photorealistic DIP IC Package Mounted Directly into the Compact Textool ZIF Socket Slots */}
        {occupant && occupantDef && (() => {
          const thermal = computeICThermalProfile(
            circuit.powerOn,
            occupantDef,
            occupantRt,
            simulation.diagnostics,
            occupant.instanceId
          );
          const isWarm = thermal.state !== 'cold';
          const half = occupantDef.pinCount / 2;
          const chipTop = layout.zifPinStartY - 10;
          const chipHeight = (half - 1) * layout.zifPinStepY + 20;
          const chipX = layout.bodyX + Math.round(layout.bodyW * 0.22);
          const chipW = layout.bodyW - 2 * Math.round(layout.bodyW * 0.22);
          const isSelected = selectedICInstanceId === occupant.instanceId;
          const bev = 2.8;
          const silkscreen =
            occupant.partNumber === '6116'
              ? 'HM6116P-3 SRAM'
              : occupantDef.family === 'CMOS'
              ? `CD${occupant.partNumber}BE`
              : `SN74LS${occupant.partNumber.replace(/^74/, '')}N`;
          const foundryCode =
            occupant.partNumber === '6116'
              ? 'JAPAN 26A'
              : occupantDef.family === 'CMOS'
              ? 'RCA · 26C'
              : 'TI · MYS 26';

          return (
            <g
              role="button"
              aria-label={`Placed IC ${occupant.partNumber} in ${socketId} (drag to Dustbin to delete)`}
              data-placed-ic={occupant.partNumber}
              data-placed-socket={socketId}
              data-ic-thermal-state={thermal.state}
              data-ic-thermal-intensity={thermal.intensity.toFixed(2)}
              className="cursor-grab active:cursor-grabbing"
              opacity={isBeingDragged ? 0.22 : 1}
              onClick={() => setSelectedICInstanceId(occupant.instanceId)}
              onMouseDown={(e) => {
                if (e.button !== 0 || wiringFrom) return;
                e.stopPropagation();
                setSelectedICInstanceId(occupant.instanceId);
                const originX = layout.bodyX + layout.bodyW / 2;
                const originY = chipTop + chipHeight / 2;
                const pt = toSvgCoords(e.clientX, e.clientY) ?? { x: originX, y: originY };

                setDragIC({
                  instanceId: occupant.instanceId,
                  partNumber: occupant.partNumber,
                  silkscreen,
                  pinCount: occupantDef.pinCount,
                  pinStepY: layout.zifPinStepY,
                  originSocketId: socketId,
                  originX,
                  originY,
                  currentX: pt.x,
                  currentY: pt.y,
                  chipW,
                  chipH: chipHeight,
                  phase: 'dragging',
                });
              }}
            >
              {isWarm && !isBeingDragged && (
                <ellipse
                  cx={cradleCenterX}
                  cy={chipTop + chipHeight * 0.5}
                  rx={chipW * 0.65}
                  ry={chipHeight * 0.44}
                  fill={thermal.state === 'stressed' ? '#FF5218' : '#E86A1E'}
                  opacity={thermal.haloOpacity}
                  filter="url(#dkt-thermal-blur)"
                  className="dkt-ic-thermal-glow"
                  pointerEvents="none"
                />
              )}

              {/* Stamped Tinned-Copper DIP Gull-Wing Leads Seated Directly into Textool ZIF Pin Slots */}
              {Array.from({ length: half }).map((_, i) => {
                const py = layout.zifPinStartY + i * layout.zifPinStepY;
                const leftPinNum = i + 1;
                const rightPinNum = occupantDef.pinCount - i;
                const leftActiveHigh = isWarm && occupantRt?.pinStates[leftPinNum] === 1;
                const rightActiveHigh = isWarm && occupantRt?.pinStates[rightPinNum] === 1;
                const leadExt = Math.max(5.2, Math.round(layout.bodyW * 0.11));
                return (
                  <g key={i}>
                    {/* Left Lead entering left ZIF slot */}
                    <rect x={chipX - leadExt - 1} y={py - 1.6} width={leadExt + 2} height={3.6} rx={0.4} fill="rgba(2,5,8,0.58)" />
                    <rect x={chipX - leadExt} y={py - 2.1} width={leadExt + 1} height={4.2} rx={0.5} fill="url(#dkt-chrome-v)" />
                    <line x1={chipX - leadExt + 0.8} y1={py - 1.2} x2={chipX} y2={py - 1.2} stroke="rgba(255,255,255,0.72)" strokeWidth={0.7} />
                    {leftActiveHigh && (
                      <rect x={chipX - leadExt} y={py - 1.8} width={leadExt} height={3.6} rx={0.4} fill="#FF8C3B" opacity={0.18} pointerEvents="none" />
                    )}

                    {/* Right Lead entering right ZIF slot */}
                    <rect x={chipX + chipW - 1} y={py - 1.6} width={leadExt + 2} height={3.6} rx={0.4} fill="rgba(2,5,8,0.58)" />
                    <rect x={chipX + chipW - 1} y={py - 2.1} width={leadExt + 1} height={4.2} rx={0.5} fill="url(#dkt-chrome-v)" />
                    <line x1={chipX + chipW} y1={py - 1.2} x2={chipX + chipW + leadExt - 0.8} y2={py - 1.2} stroke="rgba(255,255,255,0.68)" strokeWidth={0.7} />
                    {rightActiveHigh && (
                      <rect x={chipX + chipW} y={py - 1.8} width={leadExt} height={3.6} rx={0.4} fill="#FF8C3B" opacity={0.18} pointerEvents="none" />
                    )}
                  </g>
                );
              })}

              {/* 3D Extruded Molded Matte-Black Phenolic DIP Body */}
              <g filter="url(#dkt-shadow-deep)">
                <rect x={chipX + 1.8} y={chipTop + 2.4} width={chipW} height={chipHeight} rx={2.0} fill="#090C10" />
                <rect x={chipX} y={chipTop} width={chipW} height={chipHeight} rx={2.0} fill="#171B21" />
                <polygon
                  points={`${chipX + 1},${chipTop + 0.5} ${chipX + chipW - 1},${chipTop + 0.5} ${chipX + chipW - bev},${chipTop + bev} ${chipX + bev},${chipTop + bev}`}
                  fill="#373F4A"
                />
                <polygon
                  points={`${chipX + 0.5},${chipTop + 1} ${chipX + bev},${chipTop + bev} ${chipX + bev},${chipTop + chipHeight - bev} ${chipX + 0.5},${chipTop + chipHeight - 1}`}
                  fill="#2B323B"
                />
                <rect
                  x={chipX + bev}
                  y={chipTop + bev}
                  width={chipW - bev * 2}
                  height={chipHeight - bev * 2}
                  rx={0.8}
                  fill="url(#dkt-ic-top-grad)"
                />
              </g>

              {isWarm && (
                <g
                  pointerEvents="none"
                  className="dkt-ic-thermal-glow"
                  data-testid={`ic-thermal-overlay-${socketId}`}
                >
                  <rect
                    x={chipX + bev}
                    y={chipTop + bev}
                    width={chipW - bev * 2}
                    height={chipHeight - bev * 2}
                    rx={0.8}
                    fill={thermal.state === 'stressed' ? 'url(#dkt-ic-thermal-stress)' : 'url(#dkt-ic-thermal-core)'}
                    opacity={thermal.coreOpacity}
                    style={{ mixBlendMode: 'screen' }}
                  />
                </g>
              )}

              {isSelected && (
                <rect
                  x={chipX}
                  y={chipTop}
                  width={chipW}
                  height={chipHeight}
                  rx={2.0}
                  fill="none"
                  stroke="rgba(222, 232, 240, 0.85)"
                  strokeWidth={1.15}
                  pointerEvents="none"
                />
              )}

              {/* Molded Concave Pin-1 End Orientation Notch & Pin-1 Dimple */}
              <path
                d={`M ${cradleCenterX - 5.5} ${chipTop} A 5.5 5.2 0 0 0 ${cradleCenterX + 5.5} ${chipTop}`}
                fill="#0E1116"
              />
              <circle cx={chipX + 6.0} cy={chipTop + 8.5} r={1.8} fill="#0F1216" />
              <circle cx={chipX + 5.6} cy={chipTop + 8.1} r={0.7} fill="rgba(218,226,234,0.52)" />

              {/* Vertical Laser-Etched Matte-Silver IC Part Marking */}
              <text
                x={cradleCenterX - 2.2}
                y={chipTop + chipHeight / 2}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={isWarm ? '#F4E8DE' : '#E2E8F0'}
                fontSize={Number((10.2 + layout.expandT * 1.2).toFixed(1))}
                fontWeight={700}
                letterSpacing="0.04em"
                fontFamily="IBM Plex Mono, monospace"
                transform={`rotate(-90, ${cradleCenterX - 2.2}, ${chipTop + chipHeight / 2})`}
              >
                {silkscreen}
              </text>
              <text
                x={cradleCenterX + 7.2}
                y={chipTop + chipHeight / 2}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={isWarm ? 'rgba(232, 198, 170, 0.62)' : 'rgba(176, 190, 204, 0.52)'}
                fontSize={Number((6.2 + layout.expandT * 0.7).toFixed(1))}
                fontWeight={600}
                letterSpacing="0.1em"
                fontFamily="IBM Plex Mono, monospace"
                transform={`rotate(-90, ${cradleCenterX + 7.2}, ${chipTop + chipHeight / 2})`}
              >
                {foundryCode}
              </text>
            </g>
          );
        })()}

        {/* Bottom Center Slotted Chassis Screw + Green GND Jack Engraving */}
        <g pointerEvents="none">
          {renderChassisScrew(cradleCenterX, layout.bottomScrewY)}
          <text
            x={layout.gndX}
            y={layout.gndY - 13}
            textAnchor="middle"
            fill="#8CE0AC"
            fontSize={9.8}
            fontWeight={700}
            letterSpacing="0.04em"
            fontFamily="IBM Plex Mono, monospace"
          >
            GND
          </text>
        </g>

        {/* Interactive Click Overlay when Pending IC is ready */}
        {pendingInsertIC && !occupant && (
          <g
            role="button"
            aria-label={`Insert ${pendingInsertIC} into ${socketId}`}
            className="cursor-pointer"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={() => insertIC(pendingInsertIC, { kind: 'zif', socketId })}
          >
            <rect
              x={layout.bodyX}
              y={layout.cradleTopY}
              width={layout.bodyW}
              height={layout.cradleH}
              rx={4}
              fill={canInsertHere ? 'rgba(42, 168, 158, 0.38)' : 'rgba(189,139,67,0.24)'}
            />
            <text
              x={layout.bodyX + layout.bodyW / 2}
              y={layout.cradleTopY + layout.cradleH / 2}
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize={10.5}
              fontWeight={700}
              fontFamily="IBM Plex Mono, monospace"
            >
              {canInsertHere ? `INSERT ${pendingInsertIC}` : 'WRONG PINS'}
            </text>
          </g>
        )}
      </g>
    );
  };

  const renderTerminalSockets = () => {
    return terminalList.map((term) => {
      const isSource = wiringFrom === term.id;
      const isSnapTarget = Boolean(wiringFrom && wiringFrom !== term.id && hoverTerminal === term.id);
      const isOccupied = occupiedSockets.has(term.id);
      const isVccPost = term.id.startsWith('PWR:+5V');
      const isGndPost = term.id.startsWith('PWR:GND');
      const isDispCa = term.id === 'DISP1:CA';
      const isDispSeg = term.group === 'display' && !isDispCa;
      const isZifPin = term.group === 'zif';
      const isPowerPost = isVccPost || isGndPost || isDispCa;

      const ringFill = isSource
        ? '#F6CA5E'
        : isSnapTarget
        ? '#7AD09F'
        : isVccPost
        ? '#D63228'
        : isGndPost || isDispCa
        ? 'url(#dkt-plug-green)'
        : isZifPin
        ? 'url(#dkt-plug-blue)'
        : isDispSeg
        ? 'url(#dkt-plug-yellow)'
        : 'url(#dkt-gold-ring)';

      return (
        <g
          key={term.id}
          role="button"
          aria-label={term.label}
          data-terminal-id={term.id}
          className="cursor-crosshair"
          onMouseEnter={() => {
            if (!isMarqueeDragging) setHoverTerminal(term.id);
          }}
          onMouseLeave={() => setHoverTerminal((h) => (h === term.id ? null : h))}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            if (!wiringFrom) {
              setPointerSvg({ x: term.x, y: term.y });
            } else {
              setPointerSvg(null);
            }
            startOrCompleteWiring(term.id);
          }}
        >
          {/* Active click-to-wire source / snap target halo ONLY while plugging a cord */}
          {(isSource || isSnapTarget) && (
            <circle
              cx={term.x}
              cy={term.y}
              r={term.radius + 3.6}
              fill="none"
              stroke={isSource ? '#F2C15A' : '#7AD09F'}
              strokeOpacity={0.92}
              strokeWidth={1.8}
              pointerEvents="none"
            />
          )}
          {/* 3D Protruding Cylindrical Jack Contact Shadow + Shaded Extruded Barrel Skirt */}
          <circle
            cx={term.x + 1.3}
            cy={term.y + 1.9}
            r={term.radius + 0.9}
            fill="rgba(2,5,8,0.58)"
            pointerEvents="none"
          />
          <circle
            cx={term.x + 0.65}
            cy={term.y + 0.95}
            r={term.radius + (isSource || isSnapTarget ? 1.0 : 0.1)}
            fill={
              isVccPost
                ? '#681915'
                : isGndPost || isDispCa
                ? '#0E3820'
                : isZifPin
                ? '#0E2E52'
                : isDispSeg
                ? '#5C420A'
                : '#583F12'
            }
            pointerEvents="none"
          />
          {/* Turned Brass / Color-Coded Shrouded Banana Jack Collar */}
          <circle
            cx={term.x}
            cy={term.y}
            r={term.radius + (isSource || isSnapTarget ? 1.0 : 0)}
            fill={ringFill}
            stroke={isPowerPost ? 'rgba(232,232,228,0.48)' : 'rgba(12,16,20,0.42)'}
            strokeWidth={isPowerPost ? 0.8 : 0.6}
          />
          {/* Upper-left machined bevel catch-light */}
          <path
            d={`M ${(term.x - (term.radius - 0.9) * 0.72).toFixed(1)} ${(term.y + (term.radius - 0.9) * 0.68).toFixed(1)} A ${(term.radius - 0.9).toFixed(1)} ${(term.radius - 0.9).toFixed(1)} 0 0 1 ${(term.x + (term.radius - 0.9) * 0.72).toFixed(1)} ${(term.y - (term.radius - 0.9) * 0.68).toFixed(1)}`}
            fill="none"
            stroke="rgba(255,255,255,0.38)"
            strokeWidth={0.8}
            strokeLinecap="round"
            pointerEvents="none"
          />
          {/* Knurled accent ring on +5V / GND binding posts */}
          {term.id.startsWith('PWR:') && (
            <circle
              cx={term.x}
              cy={term.y}
              r={term.radius - 1.5}
              fill="none"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth={0.85}
              strokeDasharray="2.0 2.0"
              pointerEvents="none"
            />
          )}
          {/* Precision metallic chamfered ferrule inner lip */}
          <circle
            cx={term.x}
            cy={term.y}
            r={term.radius - 2.2}
            fill={isGndPost ? '#2F3842' : 'url(#dkt-steel-bezel)'}
          />
          {/* Deep recessed cylindrical banana bore */}
          <circle
            cx={term.x}
            cy={term.y}
            r={term.radius - 3.7}
            fill={isOccupied ? '#1E2A33' : '#080B0F'}
          />
          {/* Inner cylindrical lower-right bore catch-light */}
          {!isOccupied && (
            <path
              d={`M ${(term.x - (term.radius - 4.2) * 0.5).toFixed(1)} ${(term.y + (term.radius - 4.2) * 0.82).toFixed(1)} A ${(term.radius - 4.2).toFixed(1)} ${(term.radius - 4.2).toFixed(1)} 0 0 0 ${(term.x + (term.radius - 4.2) * 0.82).toFixed(1)} ${(term.y - (term.radius - 4.2) * 0.45).toFixed(1)}`}
              fill="none"
              stroke="rgba(255,255,255,0.16)"
              strokeWidth={0.6}
              pointerEvents="none"
            />
          )}
        </g>
      );
    });
  };

  // Determine Dustbin visual state (open angled cap + zoom in when IC dragged near/over it or during deletion drop)
  const isDragOverBin =
    Boolean(dragIC && dragIC.phase === 'dragging' && isPointOverDustbin(dragIC.currentX, dragIC.currentY, topRow.dustbin));
  const isBinOpen = Boolean(isDragOverBin || (dragIC && dragIC.phase === 'deleting-drop'));
  const isBinZoomed = Boolean(isBinOpen || hoverDustbin);

  // Clicking the Dustbin directly deletes the currently selected IC (or last placed IC) with the same smooth animation
  const handleDustbinClick = () => {
    if (dragIC) return;
    const targetIC =
      circuit.placedICs.find((p) => p.instanceId === selectedICInstanceId) ??
      circuit.placedICs[circuit.placedICs.length - 1];
    if (!targetIC || targetIC.placement.kind !== 'zif') return;
    const def = getICDefinition(targetIC.partNumber);
    if (!def) return;
    const layout = getZifLayout(targetIC.placement.socketId, boardWidth);
    const half = def.pinCount / 2;
    const chipTop = layout.zifPinStartY - 9;
    const chipHeight = (half - 1) * layout.zifPinStepY + 18;
    const originX = layout.bodyX + layout.bodyW / 2;
    const originY = chipTop + chipHeight / 2;
    const silkscreen =
      targetIC.partNumber === '6116'
        ? 'HM6116P-3 SRAM'
        : def.family === 'CMOS'
        ? `CD${targetIC.partNumber}BE`
        : `SN74LS${targetIC.partNumber.replace(/^74/, '')}N`;

    triggerAnimatedBinDelete({
      instanceId: targetIC.instanceId,
      partNumber: targetIC.partNumber,
      silkscreen,
      pinCount: def.pinCount,
      pinStepY: layout.zifPinStepY,
      originSocketId: targetIC.placement.socketId,
      originX,
      originY,
      currentX: originX,
      currentY: originY,
      chipW: Math.round(layout.bodyW * 0.56),
      chipH: chipHeight,
      phase: 'deleting-drop',
    });
  };

  const hasHardwareFault =
    circuit.powerOn && simulation.diagnostics.some((d) => d.severity === 'error');
  const ledBusHex = formatBusHexFromLevels(simulation.ledStates, circuit.powerOn);
  const switchBusHex = formatSwitchesHex(circuit.switches);

  const px = topRow.power.x;
  const pw = topRow.power.width;
  const pRight = px + pw;
  const rockerW = topRow.power.rockerW;
  const rockerH = topRow.power.rockerH;
  const rockerX = px + 10;
  const rockerY = 75;
  const rockerMidY = rockerY + rockerH / 2;
  const rockerCx = rockerX + rockerW / 2;
  const pwrRightX = rockerX + rockerW + 9;
  const pwrRightW = pRight - 10 - pwrRightX;

  const cx = topRow.clock.x;
  const cw = topRow.clock.width;
  const clockRight = cx + cw;
  const clkBayW = topRow.clock.bayW;
  const clkBayX = clockRight - clkBayW - 8;
  const clkBtnW = topRow.clock.btnW;
  const clkBtnGap = Number((3 + expandT * 2.2).toFixed(1));
  const clkTrigW = topRow.clock.trigW;
  const clkLedX = cx + 8 + clkTrigW + 12 + expandT * 5.0;
  const clkScopeX = topRow.clock.scopeX;
  const clkScopeW = Math.max(54, clkBayX - 6 - clkScopeX);

  const dx = topRow.display.x;
  const dw = topRow.display.width;

  const lx = topRow.leds.x;
  const lw = topRow.leds.width;
  const ledNibbleDivX = (getLedColX(3, topRow.leds) + getLedColX(4, topRow.leds)) / 2;

  const renderChassisScrew = (sx: number, sy: number) => (
    <g key={`screw-${sx}-${sy}`} pointerEvents="none">
      {/* Recessed countersunk counterbore pocket */}
      <circle cx={sx} cy={sy} r={6.8} fill="#0D0F12" />
      <path
        d={`M ${(sx - 4.7).toFixed(1)} ${(sy + 4.7).toFixed(1)} A 6.6 6.6 0 0 0 ${(sx + 4.7).toFixed(1)} ${(sy - 4.7).toFixed(1)}`}
        fill="none"
        stroke="rgba(220,224,228,0.16)"
        strokeWidth={0.75}
      />
      {/* Turned Stainless Pan-Head Screw */}
      <circle cx={sx + 0.5} cy={sy + 0.8} r={5.3} fill="rgba(0,0,0,0.62)" />
      <circle cx={sx} cy={sy} r={5.1} fill="url(#dkt-chrome-bezel)" />
      <circle cx={sx} cy={sy} r={3.8} fill="url(#dkt-steel-bezel)" />
      <ellipse cx={sx - 1.3} cy={sy - 1.4} rx={1.6} ry={0.9} fill="rgba(255,255,255,0.46)" transform={`rotate(-32 ${sx - 1.3} ${sy - 1.4})`} />
      {/* Deep broached Phillips drive cross with subtle catch-light */}
      <line x1={sx - 2.4} y1={sy - 1.25} x2={sx + 2.4} y2={sy + 1.25} stroke="#0B0D10" strokeWidth={1.35} strokeLinecap="round" />
      <line x1={sx - 1.25} y1={sy + 2.4} x2={sx + 1.25} y2={sy - 2.4} stroke="#0B0D10" strokeWidth={1.35} strokeLinecap="round" />
      <line x1={sx - 1.9} y1={sy - 0.65} x2={sx + 1.9} y2={sy + 1.75} stroke="rgba(255,255,255,0.18)" strokeWidth={0.55} strokeLinecap="round" />
    </g>
  );

  return (
    <div className="relative w-full h-full bg-[#111316] rounded-md border border-[#2C3138] p-1 select-none flex items-center justify-center shadow-[0_14px_34px_rgba(0,0,0,0.34)] dark:shadow-[0_16px_38px_rgba(0,0,0,0.68)]">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${boardWidth} ${BOARD_HEIGHT}`}
        preserveAspectRatio="xMidYMid meet"
        shapeRendering="geometricPrecision"
        textRendering="geometricPrecision"
        className="w-full h-full block"
        onMouseDown={handleSvgMouseDown}
        onMouseMove={handleSvgMouseMove}
        onContextMenu={handleSvgContextMenu}
        data-testid="trainer-board-svg"
      >
        <defs>
          {/* Photorealistic Soft-Penumbra Gaussian Shadows, Thermal Glow & Optical LED Bloom Filters */}
          <filter id="dkt-shadow-soft" x="-35%" y="-35%" width="170%" height="170%">
            <feDropShadow dx="1.3" dy="2.1" stdDeviation="1.55" floodColor="#030508" floodOpacity="0.64" />
          </filter>
          <filter id="dkt-shadow-deep" x="-25%" y="-25%" width="155%" height="155%">
            <feDropShadow dx="2.6" dy="4.4" stdDeviation="2.8" floodColor="#020406" floodOpacity="0.7" />
          </filter>
          <filter id="dkt-cord-shadow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2.0" />
          </filter>
          <filter id="dkt-led-bloom" x="-90%" y="-90%" width="280%" height="280%">
            <feGaussianBlur stdDeviation="3.2" />
          </filter>
          <filter id="dkt-thermal-blur" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="5.2" />
          </filter>

          {/* Fine Matte Powder-Coat Textured Enamel Micro-Stipple (Authentic Laboratory Chassis) */}
          <pattern id="dkt-powder-coat" width="24" height="24" patternUnits="userSpaceOnUse">
            <rect x="2" y="3" width="1.1" height="1.1" fill="rgba(255,255,255,0.022)" />
            <rect x="11" y="7" width="1.2" height="1.2" fill="rgba(0,0,0,0.085)" />
            <rect x="19" y="4" width="1" height="1" fill="rgba(255,255,255,0.018)" />
            <rect x="6" y="14" width="1.2" height="1.2" fill="rgba(0,0,0,0.075)" />
            <rect x="15" y="17" width="1.1" height="1.1" fill="rgba(255,255,255,0.02)" />
            <rect x="21" y="20" width="1.2" height="1.2" fill="rgba(0,0,0,0.08)" />
            <rect x="3" y="21" width="1" height="1" fill="rgba(255,255,255,0.016)" />
            <rect x="14" y="11" width="1" height="1" fill="rgba(255,255,255,0.014)" />
          </pattern>

          {/* Localized Silicon-Die Thermal Dissipation Color-Shift Gradients */}
          <radialGradient id="dkt-ic-thermal-core" cx="50%" cy="50%" r="54%">
            <stop offset="0%" stopColor="#FF9642" stopOpacity="1" />
            <stop offset="34%" stopColor="#E9621C" stopOpacity="0.78" />
            <stop offset="68%" stopColor="#A63409" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#6B1B04" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="dkt-ic-thermal-stress" cx="50%" cy="50%" r="58%">
            <stop offset="0%" stopColor="#FFC078" stopOpacity="1" />
            <stop offset="30%" stopColor="#FF5A1F" stopOpacity="0.88" />
            <stop offset="66%" stopColor="#BA2408" stopOpacity="0.46" />
            <stop offset="100%" stopColor="#6E0F04" stopOpacity="0" />
          </radialGradient>

          {/* Warm-Neutral Anodized Aluminum Instrument Enclosure & Powder-Coated Faceplate */}
          <linearGradient id="dkt-chassis-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2F3339" />
            <stop offset="12%" stopColor="#22252A" />
            <stop offset="88%" stopColor="#181A1E" />
            <stop offset="100%" stopColor="#101215" />
          </linearGradient>
          <linearGradient id="dkt-face-grad" x1="0" y1="0" x2="0.12" y2="1">
            <stop offset="0%" stopColor="#24282D" />
            <stop offset="50%" stopColor="#1D2126" />
            <stop offset="100%" stopColor="#171A1F" />
          </linearGradient>
          <linearGradient id="dkt-module-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1A1E23" />
            <stop offset="100%" stopColor="#15181D" />
          </linearGradient>
          <linearGradient id="dkt-nameplate-grad" x1="0" y1="0" x2="1" y2="0.6">
            <stop offset="0%" stopColor="#32373E" />
            <stop offset="48%" stopColor="#25292F" />
            <stop offset="100%" stopColor="#1D2026" />
          </linearGradient>

          {/* Authentic Textool Teal-Green Glass-Filled ZIF Socket Shaders */}
          <linearGradient id="dkt-zif-base-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1E252D" />
            <stop offset="55%" stopColor="#14191F" />
            <stop offset="100%" stopColor="#0C1014" />
          </linearGradient>
          <linearGradient id="dkt-zif-top-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#2BB5AA" />
            <stop offset="50%" stopColor="#1E968D" />
            <stop offset="100%" stopColor="#14736B" />
          </linearGradient>
          <linearGradient id="dkt-zif-top-hover" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#38C8BD" />
            <stop offset="50%" stopColor="#26A89E" />
            <stop offset="100%" stopColor="#1A827A" />
          </linearGradient>
          <linearGradient id="dkt-zif-trough-grad" x1="0" y1="0" x2="1" y2="0.4">
            <stop offset="0%" stopColor="#0C4540" />
            <stop offset="50%" stopColor="#125C56" />
            <stop offset="100%" stopColor="#166E67" />
          </linearGradient>
          <radialGradient id="dkt-zif-knob-teal" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#4CE0D4" />
            <stop offset="50%" stopColor="#22A399" />
            <stop offset="100%" stopColor="#11635C" />
          </radialGradient>
          <linearGradient id="dkt-contact-gold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#C9A658" />
            <stop offset="50%" stopColor="#94712A" />
            <stop offset="100%" stopColor="#5C4314" />
          </linearGradient>

          {/* Molded Matte-Black Phenolic DIP IC Package Shaders */}
          <linearGradient id="dkt-ic-body-grad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#23282E" />
            <stop offset="50%" stopColor="#181C21" />
            <stop offset="100%" stopColor="#121519" />
          </linearGradient>
          <linearGradient id="dkt-ic-top-grad" x1="0" y1="0" x2="1" y2="0.7">
            <stop offset="0%" stopColor="#252A31" />
            <stop offset="42%" stopColor="#1C2127" />
            <stop offset="100%" stopColor="#15191E" />
          </linearGradient>

          {/* Turned Stainless Steel, Nickel-Plated Brass, Matte Rubber & Gold-Plated Ferrule Shaders */}
          <linearGradient id="dkt-chrome-v" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#DFE5EB" />
            <stop offset="48%" stopColor="#9DA7B2" />
            <stop offset="100%" stopColor="#5A646F" />
          </linearGradient>
          <linearGradient id="dkt-chrome-h" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#5C6773" />
            <stop offset="32%" stopColor="#E6ECF2" />
            <stop offset="65%" stopColor="#9DA7B2" />
            <stop offset="100%" stopColor="#4F5963" />
          </linearGradient>
          <linearGradient id="dkt-nickel-bat" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#58636E" />
            <stop offset="22%" stopColor="#BCC6D0" />
            <stop offset="36%" stopColor="#F3F7FA" />
            <stop offset="56%" stopColor="#98A3AE" />
            <stop offset="80%" stopColor="#65707B" />
            <stop offset="100%" stopColor="#3E4752" />
          </linearGradient>
          <linearGradient id="dkt-rubber-grip" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#242930" />
            <stop offset="32%" stopColor="#3A424C" />
            <stop offset="68%" stopColor="#20252C" />
            <stop offset="100%" stopColor="#13171C" />
          </linearGradient>
          <linearGradient id="dkt-steel-bezel" x1="0.12" y1="0.08" x2="0.88" y2="0.92">
            <stop offset="0%" stopColor="#DCE3EA" />
            <stop offset="32%" stopColor="#A5B0BC" />
            <stop offset="70%" stopColor="#66717D" />
            <stop offset="100%" stopColor="#3D4650" />
          </linearGradient>
          <linearGradient id="dkt-chrome-bezel" x1="0.15" y1="0.1" x2="0.85" y2="0.9">
            <stop offset="0%" stopColor="#E2E8EE" />
            <stop offset="32%" stopColor="#AAB5C0" />
            <stop offset="68%" stopColor="#66717D" />
            <stop offset="100%" stopColor="#3B444E" />
          </linearGradient>
          <radialGradient id="dkt-bat-tip" cx="35%" cy="30%" r="68%">
            <stop offset="0%" stopColor="#F7FAFC" />
            <stop offset="44%" stopColor="#C4CED8" />
            <stop offset="78%" stopColor="#7C8794" />
            <stop offset="100%" stopColor="#48525D" />
          </radialGradient>
          <linearGradient id="dkt-escutcheon-well" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0A0C0F" />
            <stop offset="45%" stopColor="#11151A" />
            <stop offset="100%" stopColor="#181D23" />
          </linearGradient>
          <linearGradient id="dkt-gold-ring" x1="0.15" y1="0.1" x2="0.85" y2="0.9">
            <stop offset="0%" stopColor="#E5C878" />
            <stop offset="48%" stopColor="#B88E38" />
            <stop offset="100%" stopColor="#6E4F16" />
          </linearGradient>

          {/* Photorealistic Molded Stackable Banana Plug Cap Radial Gradients */}
          <radialGradient id="dkt-plug-red" cx="34%" cy="28%" r="70%">
            <stop offset="0%" stopColor="#E96D64" />
            <stop offset="48%" stopColor="#C43B34" />
            <stop offset="85%" stopColor="#8A241F" />
            <stop offset="100%" stopColor="#621815" />
          </radialGradient>
          <radialGradient id="dkt-plug-black" cx="34%" cy="28%" r="70%">
            <stop offset="0%" stopColor="#5C646E" />
            <stop offset="48%" stopColor="#353B42" />
            <stop offset="85%" stopColor="#1D2126" />
            <stop offset="100%" stopColor="#111418" />
          </radialGradient>
          <radialGradient id="dkt-plug-yellow" cx="34%" cy="28%" r="70%">
            <stop offset="0%" stopColor="#F0CF78" />
            <stop offset="48%" stopColor="#CFA034" />
            <stop offset="85%" stopColor="#8E6816" />
            <stop offset="100%" stopColor="#65490E" />
          </radialGradient>
          <radialGradient id="dkt-plug-blue" cx="34%" cy="28%" r="70%">
            <stop offset="0%" stopColor="#69A7DA" />
            <stop offset="48%" stopColor="#2668B2" />
            <stop offset="85%" stopColor="#164378" />
            <stop offset="100%" stopColor="#0E2C52" />
          </radialGradient>
          <radialGradient id="dkt-plug-green" cx="34%" cy="28%" r="70%">
            <stop offset="0%" stopColor="#62CE92" />
            <stop offset="48%" stopColor="#1D9858" />
            <stop offset="85%" stopColor="#126439" />
            <stop offset="100%" stopColor="#0B4225" />
          </radialGradient>

          {/* Illuminated Contura Mains Rocker & Tactile Pushbutton Gradients */}
          <linearGradient id="dkt-rocker-red-on" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#E4554A" />
            <stop offset="46%" stopColor="#B82C22" />
            <stop offset="100%" stopColor="#7A1A14" />
          </linearGradient>
          <linearGradient id="dkt-rocker-red-side" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#94221A" />
            <stop offset="100%" stopColor="#56110D" />
          </linearGradient>
          <linearGradient id="dkt-rocker-off" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4F5A66" />
            <stop offset="50%" stopColor="#353E47" />
            <stop offset="100%" stopColor="#232A31" />
          </linearGradient>
          <linearGradient id="dkt-pushbtn-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#363D45" />
            <stop offset="52%" stopColor="#272D34" />
            <stop offset="100%" stopColor="#1D2228" />
          </linearGradient>
          <linearGradient id="dkt-pushbtn-active" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#467391" />
            <stop offset="55%" stopColor="#31556E" />
            <stop offset="100%" stopColor="#244054" />
          </linearGradient>

          {/* Photorealistic T-1¾ Smoked-Glass & Illuminated Epoxy LED Dome Shaders */}
          <radialGradient id="dkt-led-high" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#F2FFF6" />
            <stop offset="26%" stopColor="#82ECA8" />
            <stop offset="66%" stopColor="#2DA15C" />
            <stop offset="100%" stopColor="#134C2A" />
          </radialGradient>
          <radialGradient id="dkt-led-warn" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#FFF7DC" />
            <stop offset="28%" stopColor="#F4C25B" />
            <stop offset="68%" stopColor="#C17D1B" />
            <stop offset="100%" stopColor="#633A09" />
          </radialGradient>
          <radialGradient id="dkt-led-red" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#FFE8E6" />
            <stop offset="24%" stopColor="#FF3B30" />
            <stop offset="68%" stopColor="#C8140C" />
            <stop offset="100%" stopColor="#6E0704" />
          </radialGradient>
          <radialGradient id="dkt-led-unlit" cx="34%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#242930" />
            <stop offset="50%" stopColor="#14181D" />
            <stop offset="100%" stopColor="#0A0D10" />
          </radialGradient>
          <radialGradient id="dkt-led-off" cx="34%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#242930" />
            <stop offset="50%" stopColor="#14181D" />
            <stop offset="100%" stopColor="#0A0D10" />
          </radialGradient>
          <radialGradient id="dkt-led-off-red" cx="34%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#281E20" />
            <stop offset="50%" stopColor="#171113" />
            <stop offset="100%" stopColor="#0C090A" />
          </radialGradient>
        </defs>

        {/* Main 3D Extruded Anodized Aluminum Digital Trainer Enclosure */}
        <rect
          x={4}
          y={4}
          width={boardWidth - 8}
          height={BOARD_HEIGHT - 8}
          rx={6}
          fill="url(#dkt-chassis-grad)"
          stroke="#464C54"
          strokeWidth={1.3}
        />
        {/* Machined Aluminum Bezel Miter Corner Seams & Specular Chamfer */}
        <g pointerEvents="none" stroke="rgba(0,0,0,0.52)" strokeWidth={0.9}>
          <line x1={5} y1={5} x2={13} y2={13} />
          <line x1={boardWidth - 5} y1={5} x2={boardWidth - 13} y2={13} />
          <line x1={5} y1={BOARD_HEIGHT - 5} x2={13} y2={BOARD_HEIGHT - 13} />
          <line x1={boardWidth - 5} y1={BOARD_HEIGHT - 5} x2={boardWidth - 13} y2={BOARD_HEIGHT - 13} />
        </g>
        <line x1={12} y1={5.1} x2={boardWidth - 12} y2={5.1} stroke="rgba(235,238,242,0.22)" strokeWidth={1.0} pointerEvents="none" />
        <line x1={5.1} y1={12} x2={5.1} y2={BOARD_HEIGHT - 12} stroke="rgba(220,224,230,0.13)" strokeWidth={0.9} pointerEvents="none" />

        {/* Deep Recessed Faceplate Rabbet Seam */}
        <rect
          x={13}
          y={13}
          width={boardWidth - 26}
          height={BOARD_HEIGHT - 26}
          rx={3.5}
          fill="#0B0D10"
        />
        {/* Matte Powder-Coated Anodized Instrument Faceplate */}
        <rect
          x={14}
          y={14}
          width={boardWidth - 28}
          height={BOARD_HEIGHT - 28}
          rx={3}
          fill="url(#dkt-face-grad)"
          stroke="#3E444D"
          strokeWidth={0.85}
        />
        <rect
          x={14}
          y={14}
          width={boardWidth - 28}
          height={BOARD_HEIGHT - 28}
          rx={3}
          fill="url(#dkt-powder-coat)"
          pointerEvents="none"
        />
        {/* Faceplate Top Catch-Light & Lower Seam Shadow */}
        <line x1={18} y1={15.1} x2={boardWidth - 18} y2={15.1} stroke="rgba(255,255,255,0.09)" strokeWidth={0.9} pointerEvents="none" />
        <line x1={18} y1={BOARD_HEIGHT - 15.1} x2={boardWidth - 18} y2={BOARD_HEIGHT - 15.1} stroke="rgba(0,0,0,0.52)" strokeWidth={1.1} pointerEvents="none" />

        {/* 6 Turned Stainless Panel Mounting Screws (4 Corners + Top/Bottom Center) */}
        {renderChassisScrew(23, 23)}
        {renderChassisScrew(boardWidth - 23, 23)}
        {renderChassisScrew(boardWidth / 2, 22)}
        {renderChassisScrew(23, BOARD_HEIGHT - 22)}
        {renderChassisScrew(boardWidth / 2, BOARD_HEIGHT - 22)}
        {renderChassisScrew(boardWidth - 23, BOARD_HEIGHT - 22)}

        {/* Riveted Brushed-Aluminum Instrument Model Nameplate & Technical Spec Silkscreen */}
        <g pointerEvents="none">
          <rect
            x={36}
            y={18.5}
            width={384}
            height={21.5}
            rx={2}
            fill="url(#dkt-nameplate-grad)"
            stroke="rgba(218, 214, 204, 0.26)"
            strokeWidth={0.8}
          />
          <circle cx={42.5} cy={29.2} r={1.8} fill="#7B848E" stroke="#111316" strokeWidth={0.6} />
          <circle cx={413.5} cy={29.2} r={1.8} fill="#7B848E" stroke="#111316" strokeWidth={0.6} />
          <rect x={49} y={23} width={4.5} height={12.5} rx={1} fill="#C64B32" />
          <text
            x={59.5}
            y={33.2}
            fill="#F2EFE8"
            fontSize={12.6}
            fontWeight={700}
            letterSpacing="0.06em"
            fontFamily="IBM Plex Mono, monospace"
          >
            LOGICBENCH · DT-1004 DIGITAL IC TRAINER
          </text>
          <text
            x={boardWidth - 38}
            y={33.2}
            textAnchor="end"
            fill="rgba(222, 218, 208, 0.62)"
            fontSize={10.2}
            fontWeight={600}
            letterSpacing="0.06em"
            fontFamily="IBM Plex Mono, monospace"
          >
            +5.0V DC REGULATED · 1.0A · TTL / CMOS LAB BENCH
          </text>
        </g>

        {/* ================= A. MAIN POWER SUPPLY MODULE ================= */}
        <g>
          <rect
            x={px}
            y={topRow.power.y}
            width={pw}
            height={topRow.power.height}
            rx={2.5}
            fill="url(#dkt-module-grad)"
            stroke="rgba(218, 214, 204, 0.26)"
            strokeWidth={1.0}
          />
          <line x1={px + 6} y1={topRow.power.y + 22} x2={pRight - 6} y2={topRow.power.y + 22} stroke="rgba(218, 214, 204, 0.16)" strokeWidth={0.85} />
          <text x={px + 10} y={topRow.power.y + 15.2} fill="#EAE6DC" fontSize={11.2 + expandT * 0.6} fontWeight={700} letterSpacing="0.04em" fontFamily="IBM Plex Mono, monospace">
            POWER SUPPLY
          </text>
          <text x={pRight - 10} y={topRow.power.y + 15.2} textAnchor="end" fill="rgba(218, 214, 204, 0.56)" fontSize={9.4 + expandT * 0.5} fontWeight={600} fontFamily="IBM Plex Mono, monospace">
            +5V REG
          </text>

          {/* Photorealistic Illuminated Contura Mains Rocker Switch */}
          <g
            role="button"
            aria-label={circuit.powerOn ? 'Main Power Switch ON' : 'Main Power Switch OFF'}
            data-testid="main-power-switch"
            className="cursor-pointer"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={togglePower}
          >
            {/* Molded Matte-Nylon Outer Bezel */}
            <rect
              x={rockerX}
              y={rockerY}
              width={rockerW}
              height={rockerH}
              rx={3.2}
              fill="#13161B"
              stroke="rgba(180,190,200,0.22)"
              strokeWidth={0.85}
              filter="url(#dkt-shadow-soft)"
            />
            <line x1={rockerX + 3} y1={rockerY + 1} x2={rockerX + rockerW - 3} y2={rockerY + 1} stroke="rgba(255,255,255,0.14)" strokeWidth={0.75} pointerEvents="none" />
            {/* Recessed inner bezel pocket */}
            <rect x={rockerX + 4} y={rockerY + 4} width={rockerW - 8} height={rockerH - 8} rx={2} fill="#090B0E" />

            {circuit.powerOn ? (
              <g pointerEvents="none">
                <rect x={rockerX + 6} y={rockerY + 6} width={rockerW - 12} height={rockerH - 12} rx={1.8} fill="#DC3C32" opacity={0.34} filter="url(#dkt-led-bloom)" />
                <path
                  d={`M ${rockerX + 6.5} ${rockerY + 6} L ${rockerX + rockerW - 6.5} ${rockerY + 6} L ${rockerX + rockerW - 5.6} ${rockerMidY} L ${rockerX + 5.6} ${rockerMidY} Z`}
                  fill="url(#dkt-rocker-red-side)"
                />
                <path
                  d={`M ${rockerX + 5.6} ${rockerMidY} L ${rockerX + rockerW - 5.6} ${rockerMidY} L ${rockerX + rockerW - 7} ${rockerY + rockerH - 6.4} L ${rockerX + 7} ${rockerY + rockerH - 6.4} Z`}
                  fill="url(#dkt-rocker-red-on)"
                />
                <line x1={rockerX + 6.5} y1={rockerMidY + 0.2} x2={rockerX + rockerW - 6.5} y2={rockerMidY + 0.2} stroke="rgba(255,205,198,0.34)" strokeWidth={0.9} />
                <line x1={rockerX + 7.5} y1={rockerY + rockerH - 6.4} x2={rockerX + rockerW - 7.5} y2={rockerY + rockerH - 6.4} stroke="rgba(0,0,0,0.62)" strokeWidth={1.2} />
              </g>
            ) : (
              <g pointerEvents="none">
                <path
                  d={`M ${rockerX + 7} ${rockerY + 6.4} L ${rockerX + rockerW - 7} ${rockerY + 6.4} L ${rockerX + rockerW - 5.6} ${rockerMidY} L ${rockerX + 5.6} ${rockerMidY} Z`}
                  fill="url(#dkt-rocker-off)"
                />
                <path
                  d={`M ${rockerX + 5.6} ${rockerMidY} L ${rockerX + rockerW - 5.6} ${rockerMidY} L ${rockerX + rockerW - 6.5} ${rockerY + rockerH - 6} L ${rockerX + 6.5} ${rockerY + rockerH - 6} Z`}
                  fill="#1C2026"
                />
                <line x1={rockerX + 7.5} y1={rockerY + 6.8} x2={rockerX + rockerW - 7.5} y2={rockerY + 6.8} stroke="rgba(255,255,255,0.2)" strokeWidth={0.85} />
                <line x1={rockerX + 6.5} y1={rockerMidY + 0.2} x2={rockerX + rockerW - 6.5} y2={rockerMidY + 0.2} stroke="rgba(0,0,0,0.58)" strokeWidth={1.0} />
              </g>
            )}

            <text
              x={rockerCx}
              y={rockerMidY - 5}
              textAnchor="middle"
              fill={circuit.powerOn ? '#FFF2F0' : '#7C8794'}
              fontSize={9.4 + expandT * 0.8}
              fontWeight={700}
              fontFamily="IBM Plex Mono, monospace"
              pointerEvents="none"
            >
              I
            </text>
            <text
              x={rockerCx}
              y={rockerMidY + 11.5}
              textAnchor="middle"
              fill={circuit.powerOn ? '#FFCBC5' : '#DCE1E6'}
              fontSize={9.0 + expandT * 0.8}
              fontWeight={700}
              fontFamily="IBM Plex Mono, monospace"
              pointerEvents="none"
            >
              O
            </text>
            <text
              x={rockerCx}
              y={rockerY + rockerH + 14}
              textAnchor="middle"
              fill={circuit.powerOn ? '#8CE0AC' : '#9AA4AE'}
              fontSize={10.4 + expandT * 0.7}
              fontWeight={700}
              fontFamily="IBM Plex Mono, monospace"
            >
              {circuit.powerOn ? 'PWR: ON' : 'PWR: OFF'}
            </text>
          </g>

          {/* Digital Rail Voltmeter Readout */}
          <g pointerEvents="none">
            <rect x={pwrRightX} y={75} width={pwrRightW} height={24 + expandT * 2} rx={2.5} fill="#0D1014" stroke="#3A4048" strokeWidth={1} />
            <line x1={pwrRightX + 1.5} y1={76.2} x2={pwrRightX + pwrRightW - 1.5} y2={76.2} stroke="rgba(0,0,0,0.72)" strokeWidth={1.2} />
            <text
              x={pwrRightX + pwrRightW / 2}
              y={91.5 + expandT * 1.4}
              textAnchor="middle"
              fill={circuit.powerOn ? '#7FE0A6' : '#64707C'}
              fontSize={12.8 + expandT * 1.3}
              fontWeight={700}
              letterSpacing="0.06em"
              fontFamily="IBM Plex Mono, monospace"
            >
              {circuit.powerOn ? '+5.00V' : '0.00V'}
            </text>
          </g>

          {/* Photorealistic T-1¾ Pilot LEDs (5V OK & FLT) + Turned Slotted Fuse Cap */}
          {(() => {
            const pLed5X = pwrRightX + 12 + expandT * 8;
            const pLedFltX = pwrRightX + 57 + expandT * 24;
            const pBezelR = 7.5 + expandT * 1.8;
            const pCupR = 5.8 + expandT * 1.4;
            const pDomeR = 5.1 + expandT * 1.3;
            return (
              <g pointerEvents="none">
                {circuit.powerOn && (
                  <circle cx={pLed5X} cy={117} r={pBezelR + 2.0} fill="#46CC7A" opacity={0.44} filter="url(#dkt-led-bloom)" />
                )}
                <circle cx={pLed5X} cy={117} r={pBezelR} fill="url(#dkt-steel-bezel)" filter="url(#dkt-shadow-soft)" />
                <circle cx={pLed5X} cy={117} r={pCupR} fill="#0C1013" />
                <circle cx={pLed5X} cy={117} r={pDomeR} fill={circuit.powerOn ? 'url(#dkt-led-high)' : 'url(#dkt-led-off)'} />
                <ellipse cx={pLed5X - 1.6} cy={115.2} rx={1.65 + expandT * 0.25} ry={0.95 + expandT * 0.15} fill="rgba(255,255,255,0.48)" transform={`rotate(-30 ${pLed5X - 1.6} 115.2)`} />
                <text x={pLed5X + pBezelR + 4} y={120.5} fill="#E6E2D8" fontSize={9.4 + expandT * 0.7} fontWeight={700} fontFamily="IBM Plex Mono, monospace">
                  5V
                </text>

                {hasHardwareFault && (
                  <circle cx={pLedFltX} cy={117} r={pBezelR + 2.0} fill="#E64A3E" opacity={0.48} filter="url(#dkt-led-bloom)" />
                )}
                <circle cx={pLedFltX} cy={117} r={pBezelR} fill="url(#dkt-steel-bezel)" filter="url(#dkt-shadow-soft)" />
                <circle cx={pLedFltX} cy={117} r={pCupR} fill="#140D0E" />
                <circle cx={pLedFltX} cy={117} r={pDomeR} fill={hasHardwareFault ? 'url(#dkt-led-red)' : 'url(#dkt-led-off-red)'} />
                <ellipse cx={pLedFltX - 1.6} cy={115.2} rx={1.65 + expandT * 0.25} ry={0.95 + expandT * 0.15} fill="rgba(255,255,255,0.34)" transform={`rotate(-30 ${pLedFltX - 1.6} 115.2)`} />
                <text
                  x={pLedFltX + pBezelR + 4}
                  y={120.5}
                  fill={hasHardwareFault ? '#FF8B82' : '#A4A9B0'}
                  fontSize={9.4 + expandT * 0.7}
                  fontWeight={700}
                  fontFamily="IBM Plex Mono, monospace"
                >
                  FLT
                </text>

                {pw >= 210 && (
                  <g>
                    <circle cx={pRight - 22} cy={115} r={8.3 + expandT * 0.8} fill="#14171B" stroke="rgba(180,188,196,0.32)" strokeWidth={0.8} filter="url(#dkt-shadow-soft)" />
                    <circle cx={pRight - 22} cy={115} r={6.8 + expandT * 0.65} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth={0.75} strokeDasharray="1.8 1.8" />
                    <circle cx={pRight - 22} cy={115} r={5.2 + expandT * 0.5} fill="url(#dkt-steel-bezel)" />
                    <line x1={pRight - 25.6} y1={115} x2={pRight - 18.4} y2={115} stroke="#0C0F12" strokeWidth={1.6} strokeLinecap="round" />
                    <line x1={pRight - 25.2} y1={116.0} x2={pRight - 18.8} y2={116.0} stroke="rgba(255,255,255,0.22)" strokeWidth={0.55} />
                    <text x={pRight - 22} y={134} textAnchor="middle" fill="#9AA0A8" fontSize={8.4 + expandT * 0.5} fontWeight={700} fontFamily="IBM Plex Mono, monospace">
                      F1 1A
                    </text>
                  </g>
                )}
              </g>
            );
          })()}

          {/* Integrated Socket Power Bus Reference Silkscreen Plate */}
          <g pointerEvents="none">
            <rect x={px + 10} y={145} width={pw - 20} height={67} rx={2.5} fill="rgba(9,11,14,0.44)" stroke="rgba(218, 214, 204, 0.16)" strokeWidth={0.9} />
            <circle cx={px + 22} cy={162} r={4.6 + expandT * 0.4} fill="#CF3A30" stroke="#EAE6DC" strokeWidth={0.9} />
            <text x={px + 33} y={165.5} fill="#EAE6DC" fontSize={10.1 + expandT * 0.7} fontWeight={600} fontFamily="IBM Plex Mono, monospace">
              +5V: Top of each Soc
            </text>
            <circle cx={px + 22} cy={183} r={4.6 + expandT * 0.4} fill="#16191D" stroke="#EAE6DC" strokeWidth={0.9} />
            <text x={px + 33} y={186.5} fill="#D0CCC2" fontSize={10.1 + expandT * 0.7} fontWeight={600} fontFamily="IBM Plex Mono, monospace">
              GND: Bot of each Soc
            </text>
            <line x1={px + 16} y1={195} x2={pRight - 16} y2={195} stroke="rgba(218, 214, 204, 0.14)" strokeWidth={0.75} />
            <text x={px + pw / 2} y={206.5} textAnchor="middle" fill="rgba(218, 214, 204, 0.56)" fontSize={8.8 + expandT * 0.5} fontWeight={600} fontFamily="IBM Plex Mono, monospace">
              TTL / CMOS · 5.0V · 1.0A MAX
            </text>
          </g>
        </g>

        {/* ================= B. CLOCK & PULSE GENERATOR MODULE ================= */}
        <g>
          <rect
            x={cx}
            y={topRow.clock.y}
            width={cw}
            height={topRow.clock.height}
            rx={2.5}
            fill="url(#dkt-module-grad)"
            stroke="rgba(218, 214, 204, 0.26)"
            strokeWidth={1.0}
          />
          <line x1={cx + 6} y1={topRow.clock.y + 22} x2={clockRight - 6} y2={topRow.clock.y + 22} stroke="rgba(218, 214, 204, 0.16)" strokeWidth={0.85} />
          {/* Engraved square-wave glyph */}
          <path
            d={`M ${cx + 10} ${topRow.clock.y + 15} L ${cx + 13} ${topRow.clock.y + 15} L ${cx + 13} ${topRow.clock.y + 8} L ${cx + 18} ${topRow.clock.y + 8} L ${cx + 18} ${topRow.clock.y + 15} L ${cx + 22} ${topRow.clock.y + 15}`}
            fill="none"
            stroke="#7EB0D1"
            strokeWidth={1.4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <text x={cx + 28} y={topRow.clock.y + 15.2} fill="#EAE6DC" fontSize={11.2 + expandT * 0.6} fontWeight={700} letterSpacing="0.04em" fontFamily="IBM Plex Mono, monospace">
            CLOCK &amp; PULSE GENERATOR
          </text>
          <text x={clockRight - 10} y={topRow.clock.y + 15.2} textAnchor="end" fill="rgba(218, 214, 204, 0.56)" fontSize={9.4 + expandT * 0.5} fontWeight={600} fontFamily="IBM Plex Mono, monospace">
            TTL 5V
          </text>

          {/* Right-Anchored Output Terminal Bay */}
          <rect
            x={clkBayX}
            y={73}
            width={clkBayW}
            height={141}
            rx={2.5}
            fill="rgba(9,11,14,0.46)"
            stroke="rgba(218, 214, 204, 0.18)"
            strokeWidth={0.9}
          />
          <text x={topRow.clock.clkX} y={91} textAnchor="middle" fill="#EAE6DC" fontSize={10.8 + expandT * 0.7} fontWeight={700} fontFamily="IBM Plex Mono, monospace">
            CLK
          </text>
          <SvgLogicText
            x={topRow.clock.clkNX}
            y={91}
            text="~CLK"
            textAnchor="middle"
            fill="#EAE6DC"
            fontSize={10.8 + expandT * 0.7}
            fontWeight={700}
            fontFamily="IBM Plex Mono, monospace"
          />
          <line x1={clkBayX + 6} y1={142} x2={clkBayX + clkBayW - 6} y2={142} stroke="rgba(218, 214, 204, 0.15)" strokeWidth={0.85} />
          <text x={topRow.clock.pulseX} y={168} textAnchor="middle" fill="#EAE6DC" fontSize={10.8 + expandT * 0.7} fontWeight={700} fontFamily="IBM Plex Mono, monospace">
            PULSE
          </text>

          {/* 3D Tactile Clock Mode Segmented Buttons */}
          {(['manual', 'single-step', 'auto'] as const).map((m, idx) => {
            const active = circuit.clock.mode === m;
            const bx = cx + 8 + idx * (clkBtnW + clkBtnGap);
            return (
              <g
                key={m}
                role="button"
                aria-label={`Clock mode ${m}`}
                className="cursor-pointer"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={() => setClockMode(m)}
              >
                {!active && (
                  <rect x={bx + 0.8} y={75.8} width={clkBtnW} height={22} rx={2.5} fill="rgba(0,0,0,0.48)" pointerEvents="none" />
                )}
                <rect
                  x={bx}
                  y={active ? 75 : 74}
                  width={clkBtnW}
                  height={22}
                  rx={2.5}
                  fill={active ? 'url(#dkt-pushbtn-active)' : 'url(#dkt-pushbtn-grad)'}
                  stroke={active ? '#7EC0E8' : '#4C535D'}
                  strokeWidth={1}
                />
                <line
                  x1={bx + 3}
                  y1={active ? 76.2 : 75.2}
                  x2={bx + clkBtnW - 3}
                  y2={active ? 76.2 : 75.2}
                  stroke={active ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.12)'}
                  strokeWidth={0.85}
                  pointerEvents="none"
                />
                <text
                  x={bx + clkBtnW / 2}
                  y={active ? 89.2 : 88.2}
                  textAnchor="middle"
                  fill={active ? '#FFFFFF' : '#C8CFD6'}
                  fontSize={9.2 + expandT * 0.85}
                  fontWeight={700}
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {m === 'manual' ? 'MANUAL' : m === 'single-step' ? 'STEP' : 'AUTO'}
                </text>
              </g>
            );
          })}

          {/* 3D Tactile Clock Primary Trigger / Action Button */}
          {circuit.clock.mode === 'manual' && (
            <g
              role="button"
              aria-label="Hold Manual Clock Pulse"
              className="cursor-pointer"
              onMouseDown={(e) => {
                e.stopPropagation();
                triggerManualClockPress(true);
              }}
              onMouseUp={() => triggerManualClockPress(false)}
              onMouseLeave={() => {
                if (circuit.clock.level === 1) triggerManualClockPress(false);
              }}
            >
              <rect x={cx + 9.2} y={104.2} width={clkTrigW} height={30} rx={3} fill="rgba(0,0,0,0.52)" pointerEvents="none" />
              <rect
                x={cx + 8}
                y={circuit.clock.level === 1 ? 103.5 : 102}
                width={clkTrigW}
                height={30}
                rx={3}
                fill="url(#dkt-pushbtn-grad)"
                stroke={circuit.clock.level === 1 ? '#F07F77' : '#656D78'}
                strokeWidth={1.1}
              />
              <line
                x1={cx + 11}
                y1={circuit.clock.level === 1 ? 104.7 : 103.2}
                x2={cx + 8 + clkTrigW - 3}
                y2={circuit.clock.level === 1 ? 104.7 : 103.2}
                stroke="rgba(255,255,255,0.16)"
                strokeWidth={0.9}
                pointerEvents="none"
              />
              <circle cx={cx + 21 + expandT * 1.5} cy={circuit.clock.level === 1 ? 118.5 : 117} r={7.0 + expandT * 0.8} fill="url(#dkt-chrome-bezel)" stroke="#14181D" strokeWidth={0.8} />
              <circle
                cx={cx + 21 + expandT * 1.5}
                cy={circuit.clock.level === 1 ? 118.5 : 117}
                r={5.1 + expandT * 0.6}
                fill={circuit.clock.level === 1 && circuit.powerOn ? 'url(#dkt-led-red)' : '#8E312B'}
              />
              <ellipse
                cx={cx + 19.5 + expandT * 1.5}
                cy={circuit.clock.level === 1 ? 116.8 : 115.3}
                rx={1.7}
                ry={0.95}
                fill="rgba(255,255,255,0.4)"
                transform={`rotate(-28 ${cx + 19.5 + expandT * 1.5} ${circuit.clock.level === 1 ? 116.8 : 115.3})`}
                pointerEvents="none"
              />
              <text
                x={cx + 8 + clkTrigW * 0.62}
                y={circuit.clock.level === 1 ? 122 : 120.5}
                textAnchor="middle"
                fill="#EAE6DC"
                fontSize={9.0 + expandT * 0.9}
                fontWeight={700}
                fontFamily="IBM Plex Mono, monospace"
              >
                HOLD PULSE
              </text>
            </g>
          )}
          {circuit.clock.mode === 'single-step' && (
            <g
              role="button"
              aria-label="Single Step Clock"
              className="cursor-pointer"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={triggerSingleStepClock}
            >
              <rect x={cx + 9.2} y={104.2} width={clkTrigW} height={30} rx={3} fill="rgba(0,0,0,0.52)" pointerEvents="none" />
              <rect x={cx + 8} y={102} width={clkTrigW} height={30} rx={3} fill="url(#dkt-pushbtn-grad)" stroke="#656D78" strokeWidth={1.1} />
              <line x1={cx + 11} y1={103.2} x2={cx + 8 + clkTrigW - 3} y2={103.2} stroke="rgba(255,255,255,0.16)" strokeWidth={0.9} pointerEvents="none" />
              <text x={cx + 8 + clkTrigW / 2} y={120.8} textAnchor="middle" fill="#EAE6DC" fontSize={9.6 + expandT * 0.85} fontWeight={700} fontFamily="IBM Plex Mono, monospace">
                STEP ({circuit.clock.level}→{circuit.clock.level === 1 ? 0 : 1})
              </text>
            </g>
          )}
          {circuit.clock.mode === 'auto' && (
            <g
              role="button"
              aria-label={circuit.clock.autoRunning ? 'Stop Auto Clock' : 'Start Auto Clock'}
              className="cursor-pointer"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={toggleAutoClock}
            >
              <rect x={cx + 9.2} y={104.2} width={clkTrigW} height={30} rx={3} fill="rgba(0,0,0,0.52)" pointerEvents="none" />
              <rect
                x={cx + 8}
                y={circuit.clock.autoRunning ? 103 : 102}
                width={clkTrigW}
                height={30}
                rx={3}
                fill={circuit.clock.autoRunning ? '#2F5E44' : 'url(#dkt-pushbtn-grad)'}
                stroke={circuit.clock.autoRunning ? '#7AD09F' : '#656D78'}
                strokeWidth={1.1}
              />
              <line
                x1={cx + 11}
                y1={circuit.clock.autoRunning ? 104.2 : 103.2}
                x2={cx + 8 + clkTrigW - 3}
                y2={circuit.clock.autoRunning ? 104.2 : 103.2}
                stroke="rgba(255,255,255,0.2)"
                strokeWidth={0.9}
                pointerEvents="none"
              />
              <text
                x={cx + 8 + clkTrigW / 2}
                y={circuit.clock.autoRunning ? 121.8 : 120.8}
                textAnchor="middle"
                fill="#EAE6DC"
                fontSize={9.5 + expandT * 0.85}
                fontWeight={700}
                fontFamily="IBM Plex Mono, monospace"
              >
                {circuit.clock.autoRunning ? 'STOP AUTO' : 'START AUTO'}
              </text>
            </g>
          )}

          {/* Photorealistic T-1¾ Clock LED + Frequency / Duty Readout */}
          <g pointerEvents="none">
            {circuit.powerOn && circuit.clock.level === 1 && (
              <circle cx={clkLedX} cy={117} r={8.8 + expandT * 1.0} fill="#44D47D" opacity={0.44} filter="url(#dkt-led-bloom)" />
            )}
            <circle cx={clkLedX} cy={117} r={7.2 + expandT * 0.9} fill="url(#dkt-steel-bezel)" filter="url(#dkt-shadow-soft)" />
            <circle cx={clkLedX} cy={117} r={5.6 + expandT * 0.7} fill="#0C1013" />
            <circle
              cx={clkLedX}
              cy={117}
              r={4.8 + expandT * 0.65}
              fill={circuit.powerOn && circuit.clock.level === 1 ? 'url(#dkt-led-high)' : 'url(#dkt-led-off)'}
            />
            <ellipse cx={clkLedX - 1.6} cy={115.2} rx={1.55 + expandT * 0.2} ry={0.85 + expandT * 0.12} fill="rgba(255,255,255,0.46)" transform={`rotate(-30 ${clkLedX - 1.6} 115.2)`} />
            <text x={clkLedX + 10.5 + expandT * 1.4} y={114} fill="#EAE6DC" fontSize={9.0 + expandT * 0.8} fontWeight={700} fontFamily="IBM Plex Mono, monospace">
              {circuit.clock.frequencyHz.toFixed(1)}Hz
            </text>
            <text x={clkLedX + 10.5 + expandT * 1.4} y={126.5} fill="#A7B0B9" fontSize={8.8 + expandT * 0.7} fontWeight={600} fontFamily="IBM Plex Mono, monospace">
              {circuit.clock.dutyCyclePercent}%
            </text>
          </g>

          {/* Always-Visible Live Moving Clock Square-Wave Oscilloscope Trace */}
          <LiveOscilloscopeTrace
            x={clkScopeX}
            y={74}
            width={clkScopeW}
            height={59}
            mode={circuit.clock.mode === 'auto' ? 'periodic' : 'history'}
            running={circuit.clock.mode === 'auto' ? circuit.clock.autoRunning : true}
            frequencyHz={circuit.clock.frequencyHz}
            dutyCyclePercent={circuit.clock.dutyCyclePercent}
            level={circuit.clock.level}
            powerOn={circuit.powerOn}
            color="#6FC2F2"
            glowColor="rgba(111, 194, 242, 0.32)"
            testId="clock-live-waveform"
          />

          {/* Section Divider */}
          <line x1={cx + 8} y1={141} x2={clkBayX - 6} y2={141} stroke="rgba(218, 214, 204, 0.16)" strokeWidth={0.9} />

          {/* Aux Pulse Generator */}
          <text x={cx + 8} y={157.5} fill="#D4CFC4" fontSize={10.1 + expandT * 0.6} fontWeight={700} letterSpacing="0.04em" fontFamily="IBM Plex Mono, monospace">
            AUX PULSE GEN
          </text>
          <g
            role="button"
            aria-label={circuit.pulse.running ? 'Stop Auxiliary Pulse Generator' : 'Start Auxiliary Pulse Generator'}
            className="cursor-pointer"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={togglePulseGenerator}
          >
            <rect x={cx + 9.2} y={169.2} width={clkTrigW} height={31} rx={3} fill="rgba(0,0,0,0.52)" pointerEvents="none" />
            <rect
              x={cx + 8}
              y={circuit.pulse.running ? 168 : 167}
              width={clkTrigW}
              height={31}
              rx={3}
              fill={circuit.pulse.running ? 'url(#dkt-pushbtn-active)' : 'url(#dkt-pushbtn-grad)'}
              stroke={circuit.pulse.running ? '#7EC0E8' : '#58616B'}
              strokeWidth={1.1}
            />
            <line
              x1={cx + 11}
              y1={circuit.pulse.running ? 169.2 : 168.2}
              x2={cx + 8 + clkTrigW - 3}
              y2={circuit.pulse.running ? 169.2 : 168.2}
              stroke="rgba(255,255,255,0.18)"
              strokeWidth={0.9}
              pointerEvents="none"
            />
            <text
              x={cx + 8 + clkTrigW / 2}
              y={circuit.pulse.running ? 187.2 : 186.2}
              textAnchor="middle"
              fill="#EAE6DC"
              fontSize={9.4 + expandT * 0.85}
              fontWeight={700}
              fontFamily="IBM Plex Mono, monospace"
            >
              {circuit.pulse.running ? 'STOP PULSE' : 'START PULSE'}
            </text>
          </g>
          {/* Photorealistic T-1¾ Pulse LED + Frequency / Duty Readout */}
          <g pointerEvents="none">
            {circuit.powerOn && circuit.pulse.level === 1 && (
              <circle cx={clkLedX} cy={183} r={8.8 + expandT * 1.0} fill="#44D47D" opacity={0.44} filter="url(#dkt-led-bloom)" />
            )}
            <circle cx={clkLedX} cy={183} r={7.2 + expandT * 0.9} fill="url(#dkt-steel-bezel)" filter="url(#dkt-shadow-soft)" />
            <circle cx={clkLedX} cy={183} r={5.6 + expandT * 0.7} fill="#0C1013" />
            <circle
              cx={clkLedX}
              cy={183}
              r={4.8 + expandT * 0.65}
              fill={circuit.powerOn && circuit.pulse.level === 1 ? 'url(#dkt-led-high)' : 'url(#dkt-led-off)'}
            />
            <ellipse cx={clkLedX - 1.6} cy={181.2} rx={1.55 + expandT * 0.2} ry={0.85 + expandT * 0.12} fill="rgba(255,255,255,0.46)" transform={`rotate(-30 ${clkLedX - 1.6} 181.2)`} />
            <text x={clkLedX + 10.5 + expandT * 1.4} y={180} fill="#EAE6DC" fontSize={9.0 + expandT * 0.8} fontWeight={700} fontFamily="IBM Plex Mono, monospace">
              {circuit.pulse.frequencyHz.toFixed(1)}Hz
            </text>
            <text x={clkLedX + 10.5 + expandT * 1.4} y={192.5} fill="#A7B0B9" fontSize={8.8 + expandT * 0.7} fontWeight={600} fontFamily="IBM Plex Mono, monospace">
              {circuit.pulse.dutyCyclePercent}%
            </text>
          </g>

          {/* Always-Visible Live Moving Aux Pulse Square-Wave Oscilloscope Trace */}
          <LiveOscilloscopeTrace
            x={clkScopeX}
            y={149}
            width={clkScopeW}
            height={57}
            mode="periodic"
            running={circuit.pulse.running}
            frequencyHz={circuit.pulse.frequencyHz}
            dutyCyclePercent={circuit.pulse.dutyCyclePercent}
            level={circuit.pulse.level}
            powerOn={circuit.powerOn}
            color="#6BD496"
            glowColor="rgba(107, 212, 150, 0.32)"
            testId="pulse-live-waveform"
          />
        </g>

        {/* ================= C. CENTERED 7-SEGMENT DISPLAY MODULE (LTS542) ================= */}
        {(() => {
          const disp = topRow.display;
          const digitW = 74 * disp.digitScale;
          const digitH = 106 * disp.digitScale;
          const digitTx = disp.centerX - digitW / 2;
          const digitTopY = disp.centerY - digitH / 2;
          const refR = Number((6.6 + expandT * 1.6).toFixed(2));
          return (
            <g>
              <rect
                x={dx}
                y={disp.y}
                width={dw}
                height={disp.height}
                rx={2.5}
                fill="url(#dkt-module-grad)"
                stroke="rgba(218, 214, 204, 0.26)"
                strokeWidth={1.0}
              />
              <line x1={dx + 6} y1={disp.y + 22} x2={dx + dw - 6} y2={disp.y + 22} stroke="rgba(218, 214, 204, 0.16)" strokeWidth={0.85} />
              <text x={dx + 10} y={disp.y + 15.2} fill="#EAE6DC" fontSize={10.2 + expandT * 0.8} fontWeight={700} letterSpacing="0.03em" fontFamily="IBM Plex Mono, monospace">
                SEVEN SEGMENT DISPLAY
              </text>
              <text x={dx + dw - 10} y={disp.y + 15.2} textAnchor="end" fill="rgba(218, 214, 204, 0.62)" fontSize={8.8 + expandT * 0.6} fontWeight={600} fontFamily="IBM Plex Mono, monospace">
                LTS542
              </text>

              {/* Centered Optical 7-Segment Display Window + Flanking Mounting Screws */}
              <g transform={`translate(${digitTx.toFixed(1)}, ${digitTopY.toFixed(1)}) scale(${disp.digitScale})`}>
                <SevenSegDigitSVG
                  x={0}
                  y={0}
                  label="D1"
                  segments={simulation.displays.DISP1.segments}
                  powerOn={circuit.powerOn}
                />
              </g>
              {renderChassisScrew(Math.round(digitTx - 12), disp.centerY)}
              {renderChassisScrew(Math.round(digitTx + digitW + 12), disp.centerY)}

              <text
                x={disp.centerX}
                y={digitTopY + digitH + 11.5}
                textAnchor="middle"
                fill="rgba(232, 228, 218, 0.74)"
                fontSize={8.2 + expandT * 0.7}
                fontWeight={700}
                letterSpacing="0.05em"
                fontFamily="IBM Plex Mono, monospace"
              >
                BCD TO DECIMAL
              </text>

              {/* Left Column Segment Labels: a, b, c, d */}
              {(['a', 'b', 'c', 'd'] as const).map((seg, i) => {
                const py = disp.sideRowYs[i];
                return (
                  <text
                    key={seg}
                    x={disp.leftColX + 11.5 + expandT * 2.5}
                    y={py + 4}
                    textAnchor="start"
                    fill="#F4F1EA"
                    fontSize={11.2 + expandT * 1.2}
                    fontWeight={700}
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {seg}
                  </text>
                );
              })}

              {/* Bottom Horizontal Row Segment Labels: e, f, g, dp */}
              {(['e', 'f', 'g', 'dp'] as const).map((seg, i) => {
                const bx = disp.bottomColXs[i];
                return (
                  <text
                    key={seg}
                    x={bx}
                    y={disp.bottomRowY - 10.5 - expandT * 1.5}
                    textAnchor="middle"
                    fill="#F4F1EA"
                    fontSize={10.8 + expandT * 1.1}
                    fontWeight={700}
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {seg}
                  </text>
                );
              })}

              {/* Right Column: Top CA (+5V) label + B, C, D matching green reference jacks */}
              <text
                x={disp.rightColX - 11.5 - expandT * 2.5}
                y={disp.sideRowYs[0] + 4}
                textAnchor="end"
                fill="#8CE0AC"
                fontSize={10.6 + expandT * 1.1}
                fontWeight={700}
                fontFamily="IBM Plex Mono, monospace"
              >
                CA
              </text>
              {(['B', 'C', 'D'] as const).map((lbl, idx) => {
                const ry = disp.sideRowYs[idx + 1];
                const rx = disp.rightColX;
                return (
                  <g key={lbl} pointerEvents="none">
                    <circle cx={rx + 1.1} cy={ry + 1.6} r={refR + 0.6} fill="rgba(2,5,8,0.55)" />
                    <circle cx={rx} cy={ry} r={refR} fill="url(#dkt-plug-green)" stroke="rgba(12,16,20,0.45)" strokeWidth={0.6} />
                    <circle cx={rx} cy={ry} r={refR - 2.1} fill="url(#dkt-steel-bezel)" />
                    <circle cx={rx} cy={ry} r={refR - 3.5} fill="#080B0F" />
                    <text
                      x={rx - 11.5 - expandT * 2.5}
                      y={ry + 4}
                      textAnchor="end"
                      fill="rgba(218, 224, 218, 0.78)"
                      fontSize={10.4 + expandT * 1.0}
                      fontWeight={700}
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {lbl}
                    </text>
                  </g>
                );
              })}
            </g>
          );
        })()}

        {/* ================= D. 16-BIT DIGITAL OUTPUT MONITOR (L0 – L15) ================= */}
        <g>
          <rect
            x={lx}
            y={topRow.leds.y}
            width={lw}
            height={topRow.leds.height}
            rx={2.5}
            fill="url(#dkt-module-grad)"
            stroke="rgba(218, 214, 204, 0.26)"
            strokeWidth={1.0}
          />
          <line x1={lx + 6} y1={topRow.leds.y + 22} x2={lx + lw - 6} y2={topRow.leds.y + 22} stroke="rgba(218, 214, 204, 0.16)" strokeWidth={0.85} />
          <text x={lx + 12} y={topRow.leds.y + 15.2} fill="#EAE6DC" fontSize={11.2 + expandT * 0.6} fontWeight={700} letterSpacing="0.04em" fontFamily="IBM Plex Mono, monospace">
            DIGITAL OUTPUT MONITOR (L0 – L15)
          </text>
          {/* Real-time 16-bit HEX Bus Readout */}
          <g data-testid="led-bus-hex-readout" pointerEvents="none">
            <rect x={lx + lw - 98 - expandT * 10} y={topRow.leds.y + 3.5} width={88 + expandT * 10} height={15.5} rx={2} fill="#0D1014" stroke="#3A4048" strokeWidth={0.9} />
            <text
              x={lx + lw - 54 - expandT * 5}
              y={topRow.leds.y + 14.5}
              textAnchor="middle"
              fill={circuit.powerOn ? '#8FE3B0' : '#64707C'}
              fontSize={10.2 + expandT * 0.6}
              fontWeight={700}
              letterSpacing="0.06em"
              fontFamily="IBM Plex Mono, monospace"
            >
              HEX {ledBusHex}
            </text>
          </g>

          {/* Subtle 4-bit Nibble Vertical Divider & Row Hairline */}
          <line
            x1={ledNibbleDivX}
            y1={71}
            x2={ledNibbleDivX}
            y2={213}
            stroke="rgba(218, 214, 204, 0.18)"
            strokeWidth={0.95}
            strokeDasharray="3 3"
            pointerEvents="none"
          />
          <line
            x1={lx + 10}
            y1={140}
            x2={lx + lw - 10}
            y2={140}
            stroke="rgba(218, 214, 204, 0.14)"
            strokeWidth={0.85}
            pointerEvents="none"
          />

          {(() => {
            const ledLayout = topRow.leds;
            const bezelR = ledLayout.bezelR;
            const cupR = bezelR - 2.0;
            const domeR = ledLayout.domeR;
            const scaleK = domeR / 7.6;
            return Array.from({ length: 16 }).map((_, i) => {
              const row = Math.floor(i / 8);
              const col = i % 8;
              const x = getLedColX(col, ledLayout);
              const ledY = row === 0 ? ledLayout.row0LedY : ledLayout.row1LedY;
              const lvl = simulation.ledStates[i] ?? 'Z';
              const colors = ledFill(lvl, circuit.powerOn);
              const isHighLit = circuit.powerOn && lvl === 1;
              const isWarnLit = circuit.powerOn && lvl === 'X';
              const connectedName = getConnectedPinDisplayName(`LED:${i}`, circuit.wires, circuit.placedICs);

              return (
                <g
                  key={i}
                  data-led-index={i}
                  data-led-state={circuit.powerOn ? String(lvl) : 'OFF'}
                  data-led-label={connectedName ?? `L${i}`}
                >
                  {isHighLit && (
                    <circle cx={x} cy={ledY} r={bezelR + 1.8} fill="#FF2424" opacity={0.54} filter="url(#dkt-led-bloom)" pointerEvents="none" />
                  )}
                  {isWarnLit && (
                    <circle cx={x} cy={ledY} r={bezelR + 1.2} fill="#EFA83A" opacity={0.42} filter="url(#dkt-led-bloom)" pointerEvents="none" />
                  )}
                  {/* 3D Protruding Anodized-Aluminum Parabolic Reflector Barrel Skirt & Cast Shadow */}
                  <circle cx={x + 1.4} cy={ledY + 2.0} r={bezelR + 0.35} fill="rgba(2,5,8,0.58)" pointerEvents="none" />
                  <circle cx={x + 0.75} cy={ledY + 1.1} r={bezelR} fill="#2C323A" pointerEvents="none" />
                  {/* Turned anodized-aluminum parabolic reflector bezel */}
                  <circle cx={x} cy={ledY} r={bezelR} fill="url(#dkt-steel-bezel)" filter="url(#dkt-shadow-soft)" />
                  {/* Upper-left machined bevel rim specular catch-light */}
                  <path
                    d={`M ${(x - (bezelR - 0.8) * 0.73).toFixed(1)} ${(ledY + (bezelR - 0.8) * 0.69).toFixed(1)} A ${(bezelR - 0.8).toFixed(1)} ${(bezelR - 0.8).toFixed(1)} 0 0 1 ${(x + (bezelR - 0.8) * 0.73).toFixed(1)} ${(ledY - (bezelR - 0.8) * 0.69).toFixed(1)}`}
                    fill="none"
                    stroke="rgba(255,255,255,0.42)"
                    strokeWidth={0.85}
                    pointerEvents="none"
                  />
                  {/* Recessed concave metallic reflector cup */}
                  <circle
                    cx={x}
                    cy={ledY}
                    r={cupR}
                    fill="#0A0C0F"
                    stroke={
                      isHighLit
                        ? 'rgba(255, 84, 84, 0.58)'
                        : isWarnLit
                        ? 'rgba(248, 200, 108, 0.45)'
                        : 'rgba(24, 28, 34, 0.75)'
                    }
                    strokeWidth={0.7}
                  />
                  {/* T-1¾ Smoked-Glass Unlit (0/Z/OFF) vs Lit Crimson Red (1) Epoxy Dome */}
                  <circle cx={x} cy={ledY} r={domeR} fill={colors.fill} />
                  {/* Internal semiconductor lead-frame anvil silhouette */}
                  <path
                    d={`M ${(x - 2.9 * scaleK).toFixed(1)} ${(ledY + 2.5 * scaleK).toFixed(1)} L ${(x - 1.1 * scaleK).toFixed(1)} ${(ledY - 0.5 * scaleK).toFixed(1)} L ${(x + 1.2 * scaleK).toFixed(1)} ${(ledY - 0.5 * scaleK).toFixed(1)} L ${(x + 2.9 * scaleK).toFixed(1)} ${(ledY + 2.5 * scaleK).toFixed(1)}`}
                    fill="none"
                    stroke={isHighLit || isWarnLit ? 'rgba(255,255,255,0.24)' : 'rgba(6, 8, 11, 0.65)'}
                    strokeWidth={1.0}
                    strokeLinecap="round"
                    pointerEvents="none"
                  />
                  {/* Lower-right internal caustic lens refraction arc */}
                  <path
                    d={`M ${(x - 2.5 * scaleK).toFixed(1)} ${(ledY + 5.6 * scaleK).toFixed(1)} A ${(6.1 * scaleK).toFixed(1)} ${(6.1 * scaleK).toFixed(1)} 0 0 0 ${(x + 5.6 * scaleK).toFixed(1)} ${(ledY - 2.2 * scaleK).toFixed(1)}`}
                    fill="none"
                    stroke={
                      isHighLit
                        ? 'rgba(255, 214, 210, 0.58)'
                        : isWarnLit
                        ? 'rgba(255, 240, 200, 0.48)'
                        : 'rgba(140, 150, 162, 0.08)'
                    }
                    strokeWidth={1.05}
                    strokeLinecap="round"
                    pointerEvents="none"
                  />
                  {/* Curved wet-epoxy meniscus specular highlight */}
                  <ellipse
                    cx={x - 2.3 * scaleK}
                    cy={ledY - 2.7 * scaleK}
                    rx={2.3 * scaleK}
                    ry={1.25 * scaleK}
                    fill={isHighLit || isWarnLit ? 'rgba(255,255,255,0.68)' : 'rgba(210,220,230,0.12)'}
                    transform={`rotate(-30 ${(x - 2.3 * scaleK).toFixed(1)} ${(ledY - 2.7 * scaleK).toFixed(1)})`}
                    pointerEvents="none"
                  />
                  <circle
                    cx={x - 3.4 * scaleK}
                    cy={ledY - 3.7 * scaleK}
                    r={0.8 * scaleK}
                    fill="#FFFFFF"
                    fillOpacity={isHighLit || isWarnLit ? 0.9 : 0.18}
                    pointerEvents="none"
                  />
                  {/* High-contrast logic state glyph */}
                  <text
                    x={x}
                    y={ledY + 3.5 * scaleK}
                    textAnchor="middle"
                    fill={isHighLit || isWarnLit ? '#FFFFFF' : '#B7C7BE'}
                    stroke="rgba(8, 12, 10, 0.68)"
                    strokeWidth={1.5}
                    paintOrder="stroke"
                    fontSize={9.4 + expandT * 1.1}
                    fontWeight={700}
                    fontFamily="IBM Plex Mono, monospace"
                    pointerEvents="none"
                  >
                    {circuit.powerOn ? String(lvl) : ''}
                  </text>
                </g>
              );
            });
          })()}
        </g>

        {/* ================= E. INTERACTIVE ESD IC DUSTBIN MODULE ================= */}
        <g
          role="button"
          aria-label="IC Dustbin — Drag any IC here or click to delete"
          data-testid="ic-dustbin"
          data-bin-open={isBinOpen ? 'true' : 'false'}
          className="cursor-pointer"
          onMouseEnter={() => setHoverDustbin(true)}
          onMouseLeave={() => setHoverDustbin(false)}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={handleDustbinClick}
        >
          <rect
            x={topRow.dustbin.x}
            y={topRow.dustbin.y}
            width={topRow.dustbin.width}
            height={topRow.dustbin.height}
            rx={2.5}
            fill={isBinOpen ? '#2E1D1E' : 'url(#dkt-module-grad)'}
            stroke={isBinOpen ? '#DF5D55' : hoverDustbin ? 'rgba(218, 214, 204, 0.45)' : 'rgba(218, 214, 204, 0.26)'}
            strokeWidth={isBinOpen ? 1.6 : 1.0}
          />
          <line
            x1={topRow.dustbin.x + 6}
            y1={topRow.dustbin.y + 22}
            x2={topRow.dustbin.x + topRow.dustbin.width - 6}
            y2={topRow.dustbin.y + 22}
            stroke={isBinOpen ? '#783432' : 'rgba(218, 214, 204, 0.16)'}
            strokeWidth={0.85}
          />
          <text
            x={topRow.dustbin.centerX}
            y={topRow.dustbin.y + 15.2}
            textAnchor="middle"
            fill={isBinOpen ? '#FF9A92' : '#EAE6DC'}
            fontSize={11.0 + expandT * 0.6}
            fontWeight={700}
            letterSpacing="0.04em"
            fontFamily="IBM Plex Mono, monospace"
          >
            IC DUSTBIN
          </text>

          {/* Subtle recessed ESD drop tray frame */}
          <rect
            x={topRow.dustbin.x + 9}
            y={75}
            width={topRow.dustbin.width - 18}
            height={118}
            rx={2.5}
            fill={isBinOpen ? '#251516' : 'rgba(9,11,14,0.44)'}
            stroke={isBinOpen ? '#783432' : 'rgba(218, 214, 204, 0.16)'}
            strokeWidth={0.95}
            strokeDasharray="4 3"
          />

          {/* Photorealistic 3D ESD Conductive Stainless & Carbon-Polymer IC Disposal Canister */}
          <g transform={`translate(${topRow.dustbin.centerX.toFixed(1)}, 135) scale(${topRow.dustbin.canScale}) translate(-1310, -139)`}>
            <g
              style={{
                transformBox: 'fill-box',
                transformOrigin: 'center center',
                transform: isBinZoomed ? 'scale(1.12)' : 'scale(1)',
                transition: 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              <ellipse cx={1311} cy={180} rx={21} ry={4.2} fill="rgba(2,5,8,0.68)" />

              <g
                style={{
                  transformBox: 'fill-box',
                  transformOrigin: '92% 100%',
                  transform: isBinOpen
                    ? 'translate(0px, -6px) rotate(24deg)'
                    : 'translate(0px, 0px) rotate(0deg)',
                  transition: 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                <g filter="url(#dkt-shadow-soft)">
                  <path
                    d="M 1300 109 L 1300 100 Q 1300 97.5 1302.5 97.5 L 1317.5 97.5 Q 1320 97.5 1320 100 L 1320 109"
                    fill="none"
                    stroke={isBinOpen ? '#E57A72' : 'url(#dkt-chrome-h)'}
                    strokeWidth={3.4}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <rect
                    x={1282}
                    y={107}
                    width={56}
                    height={7.5}
                    rx={2.6}
                    fill={isBinOpen ? '#9E3832' : 'url(#dkt-chrome-h)'}
                  />
                  <line
                    x1={1284.5}
                    y1={108.2}
                    x2={1335.5}
                    y2={108.2}
                    stroke="rgba(255,255,255,0.42)"
                    strokeWidth={0.9}
                    strokeLinecap="round"
                  />
                  <line
                    x1={1284.5}
                    y1={113.8}
                    x2={1335.5}
                    y2={113.8}
                    stroke="rgba(4,8,12,0.7)"
                    strokeWidth={1.0}
                  />
                </g>
              </g>

              <g filter="url(#dkt-shadow-soft)">
                <path
                  d="M 1287 117 L 1291.5 173 Q 1292 178 1297.5 178 L 1322.5 178 Q 1328 178 1328.5 173 L 1333 117 Z"
                  fill={isBinOpen ? '#3A1D1E' : 'url(#dkt-rubber-grip)'}
                  stroke={isBinOpen ? '#C95A52' : '#4C5662'}
                  strokeWidth={1.0}
                />
                <ellipse cx={1310} cy={117.5} rx={22.2} ry={2.8} fill="#0A0E12" />
                <path
                  d="M 1293 121 L 1296.5 173 L 1303 173 L 1300.5 121 Z"
                  fill="rgba(255,255,255,0.08)"
                />
                {[
                  [1300, 1302],
                  [1310, 1310],
                  [1320, 1318],
                ].map(([tx, bx], rIdx) => (
                  <g key={rIdx}>
                    <line x1={tx} y1={126} x2={bx} y2={169} stroke="rgba(4,7,10,0.72)" strokeWidth={2.0} strokeLinecap="round" />
                    <line x1={tx + 1.2} y1={126} x2={bx + 1.2} y2={169} stroke={isBinOpen ? 'rgba(255,140,130,0.22)' : 'rgba(210,224,238,0.16)'} strokeWidth={0.8} strokeLinecap="round" />
                  </g>
                ))}
                <line x1={1295} y1={176.8} x2={1325} y2={176.8} stroke="rgba(255,255,255,0.16)" strokeWidth={0.85} />
              </g>
            </g>
          </g>

          <text
            x={topRow.dustbin.centerX}
            y={210}
            textAnchor="middle"
            fill={isBinOpen ? '#FF9A92' : 'rgba(218, 214, 204, 0.65)'}
            fontSize={(isBinOpen ? 9.0 : 9.6) + expandT * 0.6}
            fontWeight={700}
            fontFamily="IBM Plex Mono, monospace"
          >
            {isBinOpen ? 'RELEASE TO DELETE' : 'DRAG IC HERE'}
          </text>
        </g>

        {/* ================= F. 5 ZIF IC SOCKETS (4 × 16-PIN + 1 × 24-PIN) ================= */}
        {ALL_ZIF_SOCKETS.map((sockId) => renderZifSocket(sockId))}

        {/* ================= G. 16 MACHINED DIGITAL INPUT SWITCHES (SW0 – SW15) ================= */}
        <g>
          <rect
            x={32}
            y={668}
            width={boardWidth - 64}
            height={172}
            rx={2.5}
            fill="url(#dkt-module-grad)"
            stroke="rgba(218, 214, 204, 0.26)"
            strokeWidth={1.0}
          />
          <line x1={38} y1={689} x2={boardWidth - 38} y2={689} stroke="rgba(218, 214, 204, 0.16)" strokeWidth={0.85} />
          <text x={44} y={682.5} fill="#EAE6DC" fontSize={11.2 + expandT * 0.6} fontWeight={700} letterSpacing="0.04em" fontFamily="IBM Plex Mono, monospace">
            DIGITAL INPUT SWITCHES (SW0 – SW15)
          </text>

          {/* 4-Bit Nibble Footer Labels */}
          {[0, 1, 2, 3].map((nibble) => {
            const midX = (getSwitchX(nibble * 4, boardWidth) + getSwitchX(nibble * 4 + 3, boardWidth)) / 2;
            return (
              <text
                key={`nib-lbl-${nibble}`}
                x={midX}
                y={835.5}
                textAnchor="middle"
                fill="rgba(218, 214, 204, 0.48)"
                fontSize={8.8 + expandT * 0.5}
                fontWeight={700}
                letterSpacing="0.08em"
                fontFamily="IBM Plex Mono, monospace"
                pointerEvents="none"
              >
                {`NIBBLE ${nibble} · BIT ${nibble * 4}–${nibble * 4 + 3}`}
              </text>
            );
          })}

          {/* Real-time 16-bit Switch Input HEX Readout */}
          <g data-testid="switch-bus-hex-readout" pointerEvents="none">
            <rect x={boardWidth - 136 - expandT * 10} y={671.5} width={94 + expandT * 10} height={15} rx={2} fill="#0D1014" stroke="#3A4048" strokeWidth={0.9} />
            <text
              x={boardWidth - 89 - expandT * 5}
              y={682.2}
              textAnchor="middle"
              fill={circuit.powerOn ? '#9CD0F5' : '#64707C'}
              fontSize={10.1 + expandT * 0.6}
              fontWeight={700}
              letterSpacing="0.06em"
              fontFamily="IBM Plex Mono, monospace"
            >
              IN {switchBusHex}
            </text>
          </g>

          {/* 3 Vertical 4-Bit Nibble Dividers */}
          {[3, 7, 11].map((idx) => {
            const divX = (getSwitchX(idx, boardWidth) + getSwitchX(idx + 1, boardWidth)) / 2;
            return (
              <line
                key={`sw-div-${idx}`}
                x1={divX}
                y1={695}
                x2={divX}
                y2={831}
                stroke="rgba(218, 214, 204, 0.16)"
                strokeWidth={0.95}
                strokeDasharray="3 3"
                pointerEvents="none"
              />
            );
          })}

          {Array.from({ length: 16 }).map((_, i) => {
            const x = getSwitchX(i, boardWidth);
            const val = circuit.switches[i] ?? 0;
            const isHigh = val === 1;
            const connectedName = getConnectedPinDisplayName(`SW:${i}`, circuit.wires, circuit.placedICs);
            const displayLabel = connectedName ?? `SW${i}`;
            const visibleLabelLen = stripTildeText(displayLabel).length;
            const labelFontSize =
              (visibleLabelLen >= 7 ? 9.8 : visibleLabelLen >= 5 ? 10.8 : 11.6) + expandT * 0.85;
            const swPitch = getSwitchX(1, boardWidth) - getSwitchX(0, boardWidth);
            const plateW = Math.min(94, Math.max(58, swPitch - 9));
            const defaultPlateW = 48 + expandT * 22;

            // Proportionally enlarged toggle assembly when Inspector is minimized
            const wellW = 31 + expandT * 14;
            const slotW = 12.4 + expandT * 4.2;
            const nutOuterR = 10.0 + expandT * 2.8;
            const nutInnerR = 7.4 + expandT * 2.0;
            const washerR = 11.4 + expandT * 3.1;
            const bushingR = 7.2 + expandT * 1.9;
            const batBaseHalf = 2.1 + expandT * 0.65;
            const batTipHalf = 4.8 + expandT * 1.3;
            const batTipRx = 4.55 + expandT * 1.2;
            const batTipRy = 3.15 + expandT * 0.8;
            const pipX = x - 16 - expandT * 5.5;
            const pipBezelR = 4.0 + expandT * 1.0;
            const pipDomeR = 2.9 + expandT * 0.75;

            const hexVerts = Array.from({ length: 6 }).map((_, k) => {
              const ang = (Math.PI / 3) * k - Math.PI / 6;
              return {
                ox: x + nutOuterR * Math.cos(ang),
                oy: 763 + nutOuterR * Math.sin(ang),
                ix: x + nutInnerR * Math.cos(ang),
                iy: 763 + nutInnerR * Math.sin(ang),
              };
            });
            const hexFacetShades = ['#9BA6B2', '#646F7B', '#4D5762', '#7E8995', '#CDD6DF', '#E3E9EF'];
            const nutPts = hexVerts.map((v) => `${v.ox.toFixed(1)},${v.oy.toFixed(1)}`).join(' ');

            return (
              <g key={i} data-switch-index={i} data-switch-label={displayLabel}>
                {/* Miniature Photorealistic Status LED Pip + Logic Text */}
                {isHigh && circuit.powerOn && (
                  <circle cx={pipX} cy={721} r={pipBezelR + 1.5} fill="#44D47D" opacity={0.44} filter="url(#dkt-led-bloom)" pointerEvents="none" />
                )}
                <circle cx={pipX} cy={721} r={pipBezelR} fill="url(#dkt-steel-bezel)" pointerEvents="none" />
                <circle
                  cx={pipX}
                  cy={721}
                  r={pipDomeR}
                  fill={isHigh && circuit.powerOn ? 'url(#dkt-led-high)' : 'url(#dkt-led-off)'}
                  pointerEvents="none"
                />
                <circle cx={pipX - 0.9} cy={720.1} r={0.8 + expandT * 0.15} fill="rgba(255,255,255,0.48)" pointerEvents="none" />
                <text
                  x={x + 4 + expandT * 1.5}
                  y={724.5}
                  textAnchor="middle"
                  fill={isHigh && circuit.powerOn ? '#8CE0AC' : '#A9B0B7'}
                  fontSize={10.8 + expandT * 0.8}
                  fontWeight={700}
                  fontFamily="IBM Plex Mono, monospace"
                  pointerEvents="none"
                >
                  {isHigh ? '1 HI' : '0 LO'}
                </text>

                {/* Photorealistic NKK / C&K Machined SPDT Panel-Mount Toggle Switch */}
                <g
                  role="switch"
                  aria-checked={isHigh}
                  aria-label={connectedName ? `Input Switch SW${i} (${connectedName})` : `Input Switch SW${i}`}
                  className="cursor-pointer"
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={() => toggleSwitch(i)}
                >
                  {/* Recessed anodized escutcheon well */}
                  <rect
                    x={x - wellW / 2}
                    y={731}
                    width={wellW}
                    height={64}
                    rx={3.5}
                    fill="url(#dkt-escutcheon-well)"
                    stroke="rgba(165,174,184,0.28)"
                    strokeWidth={0.85}
                  />
                  <line x1={x - wellW / 2 + 3} y1={732.0} x2={x + wellW / 2 - 3} y2={732.0} stroke="rgba(0,0,0,0.78)" strokeWidth={1.3} pointerEvents="none" />
                  <line x1={x - wellW / 2 + 3} y1={794.1} x2={x + wellW / 2 - 3} y2={794.1} stroke="rgba(255,255,255,0.12)" strokeWidth={0.75} pointerEvents="none" />

                  {/* Inner recessed vertical toggle slot */}
                  <rect x={x - slotW / 2} y={736} width={slotW} height={54} rx={2.8} fill="#07090C" />
                  <circle cx={x} cy={738.5} r={1.0 + expandT * 0.2} fill={isHigh ? '#66C88E' : '#313B46'} pointerEvents="none" />
                  <circle cx={x} cy={787.5} r={1.0 + expandT * 0.2} fill={!isHigh ? '#8B96A2' : '#313B46'} pointerEvents="none" />

                  {/* Serrated Stainless Star Lock-Washer Ring */}
                  <circle
                    cx={x}
                    cy={763}
                    r={washerR}
                    fill="none"
                    stroke="#85919D"
                    strokeWidth={1.45}
                    strokeDasharray="1.6 1.6"
                    opacity={0.72}
                    pointerEvents="none"
                  />

                  {/* Individually Shaded 6-Facet Machined Nickel Hex Nut */}
                  <g filter="url(#dkt-shadow-soft)" pointerEvents="none">
                    <polygon points={nutPts} fill="#7B8692" />
                    {hexVerts.map((v, k) => {
                      const next = hexVerts[(k + 1) % 6];
                      return (
                        <polygon
                          key={k}
                          points={`${v.ox.toFixed(1)},${v.oy.toFixed(1)} ${next.ox.toFixed(1)},${next.oy.toFixed(1)} ${next.ix.toFixed(1)},${next.iy.toFixed(1)} ${v.ix.toFixed(1)},${v.iy.toFixed(1)}`}
                          fill={hexFacetShades[k]}
                        />
                      );
                    })}
                  </g>
                  {/* Turned Cylindrical Threaded Bushing Collar */}
                  <circle cx={x} cy={763} r={bushingR} fill="url(#dkt-steel-bezel)" pointerEvents="none" />
                  <circle cx={x} cy={763} r={bushingR - 1.1} fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth={0.6} pointerEvents="none" />
                  {/* Deep Recessed Gimbal Pivot Bore & Polished Pivot Ball */}
                  <circle cx={x} cy={763} r={4.3 + expandT * 0.7} fill="#0A0D11" pointerEvents="none" />
                  <circle cx={x} cy={763} r={3.0 + expandT * 0.5} fill="url(#dkt-bat-tip)" pointerEvents="none" />

                  {/* Photorealistic Turned Brushed-Stainless Tapered Bat Handle with Directional 3D Cast Shadow */}
                  {isHigh ? (
                    <g>
                      <path
                        d={`M ${(x + 1.2).toFixed(1)} 763.5 L ${(x + 1.8).toFixed(1)} 739.5 Q ${(x + 5.8 + expandT).toFixed(1)} 735.8 ${(x + 9.2 + expandT * 1.5).toFixed(1)} 740.2 L ${(x + 5.0 + expandT * 0.8).toFixed(1)} 763.5 Z`}
                        fill="rgba(2, 5, 8, 0.62)"
                        filter="url(#dkt-cord-shadow)"
                        pointerEvents="none"
                      />
                      <g filter="url(#dkt-shadow-soft)">
                        <path
                          d={`M ${(x - batBaseHalf).toFixed(1)} 763.2 L ${(x - batTipHalf).toFixed(1)} 737.6 Q ${x.toFixed(1)} 732.0 ${(x + batTipHalf).toFixed(1)} 737.6 L ${(x + batBaseHalf).toFixed(1)} 763.2 Z`}
                          fill="url(#dkt-nickel-bat)"
                        />
                        <path
                          d={`M ${(x - 1.0 - expandT * 0.2).toFixed(1)} 761 L ${(x - 2.0 - expandT * 0.4).toFixed(1)} 738.6`}
                          stroke="rgba(255,255,255,0.72)"
                          strokeWidth={1.05 + expandT * 0.2}
                          strokeLinecap="round"
                          pointerEvents="none"
                        />
                        <ellipse cx={x} cy={737.6} rx={batTipRx} ry={batTipRy} fill="url(#dkt-bat-tip)" pointerEvents="none" />
                        <ellipse cx={x - 1.1} cy={736.6} rx={1.65 + expandT * 0.3} ry={0.9 + expandT * 0.18} fill="#FFFFFF" fillOpacity={0.82} pointerEvents="none" />
                      </g>
                    </g>
                  ) : (
                    <g>
                      <path
                        d={`M ${(x + 1.0).toFixed(1)} 763.0 L ${(x + 2.4).toFixed(1)} 789.8 Q ${(x + 6.4 + expandT).toFixed(1)} 794.2 ${(x + 9.8 + expandT * 1.5).toFixed(1)} 789.5 L ${(x + 4.8 + expandT * 0.8).toFixed(1)} 763.0 Z`}
                        fill="rgba(2, 5, 8, 0.66)"
                        filter="url(#dkt-cord-shadow)"
                        pointerEvents="none"
                      />
                      <g filter="url(#dkt-shadow-soft)">
                        <path
                          d={`M ${(x - batBaseHalf).toFixed(1)} 762.8 L ${(x - batTipHalf).toFixed(1)} 788.4 Q ${x.toFixed(1)} 794.0 ${(x + batTipHalf).toFixed(1)} 788.4 L ${(x + batBaseHalf).toFixed(1)} 762.8 Z`}
                          fill="url(#dkt-nickel-bat)"
                        />
                        <path
                          d={`M ${(x - 1.0 - expandT * 0.2).toFixed(1)} 765 L ${(x - 2.0 - expandT * 0.4).toFixed(1)} 787.4`}
                          stroke="rgba(255,255,255,0.52)"
                          strokeWidth={1.0 + expandT * 0.2}
                          strokeLinecap="round"
                          pointerEvents="none"
                        />
                        <ellipse cx={x} cy={788.4} rx={batTipRx} ry={batTipRy} fill="url(#dkt-bat-tip)" pointerEvents="none" />
                        <ellipse cx={x - 1.0} cy={787.5} rx={1.5 + expandT * 0.28} ry={0.82 + expandT * 0.16} fill="#EDF2F7" fillOpacity={0.68} pointerEvents="none" />
                      </g>
                    </g>
                  )}
                </g>

                {/* Switch Pin Name Plate */}
                {connectedName ? (
                  <g>
                    <rect
                      x={x - plateW / 2}
                      y={802}
                      width={plateW}
                      height={22}
                      rx={2.5}
                      fill="#141E28"
                      stroke="#5D92B8"
                      strokeWidth={1.05}
                    />
                    <SvgLogicText
                      x={x}
                      y={817}
                      text={displayLabel}
                      textAnchor="middle"
                      fill="#9CD0F5"
                      fontSize={labelFontSize}
                      fontWeight={700}
                      fontFamily="IBM Plex Mono, monospace"
                    />
                  </g>
                ) : (
                  <g>
                    <rect
                      x={x - defaultPlateW / 2}
                      y={803}
                      width={defaultPlateW}
                      height={20}
                      rx={2}
                      fill="rgba(10,12,15,0.56)"
                      stroke="rgba(218, 214, 204, 0.2)"
                      strokeWidth={0.8}
                    />
                    <text
                      x={x}
                      y={817}
                      textAnchor="middle"
                      fill="#EAE6DC"
                      fontSize={11.5 + expandT * 0.9}
                      fontWeight={700}
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {displayLabel}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </g>

        {/* ================= PHOTOREALISTIC MATTE-SILICONE LABORATORY PATCH CORDS ================= */}
        <g pointerEvents={wiringFrom || isMarqueeDragging ? 'none' : 'auto'}>
          {/* Render standard cords first, then explicitly selected or dragged cords on top */}
          {[false, true].map((renderRaisedPass) =>
            circuit.wires.map((wire) => {
              const isSelected = selectedWireIds.includes(wire.id) || selectedWireId === wire.id;
              const isBeingDragged = draggingWireMid?.wireId === wire.id;
              const activeSpring = liveWireDrag && liveWireDrag.wireId === wire.id ? liveWireDrag : null;
              const isAnimatingElastic = activeSpring !== null;
              const isRaised = isSelected || isBeingDragged || isAnimatingElastic;
              if (isRaised !== renderRaisedPass) return null;

              const routed = routedWires[wire.id];
              if (!routed) return null;
              const { d } = routed;
              const colors = WIRE_COLOR_HEX[wire.color];
              const elasticTension = activeSpring ? activeSpring.tension : 0;
              const elasticLift = activeSpring ? activeSpring.lift : 0;
              const baseStrokeW = (wire.kind === 'jumper' ? 3.8 : 4.9) + expandT * 1.15;
              const rawStrokeW =
                baseStrokeW +
                elasticLift * 0.78 +
                (isSelected && !isAnimatingElastic ? 0.52 : 0);
              // Silicone cord necks very slightly (~0..7.5%) as physical drag tension increases
              const activeStrokeW = rawStrokeW * (1 - elasticTension * 0.075);
              const shadowDx = 2.5 + elasticLift * 2.8;
              const shadowDy = 4.8 + elasticLift * 4.8;
              const shadowOpacity = Math.max(0.42, 0.58 - elasticLift * 0.11);

              const startWireDragFromAnyPoint = (e: React.MouseEvent<SVGPathElement>) => {
                if (e.button !== 0 || wiringFrom) return;
                e.stopPropagation();
                if (e.shiftKey) {
                  toggleSelectedWireId(wire.id);
                  return;
                }
                if (!selectedWireIds.includes(wire.id)) {
                  setSelectedWireId(wire.id);
                }
                const pt = toSvgCoords(e.clientX, e.clientY);
                if (!pt) return;
                const grabScale = getPatchCordGrabScale(routed.sampledPoints, pt);
                const origDx = wire.controlOffset ? wire.controlOffset.dx : Math.round(routed.fanDx ?? 0);
                const origDy = wire.controlOffset ? wire.controlOffset.dy : Math.round(routed.fanDy ?? 0);
                liveWireDragRef.current = { wireId: wire.id, dx: origDx, dy: origDy, hasMoved: false };
                setDraggingWireMid({
                  wireId: wire.id,
                  startX: pt.x,
                  startY: pt.y,
                  origDx,
                  origDy,
                  grabScale,
                });
              };

              return (
                <g
                  key={wire.id}
                  data-wire-id={wire.id}
                  data-wire-selected={isSelected ? 'true' : 'false'}
                  data-wire-dragging={isBeingDragged ? 'true' : 'false'}
                  data-wire-settling={!isBeingDragged && isAnimatingElastic ? 'true' : 'false'}
                  data-wire-tension={elasticTension.toFixed(3)}
                >
                  {/* Soft Gaussian-feathered cast shadow onto board (elevates smoothly with spring lift) */}
                  <path
                    d={d}
                    fill="none"
                    stroke={`rgba(2, 5, 9, ${shadowOpacity.toFixed(2)})`}
                    strokeWidth={activeStrokeW + 1.8 + elasticLift * 0.9}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    transform={`translate(${shadowDx.toFixed(2)}, ${shadowDy.toFixed(2)})`}
                    filter="url(#dkt-cord-shadow)"
                    pointerEvents="none"
                  />
                  {/* Subtle diffused backlight ONLY when explicitly selected or actively dragged/settling */}
                  {isRaised && (
                    <path
                      d={d}
                      fill="none"
                      stroke="#EBF2F7"
                      strokeOpacity={0.34 + elasticLift * 0.16 + (isSelected ? 0.12 : 0)}
                      strokeWidth={activeStrokeW + 3.1 + elasticLift * 0.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      filter="url(#dkt-cord-shadow)"
                      pointerEvents="none"
                    />
                  )}
                  {/* Generous transparent hit target for effortless grab-anywhere & free-form bending */}
                  <path
                    d={d}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={18}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    pointerEvents={wiringFrom ? 'none' : 'stroke'}
                    className="cursor-grab active:cursor-grabbing"
                    onMouseDown={startWireDragFromAnyPoint}
                  />
                  {/* Layer 1: Deep underside cylindrical ambient occlusion */}
                  <path
                    d={d}
                    fill="none"
                    stroke={colors.bootDark}
                    strokeWidth={activeStrokeW + 1.25}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    transform="translate(0.35, 0.55)"
                    pointerEvents="none"
                  />
                  {/* Layer 2: Self-shaded cylindrical dark outer mantle */}
                  <path
                    d={d}
                    fill="none"
                    stroke={colors.dark}
                    strokeWidth={activeStrokeW + 0.85}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    pointerEvents="none"
                  />
                  {/* Layer 3: Matte-satin laboratory silicone jacket core */}
                  <path
                    d={d}
                    fill="none"
                    stroke={isRaised ? colors.highlight : colors.stroke}
                    strokeWidth={activeStrokeW * 0.84}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    transform="translate(-0.35, -0.45)"
                    pointerEvents={wiringFrom ? 'none' : 'stroke'}
                    className="cursor-grab active:cursor-grabbing"
                    onMouseDown={startWireDragFromAnyPoint}
                  />
                  {/* Layer 4a: Broad studio overhead cylindrical wrap highlight (brightens subtly under tension) */}
                  <path
                    d={d}
                    fill="none"
                    stroke={colors.sheen}
                    strokeOpacity={0.44 + elasticTension * 0.16}
                    strokeWidth={Math.max(1.35, activeStrokeW * 0.34)}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    transform="translate(-0.75, -0.9)"
                    pointerEvents="none"
                  />
                  {/* Layer 4b: Crisp secondary micro-specular silicone thread */}
                  <path
                    d={d}
                    fill="none"
                    stroke="#FFFFFF"
                    strokeOpacity={0.22 + elasticTension * 0.1}
                    strokeWidth={Math.max(0.55, activeStrokeW * 0.13)}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    transform="translate(-1.05, -1.25)"
                    pointerEvents="none"
                  />
                </g>
              );
            })
          )}
        </g>

        {/* ================= TERMINAL SOCKETS (ALWAYS CLICKABLE ON TOP OF CORDS) ================= */}
        {renderTerminalSockets()}

        {/* ================= PHOTOREALISTIC STACKABLE BANANA PLUGS WITH DIRECTIONAL RIBBED BOOTS ================= */}
        <g>
          {circuit.wires.map((wire) => {
            const fromG = getTerm(wire.from);
            const toG = getTerm(wire.to);
            const routed = routedWires[wire.id];
            if (!fromG || !toG || !routed) return null;
            const colors = WIRE_COLOR_HEX[wire.color];
            const plugGradId = `url(#dkt-plug-${wire.color})`;
            const isSelected = selectedWireIds.includes(wire.id) || selectedWireId === wire.id;
            const activeSpring = liveWireDrag && liveWireDrag.wireId === wire.id ? liveWireDrag : null;
            const bootTension = activeSpring ? activeSpring.tension : 0;
            const bootLift = activeSpring ? activeSpring.lift : 0;
            // Subtle axial strain-relief tug along exit axis while plug stays firmly seated in jack
            const bootPull = bootTension * 2.1 + bootLift * 0.45;
            const bootTipHalfH = bootRScale(bootTension);
            const bootR = (wire.kind === 'jumper' ? 4.5 : 5.4) + expandT * 0.72 + (isSelected ? 0.35 : 0);
            const { midX, midY } = routed;
            const fromAngle = computePlugTangentDeg(routed.sampledPoints, false, fromG, toG);
            const toAngle = computePlugTangentDeg(routed.sampledPoints, true, fromG, toG);

            function bootRScale(t: number): number {
              return 0.42 - t * 0.045;
            }

            const renderStackablePlug = (pxPlug: number, pyPlug: number, angleDeg: number) => {
              const collarLen = 12.0 + expandT * 1.4 + bootPull;
              return (
                <g pointerEvents="none" transform={`translate(${pxPlug.toFixed(1)}, ${pyPlug.toFixed(1)})`}>
                  <circle cx={1.8} cy={2.8} r={bootR + 0.9} fill="rgba(2, 5, 9, 0.56)" filter="url(#dkt-cord-shadow)" />

                  <g transform={`rotate(${angleDeg.toFixed(1)})`} filter="url(#dkt-shadow-soft)">
                    <path
                      d={`M 1.8 ${(-bootR * 0.64).toFixed(2)} L ${collarLen.toFixed(2)} ${(-bootR * bootTipHalfH).toFixed(2)} L ${collarLen.toFixed(2)} ${(bootR * bootTipHalfH).toFixed(2)} L 1.8 ${(bootR * 0.64).toFixed(2)} Z`}
                      fill={colors.bootDark}
                    />
                    <line
                      x1={2.4}
                      y1={-bootR * 0.28}
                      x2={(11.2 + expandT * 1.3 + bootPull * 0.9).toFixed(2)}
                      y2={-bootR * 0.18}
                      stroke={colors.sheen}
                      strokeOpacity={0.52 + bootTension * 0.15}
                      strokeWidth={0.95}
                      strokeLinecap="round"
                    />
                    {[5.4, 7.6, 9.8].map((rxBase, idx) => {
                      const rxPos = rxBase + bootPull * (0.25 + idx * 0.22);
                      return (
                        <g key={rxBase}>
                          <line
                            x1={rxPos}
                            y1={-bootR * 0.48}
                            x2={rxPos}
                            y2={bootR * 0.48}
                            stroke="rgba(4, 8, 12, 0.62)"
                            strokeWidth={0.9}
                          />
                          <line
                            x1={rxPos + 0.85}
                            y1={-bootR * 0.42}
                            x2={rxPos + 0.85}
                            y2={bootR * 0.42}
                            stroke="rgba(255, 255, 255, 0.14)"
                            strokeWidth={0.5}
                          />
                        </g>
                      );
                    })}
                  </g>

                  <circle cx={0.45} cy={0.75} r={bootR + 0.25} fill={colors.bootDark} />
                  <g transform="translate(-0.55, -0.85)">
                    <circle
                      cx={0}
                      cy={0}
                      r={bootR}
                      fill={plugGradId}
                      stroke="rgba(4, 7, 10, 0.42)"
                      strokeWidth={0.5}
                    />
                    <path
                      d={`M ${(-bootR * 0.68).toFixed(2)} ${(bootR * 0.62).toFixed(2)} A ${(bootR - 0.55).toFixed(2)} ${(bootR - 0.55).toFixed(2)} 0 0 1 ${(bootR * 0.68).toFixed(2)} ${(-bootR * 0.62).toFixed(2)}`}
                      fill="none"
                      stroke="rgba(255, 255, 255, 0.34)"
                      strokeWidth={0.8}
                      strokeLinecap="round"
                    />
                    <circle cx={0} cy={0} r={bootR * 0.48} fill="url(#dkt-steel-bezel)" />
                    <circle cx={0} cy={0} r={bootR * 0.26} fill="#080B0F" />
                  </g>
                </g>
              );
            };

            return (
              <g key={`boots-${wire.id}`}>
                {renderStackablePlug(fromG.x, fromG.y, fromAngle)}
                {renderStackablePlug(toG.x, toG.y, toAngle)}

                {/* Draggable Midpoint & Quick-Delete Handle when selected */}
                {isSelected && (
                  <g>
                    <circle
                      cx={midX}
                      cy={midY}
                      r={6.2}
                      fill="#F1F0EB"
                      stroke="#1D242C"
                      strokeWidth={1.35}
                      filter="url(#dkt-shadow-soft)"
                      className="cursor-move"
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        const pt = toSvgCoords(e.clientX, e.clientY);
                        if (!pt) return;
                        const origDx = wire.controlOffset ? wire.controlOffset.dx : Math.round(routed.fanDx ?? 0);
                        const origDy = wire.controlOffset ? wire.controlOffset.dy : Math.round(routed.fanDy ?? 0);
                        liveWireDragRef.current = { wireId: wire.id, dx: origDx, dy: origDy, hasMoved: false };
                        setDraggingWireMid({
                          wireId: wire.id,
                          startX: pt.x,
                          startY: pt.y,
                          origDx,
                          origDy,
                          grabScale: 1,
                        });
                      }}
                    />
                    <g
                      className="cursor-pointer"
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        removeWire(wire.id);
                      }}
                    >
                      <circle cx={midX + 19} cy={midY - 8} r={8.2} fill="#B83A32" stroke="#F1F0EB" strokeWidth={1.0} filter="url(#dkt-shadow-soft)" />
                      <text
                        x={midX + 19}
                        y={midY - 4.5}
                        textAnchor="middle"
                        fill="#F1F0EB"
                        fontSize={10.5}
                        fontWeight={700}
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        ×
                      </text>
                    </g>
                  </g>
                )}
              </g>
            );
          })}

          {/* Active Realistic Silicone Patch Cord Wiring Preview with Live Stackable Banana Plug */}
          {wiringFrom && pointerSvg && (() => {
            const fromG = getTerm(wiringFrom);
            if (!fromG) return null;
            const targetG = hoverTerminal && hoverTerminal !== wiringFrom ? getTerm(hoverTerminal) : null;
            const endPt = targetG ?? pointerSvg;
            if (!targetG && Math.hypot(endPt.x - fromG.x, endPt.y - fromG.y) < 6) {
              return null;
            }
            const { d, sampledPoints } = computeWirePath(fromG, endPt, 'patch-cord', 0, undefined, undefined, boardWidth);
            const colors = WIRE_COLOR_HEX[selectedWireColor];
            const plugGradId = `url(#dkt-plug-${selectedWireColor})`;
            const fromAng = computePlugTangentDeg(sampledPoints, false, fromG, endPt);
            const endAng = computePlugTangentDeg(sampledPoints, true, fromG, endPt);
            const prevR = 5.4 + expandT * 0.72;

            return (
              <g pointerEvents="none">
                <path
                  d={d}
                  fill="none"
                  stroke="rgba(3, 6, 10, 0.5)"
                  strokeWidth={6.6 + expandT * 0.65}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  transform="translate(4.2, 8.0)"
                  filter="url(#dkt-cord-shadow)"
                />
                <path
                  d={d}
                  fill="none"
                  stroke={targetG ? '#236842' : colors.dark}
                  strokeWidth={6.1 + expandT * 0.65}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={d}
                  fill="none"
                  stroke={targetG ? '#5BC487' : colors.stroke}
                  strokeWidth={4.4 + expandT * 0.55}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  transform="translate(-0.3, -0.4)"
                />
                <path
                  d={d}
                  fill="none"
                  stroke={targetG ? '#B6F2CE' : colors.sheen}
                  strokeOpacity={0.62}
                  strokeWidth={1.35 + expandT * 0.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  transform="translate(-0.85, -1.0)"
                />
                <g transform={`translate(${fromG.x.toFixed(1)}, ${fromG.y.toFixed(1)})`}>
                  <g transform={`rotate(${fromAng.toFixed(1)})`}>
                    <path d="M 2.0 -3.2 L 10.8 -2.2 L 10.8 2.2 L 2.0 3.2 Z" fill={colors.bootDark} />
                  </g>
                  <circle cx={0} cy={0} r={prevR} fill={plugGradId} filter="url(#dkt-shadow-soft)" />
                  <circle cx={0} cy={0} r={prevR * 0.45} fill="url(#dkt-steel-bezel)" />
                  <circle cx={0} cy={0} r={prevR * 0.22} fill="#0A0D11" />
                </g>
                <g transform={`translate(${endPt.x.toFixed(1)}, ${endPt.y.toFixed(1)})`}>
                  <g transform={`rotate(${endAng.toFixed(1)})`}>
                    <path d="M 2.0 -3.2 L 10.8 -2.2 L 10.8 2.2 L 2.0 3.2 Z" fill={colors.bootDark} />
                  </g>
                  <circle cx={0} cy={0} r={prevR} fill={plugGradId} filter="url(#dkt-shadow-soft)" />
                  <circle cx={0} cy={0} r={prevR * 0.45} fill={targetG ? '#8FE3B0' : 'url(#dkt-gold-ring)'} />
                  <circle cx={0} cy={0} r={prevR * 0.22} fill="#0A0D11" />
                </g>
              </g>
            );
          })()}
        </g>

        {/* ================= UNOBSTRUCTED OUTPUT LED PIN LABELS (ABOVE PIN HOLES & CORDS) ================= */}
        <g pointerEvents="none">
          {(() => {
            const ledLayout = topRow.leds;
            return Array.from({ length: 16 }).map((_, i) => {
              const row = Math.floor(i / 8);
              const col = i % 8;
              const x = getLedColX(col, ledLayout);
              const ledY = row === 0 ? ledLayout.row0LedY : ledLayout.row1LedY;
              const jackY = row === 0 ? ledLayout.row0JackY : ledLayout.row1JackY;
              const labelCenterY = (ledY + ledLayout.bezelR + (jackY - (7.5 + expandT))) / 2;
              const connectedName = getConnectedPinDisplayName(`LED:${i}`, circuit.wires, circuit.placedICs);
              const displayLabel = connectedName ?? `L${i}`;
              const visibleLabelLen = stripTildeText(displayLabel).length;
              const labelFontSize =
                (visibleLabelLen >= 7 ? 8.6 : visibleLabelLen >= 5 ? 9.6 : 10.6) + expandT * 0.8;
              const plateW = connectedName
                ? Math.min(58, Math.max(34, visibleLabelLen * (6.9 + expandT * 0.6) + 11))
                : 28 + expandT * 7;

              return (
                <g key={`led-lbl-${i}`} data-led-label-plate={i}>
                  <rect
                    x={x - plateW / 2}
                    y={labelCenterY - 8}
                    width={plateW}
                    height={16}
                    rx={2}
                    fill={connectedName ? '#13221B' : 'rgba(10,12,15,0.62)'}
                    stroke={connectedName ? '#6CA181' : 'rgba(218, 214, 204, 0.22)'}
                    strokeWidth={connectedName ? 1.05 : 0.8}
                  />
                  <SvgLogicText
                    x={x}
                    y={labelCenterY + 3.8}
                    text={displayLabel}
                    textAnchor="middle"
                    fill={connectedName ? '#8CE0AC' : '#EAE6DC'}
                    fontSize={labelFontSize}
                    fontWeight={700}
                    fontFamily="IBM Plex Mono, monospace"
                  />
                </g>
              );
            });
          })()}
        </g>

        {/* ================= MARQUEE DRAG SELECTION RECTANGLE OVERLAY ================= */}
        {marqueeBox && (
          <rect
            x={Math.min(marqueeBox.startX, marqueeBox.currX)}
            y={Math.min(marqueeBox.startY, marqueeBox.currY)}
            width={Math.abs(marqueeBox.currX - marqueeBox.startX)}
            height={Math.abs(marqueeBox.currY - marqueeBox.startY)}
            fill="rgba(126, 176, 209, 0.16)"
            stroke="#7EB0D1"
            strokeWidth={1.6}
            strokeDasharray="6 4"
            pointerEvents="none"
            data-testid="wire-marquee-rect"
          />
        )}

        {/* ================= FLOATING BATCH DELETE BAR WHEN WIRES ARE SELECTED ================= */}
        {selectedWireIds.length >= 1 && (
          <g
            role="button"
            aria-label={`Delete ${selectedWireIds.length} selected wire${selectedWireIds.length > 1 ? 's' : ''}`}
            data-testid="board-delete-selected-wires"
            className="cursor-pointer"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              removeWires(selectedWireIds);
            }}
          >
            <rect
              x={boardWidth / 2 - 195}
              y={14}
              width={390}
              height={28}
              rx={4}
              fill="#B83A32"
              stroke="#F1F0EB"
              strokeWidth={1.3}
            />
            <text
              x={boardWidth / 2}
              y={32}
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize={11.5}
              fontWeight={700}
              fontFamily="IBM Plex Mono, monospace"
            >
              DELETE {selectedWireIds.length} SELECTED WIRE{selectedWireIds.length > 1 ? 'S' : ''} (CLICK OR PRESS DEL)
            </text>
          </g>
        )}

        {/* ================= FLOATING DRAGGED / ANIMATING IC OVERLAY ================= */}
        {dragIC && (() => {
          const distToBin = Math.hypot(
            dragIC.currentX - topRow.dustbin.centerX,
            dragIC.currentY - topRow.dustbin.centerY
          );
          const proxT = Math.max(0, Math.min(1, (180 - distToBin) / 115));
          const proximityScale = Number((1.02 - proxT * 0.64).toFixed(3));
          const scale =
            dragIC.phase === 'deleting-drop'
              ? 0.12
              : dragIC.phase === 'deleting-close'
              ? 0.02
              : isDragOverBin
              ? 0.32
              : proximityScale;
          const opacity =
            dragIC.phase === 'deleting-close'
              ? 0
              : dragIC.phase === 'deleting-drop'
              ? 0.22
              : 0.96;
          const isAnimatedPhase = dragIC.phase !== 'dragging';
          const half = dragIC.pinCount / 2;
          const stepY = dragIC.pinStepY;
          const hw = dragIC.chipW / 2;
          const hh = dragIC.chipH / 2;

          return (
            <g
              pointerEvents="none"
              style={{
                transform: `translate(${dragIC.currentX}px, ${dragIC.currentY}px)`,
                transition: isAnimatedPhase
                  ? 'transform 310ms cubic-bezier(0.22, 1, 0.36, 1)'
                  : 'none',
              }}
            >
              <g
                style={{
                  transform: `scale(${scale})`,
                  transformOrigin: '0px 0px',
                  opacity,
                  transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease',
                }}
              >
                {Array.from({ length: half }).map((_, i) => {
                  const py = -hh + 11 + i * stepY;
                  return (
                    <g key={i}>
                      <rect x={-hw - 7} y={py - 2.3} width={9.5} height={4.6} rx={0.4} fill="url(#dkt-chrome-v)" />
                      <rect x={hw - 2.5} y={py - 2.3} width={9.5} height={4.6} rx={0.4} fill="url(#dkt-chrome-v)" />
                    </g>
                  );
                })}
                <g filter="url(#dkt-shadow-deep)">
                  <rect x={-hw + 2.2} y={-hh + 3.0} width={dragIC.chipW} height={dragIC.chipH} rx={2.4} fill="#080B0F" />
                  <rect
                    x={-hw}
                    y={-hh}
                    width={dragIC.chipW}
                    height={dragIC.chipH}
                    rx={2.4}
                    fill="url(#dkt-ic-top-grad)"
                    stroke={isDragOverBin || dragIC.phase.startsWith('deleting') ? '#DF5D55' : 'rgba(218, 228, 236, 0.55)'}
                    strokeWidth={1.3}
                  />
                  <line x1={-hw + 3} y1={-hh + 1.4} x2={hw - 3} y2={-hh + 1.4} stroke="rgba(255,255,255,0.2)" strokeWidth={0.9} />
                </g>
                <path d={`M -7 ${-hh} A 7 6.5 0 0 0 7 ${-hh}`} fill="#0E1116" />
                <circle cx={-hw + 8} cy={-hh + 10} r={2.3} fill="#0F1216" />
                <circle cx={-hw + 7.5} cy={-hh + 9.5} r={0.85} fill="rgba(218,226,234,0.52)" />
                <text
                  x={0}
                  y={0}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill="#E4EAF0"
                  fontSize={12.8}
                  fontWeight={600}
                  letterSpacing="0.05em"
                  fontFamily="IBM Plex Mono, monospace"
                  transform="rotate(-90)"
                >
                  {dragIC.silkscreen}
                </text>
              </g>
            </g>
          );
        })()}

      </svg>
    </div>
  );
};
