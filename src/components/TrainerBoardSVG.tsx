import React, { useEffect, useMemo, useRef, useState } from 'react';
import { canInsertIntoZif, getICDefinition } from '../ic-library';
import {
  formatDirectionTag,
  getConnectedPinDisplayName,
  getDisplayedZifPinInfo,
  getICPinTerminalId,
} from '../simulation/netlist';
import { useLabStore } from '../store/useLabStore';
import {
  ALL_ZIF_SOCKETS,
  BOARD_HEIGHT,
  BOARD_WIDTH,
  buildTerminalRegistry,
  computeWirePath,
  getSwitchX,
  getTopRowLayout,
  getZifLayout,
  polylineIntersectsRect,
  routeAllWires,
  TopRowLayout,
  WIRE_COLOR_HEX,
} from '../trainer/boardLayout';
import { LogicLevel, TerminalId, ZIFSocketId } from '../types/circuit';
import { SvgLogicText, stripTildeText } from './LogicLabel';

function levelBadgeColor(lvl: LogicLevel): string {
  if (lvl === 1) return '#587965';
  if (lvl === 0) return '#2B323A';
  if (lvl === 'X') return '#BD8B43';
  return '#47505A';
}

function ledFill(lvl: LogicLevel, powerOn: boolean): { fill: string; ring: string } {
  if (!powerOn) return { fill: '#22282E', ring: '#38414A' };
  if (lvl === 1) return { fill: '#66A37D', ring: '#86C49D' };
  if (lvl === 0) return { fill: '#242A30', ring: '#424B54' };
  if (lvl === 'X') return { fill: '#BD8B43', ring: '#DFAC62' };
  return { fill: '#363F48', ring: '#525C66' };
}

function pinDirectionColor(dir: string | null): string {
  if (dir === 'power-vcc') return '#FF857A';
  if (dir === 'power-gnd') return '#9CC2DF';
  if (dir === 'output' || dir === 'open-collector' || dir === 'bidirectional') return '#8CE0AC';
  return '#F7F6F2';
}

interface SevenSegSVGProps {
  x: number;
  y: number;
  label: string;
  segments: { a: boolean; b: boolean; c: boolean; d: boolean; e: boolean; f: boolean; g: boolean; dp: boolean };
  powerOn: boolean;
}

const SevenSegDigitSVG: React.FC<SevenSegSVGProps> = ({ x, y, label, segments, powerOn }) => {
  const onColor = '#D93829';
  const offColor = '#2E1E1E';
  const segColor = (on: boolean) => (powerOn && on ? onColor : offColor);

  return (
    <g transform={`translate(${x}, ${y})`}>
      <rect x={0} y={0} width={64} height={86} rx={3} fill="#181314" stroke="#47505A" strokeWidth={1.2} />
      <text x={6} y={13} fill="#C6CCD2" fontSize={11} fontWeight={700} fontFamily="IBM Plex Mono, monospace">
        {label}
      </text>
      {/* Segment a (top) */}
      <polygon points="18,14 46,14 42,19 22,19" fill={segColor(segments.a)} />
      {/* Segment b (top-right) */}
      <polygon points="48,16 52,20 49,40 45,43 43,39 45,20" fill={segColor(segments.b)} />
      {/* Segment c (bottom-right) */}
      <polygon points="45,45 49,48 46,68 42,72 40,67 42,48" fill={segColor(segments.c)} />
      {/* Segment d (bottom) */}
      <polygon points="14,69 40,69 43,74 11,74" fill={segColor(segments.d)} />
      {/* Segment e (bottom-left) */}
      <polygon points="13,45 17,48 14,67 10,71 8,67 11,48" fill={segColor(segments.e)} />
      {/* Segment f (top-left) */}
      <polygon points="16,16 20,20 18,39 14,43 11,40 14,20" fill={segColor(segments.f)} />
      {/* Segment g (middle) */}
      <polygon points="18,41 43,41 46,44 42,47 17,47 14,44" fill={segColor(segments.g)} />
      {/* Decimal point */}
      <circle cx={55} cy={72} r={3} fill={segColor(segments.dp)} />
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
  const [hoverWireId, setHoverWireId] = useState<string | null>(null);
  const [hoverDustbin, setHoverDustbin] = useState(false);
  const [hoverEmptySocket, setHoverEmptySocket] = useState<ZIFSocketId | null>(null);
  const [draggingWireMid, setDraggingWireMid] = useState<{
    wireId: string;
    startX: number;
    startY: number;
    origDx: number;
    origDy: number;
  } | null>(null);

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

  const routedWires = useMemo(
    () => routeAllWires(circuit.wires, terminalMap, boardWidth),
    [circuit.wires, terminalMap, boardWidth]
  );
  const routedWiresRef = useRef(routedWires);
  routedWiresRef.current = routedWires;

  const occupiedSockets = new Set<TerminalId>();
  for (const w of circuit.wires) {
    occupiedSockets.add(w.from);
    occupiedSockets.add(w.to);
  }

  // Interactive Trace-Focus Isolation: hovering a wire, hovering an occupied pin, or selecting wires
  // highlights that exact connection net and gently dims unrelated wires for instant readability.
  const focusedWireIds = useMemo(() => {
    const ids = new Set<string>();
    if (hoverWireId) {
      ids.add(hoverWireId);
      return ids;
    }
    if (hoverTerminal && !wiringFrom && !dragIC && !isMarqueeDragging) {
      for (const w of circuit.wires) {
        if (w.from === hoverTerminal || w.to === hoverTerminal) {
          ids.add(w.id);
        }
      }
      if (ids.size > 0) return ids;
    }
    for (const id of selectedWireIds) ids.add(id);
    if (selectedWireId) ids.add(selectedWireId);
    return ids;
  }, [
    hoverWireId,
    hoverTerminal,
    wiringFrom,
    dragIC,
    isMarqueeDragging,
    circuit.wires,
    selectedWireIds,
    selectedWireId,
  ]);

  const focusedTerminals = useMemo(() => {
    const terms = new Set<TerminalId>();
    if (wiringFrom) terms.add(wiringFrom);
    for (const w of circuit.wires) {
      if (focusedWireIds.has(w.id)) {
        terms.add(w.from);
        terms.add(w.to);
      }
    }
    return terms;
  }, [circuit.wires, focusedWireIds, wiringFrom]);

  const hasWireFocus = focusedWireIds.size > 0;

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

  // Window-level mouse move / mouse up listeners while dragging a patch cord from any point
  useEffect(() => {
    if (!draggingWireMid) return;

    const onWindowWireMove = (e: MouseEvent) => {
      const pt = toSvgCoords(e.clientX, e.clientY);
      if (!pt) return;
      const dx = draggingWireMid.origDx + (pt.x - draggingWireMid.startX);
      const dy = draggingWireMid.origDy + (pt.y - draggingWireMid.startY);
      updateWireOffset(draggingWireMid.wireId, Math.round(dx), Math.round(dy));
    };

    const onWindowWireUp = () => {
      setDraggingWireMid(null);
    };

    window.addEventListener('mousemove', onWindowWireMove);
    window.addEventListener('mouseup', onWindowWireUp);
    return () => {
      window.removeEventListener('mousemove', onWindowWireMove);
      window.removeEventListener('mouseup', onWindowWireUp);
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
        if (polylineIntersectsRect(routed.points, minX, minY, maxX, maxY)) {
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
    setHoverWireId(null);
    marqueeStartRef.current = { startX: pt.x, startY: pt.y };
    lastMarqueeHitsRef.current = [];
    setMarqueeBox({
      startX: pt.x,
      startY: pt.y,
      currX: pt.x,
      currY: pt.y,
    });
  };

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const pt = toSvgCoords(e.clientX, e.clientY);
    if (!pt) return;
    if (wiringFrom) {
      setPointerSvg(pt);
    }
  };

  const handleSvgMouseUp = () => {
    if (draggingWireMid) {
      setDraggingWireMid(null);
    }
  };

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
        ? `SOC-5 (${occupantDef?.pinCount}P MODE)`
        : 'SOC-5 (24-PIN)'
      : `SOC-${layout.index + 1} (${isShifted ? '14P MODE' : '16-PIN'})`;

    const cradleCenterX = layout.bodyX + layout.bodyW / 2;
    const cradleCenterY = layout.cradleTopY + layout.cradleH / 2;

    return (
      <g key={socketId} data-socket-id={socketId}>
        {/* Module Instrument Bezel */}
        <rect
          x={layout.baseX}
          y={layout.topY}
          width={layout.width}
          height={layout.height}
          rx={5}
          fill="#232A31"
          stroke={
            canInsertHere
              ? '#587965'
              : isIncompatible
              ? '#BD8B43'
              : isEmptyHover
              ? '#7EB0D1'
              : '#4A545E'
          }
          strokeWidth={canInsertHere || isIncompatible ? 2.2 : isEmptyHover ? 1.8 : 1.2}
        />

        {/* Module Header Label */}
        <text
          x={layout.baseX + 9}
          y={layout.topY + 18}
          fill="#F1F0EB"
          fontSize={12.2}
          fontWeight={700}
          fontFamily="IBM Plex Mono, monospace"
        >
          {titleText}
        </text>
        <text
          x={layout.baseX + layout.width - 9}
          y={layout.topY + 18}
          textAnchor="end"
          fill={occupant ? '#8CE0AC' : isEmptyHover ? '#9CD0F5' : '#9AA3AB'}
          fontSize={11.2}
          fontWeight={700}
          fontFamily="IBM Plex Mono, monospace"
        >
          {occupant ? `${occupant.partNumber} (${occupantDef?.pinCount}P)` : 'EMPTY'}
        </text>

        {/* Built-in Top +5V Label */}
        <text
          x={layout.vccX}
          y={layout.vccY + 21}
          textAnchor="middle"
          fill="#FF857A"
          stroke="#181C20"
          strokeWidth={2.5}
          paintOrder="stroke"
          fontSize={12}
          fontWeight={700}
          fontFamily="IBM Plex Mono, monospace"
        >
          +5V
        </text>

        {/* Clean DIP Socket Cradle */}
        <rect
          x={layout.bodyX}
          y={layout.cradleTopY}
          width={layout.bodyW}
          height={layout.cradleH}
          rx={3.5}
          fill={isEmptyHover ? '#3E6884' : '#375B73'}
          stroke={isEmptyHover ? '#7EB0D1' : '#181C20'}
          strokeWidth={isEmptyHover ? 1.6 : 1.4}
        />

        {/* Pin 1 Orientation Notch on Socket */}
        <path
          d={`M ${layout.bodyX + layout.bodyW / 2 - 11} ${layout.cradleTopY} A 11 11 0 0 0 ${layout.bodyX + layout.bodyW / 2 + 11} ${layout.cradleTopY}`}
          fill="#232A31"
        />

        {/* Socket Rows: High-Resolution Pin Numbers, Traces & IC Pin Names */}
        {Array.from({ length: layout.rows }).map((_, rowIdx) => {
          const y = layout.pinStartY + rowIdx * layout.pinStepY;
          const leftSocketPin = rowIdx + 1;
          const rightSocketPin = layout.maxPins - rowIdx;

          const leftInfo = getDisplayedZifPinInfo(socketId, leftSocketPin, circuit.placedICs);
          const rightInfo = getDisplayedZifPinInfo(socketId, rightSocketPin, circuit.placedICs);

          const leftIsNC = leftInfo.displayedPin === 'NC';
          const rightIsNC = rightInfo.displayedPin === 'NC';
          const numFontSize = is24 ? 11.0 : 12.2;
          const getPinNameSize = (name: string) => {
            const visibleLen = stripTildeText(name).length;
            if (visibleLen >= 5) return is24 ? 8.2 : 9.2;
            if (visibleLen === 4) return is24 ? 9.2 : 10.4;
            return is24 ? 10.2 : 11.4;
          };
          const plateHalfH = is24 ? 8.5 : 10;
          const plateH = plateHalfH * 2;
          const leftPlateW = layout.bodyX - layout.leftTermX - 11;
          const rightPlateW = layout.rightTermX - (layout.bodyX + layout.bodyW) - 11;

          return (
            <g key={rowIdx}>
              {/* Left & Right PCB Trace Lines */}
              <line
                x1={layout.leftTermX}
                y1={y}
                x2={layout.bodyX + 6}
                y2={y}
                stroke={leftIsNC ? '#3A424A' : '#64707A'}
                strokeWidth={1.4}
              />
              <line
                x1={layout.bodyX + layout.bodyW - 6}
                y1={y}
                x2={layout.rightTermX}
                y2={y}
                stroke={rightIsNC ? '#3A424A' : '#64707A'}
                strokeWidth={1.4}
              />

              {/* Socket Contact Slots */}
              <rect x={layout.bodyX + 6} y={y - 3} width={7} height={6} rx={1} fill="#16191D" />
              <rect x={layout.bodyX + layout.bodyW - 13} y={y - 3} width={7} height={6} rx={1} fill="#16191D" />

              {/* Left High-Contrast Label Plate */}
              <rect
                x={layout.leftTermX + 9}
                y={y - plateHalfH}
                width={leftPlateW}
                height={plateH}
                rx={2.5}
                fill="#171C21"
                stroke={leftIsNC ? '#2D343B' : '#3E4954'}
                strokeWidth={0.9}
              />
              {/* Left Pin Number */}
              <text
                x={layout.leftTermX + 12}
                y={y + 4.1}
                textAnchor="start"
                fill={leftIsNC ? '#687078' : '#FFFFFF'}
                fontSize={numFontSize}
                fontWeight={700}
                fontFamily="IBM Plex Mono, monospace"
              >
                {leftInfo.displayedPin}
              </text>
              {/* Left IC Pin Function Name */}
              {leftInfo.icPinName && !leftIsNC && (
                <SvgLogicText
                  x={layout.bodyX - 4.5}
                  y={y + 4.0}
                  text={leftInfo.icPinName}
                  textAnchor="end"
                  fill={pinDirectionColor(leftInfo.icPinDirection)}
                  fontSize={getPinNameSize(leftInfo.icPinName)}
                  fontWeight={700}
                  fontFamily="IBM Plex Mono, monospace"
                />
              )}

              {/* Right High-Contrast Label Plate */}
              <rect
                x={layout.bodyX + layout.bodyW + 2}
                y={y - plateHalfH}
                width={rightPlateW}
                height={plateH}
                rx={2.5}
                fill="#171C21"
                stroke={rightIsNC ? '#2D343B' : '#3E4954'}
                strokeWidth={0.9}
              />
              {/* Right IC Pin Function Name */}
              {rightInfo.icPinName && !rightIsNC && (
                <SvgLogicText
                  x={layout.bodyX + layout.bodyW + 5}
                  y={y + 4.0}
                  text={rightInfo.icPinName}
                  textAnchor="start"
                  fill={pinDirectionColor(rightInfo.icPinDirection)}
                  fontSize={getPinNameSize(rightInfo.icPinName)}
                  fontWeight={700}
                  fontFamily="IBM Plex Mono, monospace"
                />
              )}
              {/* Right Shifted/Standard Pin Number */}
              <text
                x={layout.rightTermX - 12}
                y={y + 4.1}
                textAnchor="end"
                fill={rightIsNC ? '#687078' : isShifted ? '#FFD479' : '#FFFFFF'}
                fontSize={numFontSize}
                fontWeight={700}
                fontFamily="IBM Plex Mono, monospace"
              >
                {rightInfo.displayedPin}
              </text>
            </g>
          );
        })}

        {/* Precision Hardware Dropbay Click-to-Insert Affordance inside Empty Sockets */}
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
            {/* Full-cradle transparent hit area */}
            <rect
              x={layout.bodyX}
              y={layout.cradleTopY}
              width={layout.bodyW}
              height={layout.cradleH}
              rx={3.5}
              fill="transparent"
            />
            {/* Subtle PCB Silkscreen Registration Guide Frame */}
            <rect
              x={layout.bodyX + 13}
              y={layout.cradleTopY + 17}
              width={layout.bodyW - 26}
              height={layout.cradleH - 32}
              rx={2.5}
              fill={isEmptyHover ? 'rgba(20, 31, 40, 0.45)' : 'rgba(17, 23, 29, 0.22)'}
              stroke={isEmptyHover ? '#8CE0AC' : '#5E85A0'}
              strokeOpacity={isEmptyHover ? 0.9 : 0.55}
              strokeWidth={1}
              strokeDasharray="3 3"
              pointerEvents="none"
            />
            {/* Corner Registration Brackets */}
            {(() => {
              const bx = layout.bodyX + 11;
              const by = cradleCenterY - 58;
              const bw = layout.bodyW - 22;
              const bh = 116;
              const cl = 8;
              const bracketColor = isEmptyHover ? '#8CE0AC' : '#82B5D8';
              return (
                <g pointerEvents="none">
                  {/* Main Machined Dropbay Card */}
                  <rect
                    x={bx}
                    y={by}
                    width={bw}
                    height={bh}
                    rx={4}
                    fill={isEmptyHover ? '#1F3140' : '#18212A'}
                    stroke={isEmptyHover ? '#8CE0AC' : '#4C728D'}
                    strokeWidth={isEmptyHover ? 1.5 : 1.1}
                  />
                  {/* Subtle Top Accent Rail */}
                  <rect
                    x={bx + 1}
                    y={by + 1}
                    width={bw - 2}
                    height={3.5}
                    rx={1.5}
                    fill={isEmptyHover ? '#6CA181' : '#4A708B'}
                  />
                  {/* Precision Corner L-Ticks */}
                  <path
                    d={`M ${bx - 2} ${by + cl} L ${bx - 2} ${by - 2} L ${bx + cl} ${by - 2}
                        M ${bx + bw - cl} ${by - 2} L ${bx + bw + 2} ${by - 2} L ${bx + bw + 2} ${by + cl}
                        M ${bx - 2} ${by + bh - cl} L ${bx - 2} ${by + bh + 2} L ${bx + cl} ${by + bh + 2}
                        M ${bx + bw - cl} ${by + bh + 2} L ${bx + bw + 2} ${by + bh + 2} L ${bx + bw + 2} ${by + bh - cl}`}
                    fill="none"
                    stroke={bracketColor}
                    strokeWidth={1.3}
                    strokeLinecap="square"
                  />
                </g>
              );
            })()}
            {/* Precision DIP Chip Emblem with Gold Pin-1 Dot & Plus */}
            <g pointerEvents="none" transform={`translate(${cradleCenterX}, ${cradleCenterY - 22})`}>
              {[-9, -3, 3, 9].map((ly, li) => (
                <g key={li}>
                  <rect x={-16} y={ly - 1.1} width={4.5} height={2.2} rx={0.4} fill={isEmptyHover ? '#E2ECF2' : '#9DB2C1'} />
                  <rect x={11.5} y={ly - 1.1} width={4.5} height={2.2} rx={0.4} fill={isEmptyHover ? '#E2ECF2' : '#9DB2C1'} />
                </g>
              ))}
              <rect
                x={-11.5}
                y={-15}
                width={23}
                height={30}
                rx={2.5}
                fill={isEmptyHover ? '#263E50' : '#1E2A35'}
                stroke={isEmptyHover ? '#8CE0AC' : '#7BAFD2'}
                strokeWidth={1.2}
              />
              <path d="M -3.5 -15 A 3.5 3.5 0 0 0 3.5 -15" fill="#18212A" />
              <circle cx={-7} cy={-10} r={1.4} fill="#D4AF6A" />
              <line x1={-4.5} y1={1.5} x2={4.5} y2={1.5} stroke={isEmptyHover ? '#8CE0AC' : '#F1F0EB'} strokeWidth={1.9} strokeLinecap="round" />
              <line x1={0} y1={-3} x2={0} y2={6} stroke={isEmptyHover ? '#8CE0AC' : '#F1F0EB'} strokeWidth={1.9} strokeLinecap="round" />
            </g>
            {/* Action Pill Plate */}
            <rect
              x={layout.bodyX + 16}
              y={cradleCenterY + 6}
              width={layout.bodyW - 32}
              height={22}
              rx={3}
              fill={isEmptyHover ? '#587965' : '#2A3B49'}
              stroke={isEmptyHover ? '#8CE0AC' : '#537A96'}
              strokeWidth={1}
              pointerEvents="none"
            />
            <text
              x={cradleCenterX}
              y={cradleCenterY + 20.5}
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize={9.4}
              fontWeight={700}
              fontFamily="IBM Plex Mono, monospace"
              pointerEvents="none"
            >
              + INSERT
            </text>
            <text
              x={cradleCenterX}
              y={cradleCenterY + 42}
              textAnchor="middle"
              fill={isEmptyHover ? '#D8F3E2' : '#9AB0C0'}
              fontSize={8.8}
              fontWeight={600}
              fontFamily="IBM Plex Mono, monospace"
              pointerEvents="none"
            >
              {is24 ? 'SOC-5 · 24P' : `SOC-${layout.index + 1} · 16P`}
            </text>
          </g>
        )}

        {/* Inserted DIP IC Package (Draggable to Dustbin or another compatible empty socket) */}
        {occupant && occupantDef && (
          <g
            role="button"
            aria-label={`Placed IC ${occupant.partNumber} in ${socketId} (drag to Dustbin to delete)`}
            data-placed-ic={occupant.partNumber}
            data-placed-socket={socketId}
            className="cursor-grab active:cursor-grabbing"
            opacity={isBeingDragged ? 0.22 : 1}
            onClick={() => setSelectedICInstanceId(occupant.instanceId)}
            onMouseDown={(e) => {
              if (e.button !== 0 || wiringFrom) return;
              e.stopPropagation();
              setSelectedICInstanceId(occupant.instanceId);
              const half = occupantDef.pinCount / 2;
              const chipTop = layout.pinStartY - 11;
              const chipHeight = (half - 1) * layout.pinStepY + 22;
              const originX = layout.bodyX + layout.bodyW / 2;
              const originY = chipTop + chipHeight / 2;
              const pt = toSvgCoords(e.clientX, e.clientY) ?? { x: originX, y: originY };
              const silkscreen =
                occupant.partNumber === '6116'
                  ? 'HM6116P-3 SRAM'
                  : occupantDef.family === 'CMOS'
                  ? `CD${occupant.partNumber}BE`
                  : `SN74LS${occupant.partNumber.replace(/^74/, '')}N`;

              setDragIC({
                instanceId: occupant.instanceId,
                partNumber: occupant.partNumber,
                silkscreen,
                pinCount: occupantDef.pinCount,
                pinStepY: layout.pinStepY,
                originSocketId: socketId,
                originX,
                originY,
                currentX: pt.x,
                currentY: pt.y,
                chipW: layout.bodyW - 24,
                chipH: chipHeight,
                phase: 'dragging',
              });
            }}
          >
            {(() => {
              const half = occupantDef.pinCount / 2;
              const chipTop = layout.pinStartY - 11;
              const chipHeight = (half - 1) * layout.pinStepY + 22;
              const isSelected = selectedICInstanceId === occupant.instanceId;
              const icRt = simulation.icStates[occupant.instanceId];
              return (
                <>
                  {/* DIP Silver Metallic Leads */}
                  {Array.from({ length: half }).map((_, i) => {
                    const py = layout.pinStartY + i * layout.pinStepY;
                    return (
                      <g key={i}>
                        <rect x={layout.bodyX + 5} y={py - 2.5} width={10} height={5} fill="#CFD3D7" />
                        <rect x={layout.bodyX + layout.bodyW - 15} y={py - 2.5} width={10} height={5} fill="#CFD3D7" />
                      </g>
                    );
                  })}
                  {/* Matte Epoxy IC Body */}
                  <rect
                    x={layout.bodyX + 12}
                    y={chipTop}
                    width={layout.bodyW - 24}
                    height={chipHeight}
                    rx={2.5}
                    fill="#181B1F"
                    stroke={isSelected ? '#6CA181' : icRt?.powered ? '#587965' : '#525C66'}
                    strokeWidth={isSelected ? 2.2 : 1.4}
                  />
                  {/* Notch & Pin 1 Dot */}
                  <path
                    d={`M ${layout.bodyX + layout.bodyW / 2 - 7} ${chipTop} A 7 7 0 0 0 ${layout.bodyX + layout.bodyW / 2 + 7} ${chipTop}`}
                    fill="#2D333B"
                  />
                  <circle cx={layout.bodyX + 21} cy={chipTop + 10} r={2.6} fill="#C6C9CD" />

                  {/* Vertical IC Silkscreen Marking */}
                  <text
                    x={layout.bodyX + layout.bodyW / 2}
                    y={chipTop + chipHeight / 2}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fill="#FFFFFF"
                    fontSize={13.5}
                    fontWeight={700}
                    fontFamily="IBM Plex Mono, monospace"
                    transform={`rotate(-90, ${layout.bodyX + layout.bodyW / 2}, ${chipTop + chipHeight / 2})`}
                  >
                    {occupant.partNumber === '6116'
                      ? 'HM6116P-3 SRAM'
                      : occupantDef.family === 'CMOS'
                      ? `CD${occupant.partNumber}BE`
                      : `SN74LS${occupant.partNumber.replace(/^74/, '')}N`}
                  </text>
                </>
              );
            })()}
          </g>
        )}

        {/* Built-in Bottom GND Label */}
        <text
          x={layout.gndX}
          y={layout.gndY - 12}
          textAnchor="middle"
          fill="#E4E3DC"
          stroke="#181C20"
          strokeWidth={2.5}
          paintOrder="stroke"
          fontSize={12}
          fontWeight={700}
          fontFamily="IBM Plex Mono, monospace"
        >
          GND
        </text>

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
              rx={3.5}
              fill={canInsertHere ? 'rgba(88,121,101,0.34)' : 'rgba(189,139,67,0.24)'}
            />
            <text
              x={layout.bodyX + layout.bodyW / 2}
              y={layout.cradleTopY + layout.cradleH / 2}
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize={11.5}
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

  // Helper to get human-friendly pin label when hovering terminals
  const getTerminalTooltip = (termId: TerminalId): string => {
    const geom = getTerm(termId);
    const base = geom?.label ?? termId;
    const lvl = simulation.terminalStates[termId] ?? 'Z';

    if (geom?.group === 'zif' && geom.socketId && geom.socketPin) {
      const info = getDisplayedZifPinInfo(geom.socketId, geom.socketPin, circuit.placedICs);
      if (info.partNumber) {
        if (info.displayedPin === 'NC') {
          return `${geom.socketId} · Unused Slot (NC on ${info.partNumber})`;
        }
        const dirTag = formatDirectionTag(info.icPinDirection);
        return `${geom.socketId} Pin ${info.displayedPin} · ${info.partNumber} (${info.icPinName} ${dirTag}) [${lvl}]`;
      }
    }

    if (geom?.group === 'switch' || geom?.group === 'led') {
      const connectedName = getConnectedPinDisplayName(termId, circuit.wires, circuit.placedICs);
      if (connectedName) {
        return `${base} → ${connectedName} [${lvl}]`;
      }
    }

    for (const ic of circuit.placedICs) {
      const def = getICDefinition(ic.partNumber);
      if (!def) continue;
      for (const pin of def.pins) {
        if (getICPinTerminalId(ic, pin.pin) === termId) {
          const dirTag = formatDirectionTag(pin.direction);
          return `${base} · ${ic.partNumber} Pin ${pin.pin} (${pin.name} ${dirTag}) [${lvl}]`;
        }
      }
    }
    return `${base} [${lvl}]`;
  };

  // Compact endpoint name for floating wire-trace and live wiring callouts
  const getShortTerminalLabel = (termId: TerminalId): string => {
    const geom = getTerm(termId);
    if (termId.startsWith('PWR:+5V:')) {
      const idx = Number(termId.split(':')[2]);
      return `SOC-${idx + 1} +5V`;
    }
    if (termId.startsWith('PWR:GND:')) {
      const idx = Number(termId.split(':')[2]);
      return `SOC-${idx + 1} GND`;
    }
    if (geom?.group === 'zif' && geom.socketId && geom.socketPin) {
      const prettySock = geom.socketId.replace('ZIF', 'SOC-');
      const info = getDisplayedZifPinInfo(geom.socketId, geom.socketPin, circuit.placedICs);
      if (info.icPinName && info.displayedPin !== 'NC') {
        return `${prettySock} P${info.displayedPin} (${info.icPinName})`;
      }
      return `${prettySock} P${info.displayedPin}`;
    }
    if (termId.startsWith('SW:')) return `SW${termId.slice(3)}`;
    if (termId.startsWith('LED:')) return `L${termId.slice(4)}`;
    return geom?.label ?? termId;
  };

  const renderTerminalSockets = () => {
    return terminalList.map((term) => {
      const isSource = wiringFrom === term.id;
      const isSnapTarget = Boolean(wiringFrom && wiringFrom !== term.id && hoverTerminal === term.id);
      const isHovered = hoverTerminal === term.id;
      const isFocusedEndpoint = focusedTerminals.has(term.id);
      const isOccupied = occupiedSockets.has(term.id);
      const lvl = simulation.terminalStates[term.id] ?? 'Z';

      const ringColor =
        term.id.startsWith('PWR:+5V')
          ? '#D13B31'
          : term.id.startsWith('PWR:GND')
          ? '#181C20'
          : isSource
          ? '#F6CA5E'
          : isSnapTarget
          ? '#7AD09F'
          : isHovered || isFocusedEndpoint
          ? '#7EB0D1'
          : term.group === 'zif'
          ? '#D4A72C'
          : wiringFrom
          ? '#6F8FA4'
          : '#8D949B';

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
            startOrCompleteWiring(term.id);
          }}
        >
          {/* Crisp focus / snap halo around source, target, or trace-highlighted terminals */}
          {(isSource || isSnapTarget || isFocusedEndpoint) && (
            <circle
              cx={term.x}
              cy={term.y}
              r={term.radius + 4.2}
              fill="none"
              stroke={isSource ? '#F6CA5E' : isSnapTarget ? '#7AD09F' : '#FFFFFF'}
              strokeOpacity={isSource || isSnapTarget ? 0.95 : 0.8}
              strokeWidth={isSource || isSnapTarget ? 2.1 : 1.5}
              pointerEvents="none"
            />
          )}
          {/* Outer colored collar */}
          <circle
            cx={term.x}
            cy={term.y}
            r={term.radius + (isHovered || isSource || isSnapTarget ? 1.4 : 0)}
            fill={ringColor}
            stroke={term.id.startsWith('PWR:GND') || term.id.startsWith('PWR:+5V') ? '#E5E5E1' : '#16191D'}
            strokeWidth={term.id.startsWith('PWR:') ? 1.3 : 1}
          />
          {/* Metallic rim */}
          <circle
            cx={term.x}
            cy={term.y}
            r={term.radius - 2.3}
            fill={term.id.startsWith('PWR:GND') ? '#384048' : '#D5D7DA'}
          />
          {/* Socket bore */}
          <circle
            cx={term.x}
            cy={term.y}
            r={term.radius - 4.0}
            fill={isOccupied ? '#456A83' : '#111417'}
          />
          {/* Subtle logic probe dot on hover */}
          {isHovered && circuit.powerOn && (
            <circle cx={term.x} cy={term.y} r={2.3} fill={levelBadgeColor(lvl)} pointerEvents="none" />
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
    const chipTop = layout.pinStartY - 11;
    const chipHeight = (half - 1) * layout.pinStepY + 22;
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
      pinStepY: layout.pinStepY,
      originSocketId: targetIC.placement.socketId,
      originX,
      originY,
      currentX: originX,
      currentY: originY,
      chipW: layout.bodyW - 24,
      chipH: chipHeight,
      phase: 'deleting-drop',
    });
  };

  const clkOx = topRow.clock.x - 238 + topRow.clock.offsetX;
  const dispOx = topRow.display.x - 540 + topRow.display.offsetX;
  const binOx = topRow.dustbin.centerX - 1310;

  return (
    <div className="relative w-full h-full bg-[#20252B] rounded-md border border-[#303840] p-1 select-none flex items-center justify-center shadow-[0_8px_24px_rgba(0,0,0,0.14)] dark:shadow-none">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${boardWidth} ${BOARD_HEIGHT}`}
        preserveAspectRatio="xMidYMid meet"
        shapeRendering="geometricPrecision"
        textRendering="geometricPrecision"
        className="w-full h-full block"
        onMouseDown={handleSvgMouseDown}
        onMouseMove={handleSvgMouseMove}
        onMouseUp={handleSvgMouseUp}
        onContextMenu={handleSvgContextMenu}
        data-testid="trainer-board-svg"
      >
        {/* Main Digital Trainer Chassis */}
        <rect x={4} y={4} width={boardWidth - 8} height={BOARD_HEIGHT - 8} rx={8} fill="#20252B" stroke="#47505A" strokeWidth={1.5} />
        <rect x={16} y={16} width={boardWidth - 32} height={BOARD_HEIGHT - 32} rx={5} fill="#303840" stroke="#47505A" strokeWidth={1} />

        {/* Model Plate */}
        <text x={32} y={37} fill="#F1F0EB" fontSize={14.5} fontWeight={700} fontFamily="IBM Plex Mono, monospace">
          LOGICBENCH DIGITAL ELECTRONICS TRAINER
        </text>
        <text x={boardWidth - 32} y={37} textAnchor="end" fill="#B5BDC4" fontSize={11.2} fontWeight={600} fontFamily="IBM Plex Mono, monospace">
          CLICK EMPTY SOCKET TO INSERT IC · DRAG ACROSS WIRES TO SELECT · DRAG IC TO DUSTBIN
        </text>

        {/* ================= A. MAIN POWER SECTION ================= */}
        <g>
          <rect x={topRow.power.x} y={topRow.power.y} width={topRow.power.width} height={topRow.power.height} rx={4} fill="#252B32" stroke="#47505A" strokeWidth={1} />
          <g transform={`translate(${topRow.power.offsetX}, 0)`}>
          <text x={44} y={66} fill="#F1F0EB" fontSize={12.5} fontWeight={700} fontFamily="IBM Plex Mono, monospace">
            POWER SUPPLY
          </text>

          {/* Rocker Power Switch */}
          <g
            role="button"
            aria-label={circuit.powerOn ? 'Main Power Switch ON' : 'Main Power Switch OFF'}
            className="cursor-pointer"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={togglePower}
          >
            <rect x={44} y={78} width={64} height={42} rx={3} fill="#181C20" stroke="#5A636D" strokeWidth={1.2} />
            <rect
              x={50}
              y={circuit.powerOn ? 83 : 99}
              width={52}
              height={16}
              rx={2}
              fill={circuit.powerOn ? '#D13B31' : '#47505A'}
            />
            <text x={76} y={136} textAnchor="middle" fill="#F1F0EB" fontSize={12} fontWeight={700} fontFamily="IBM Plex Mono, monospace">
              {circuit.powerOn ? 'PWR: ON' : 'PWR: OFF'}
            </text>
          </g>

          {/* Pilot Power LED */}
          <circle
            cx={134}
            cy={99}
            r={9}
            fill={circuit.powerOn ? '#66A37D' : '#22282E'}
            stroke={circuit.powerOn ? '#95CBA8' : '#47505A'}
            strokeWidth={1.5}
          />
          <text x={148} y={104} fill="#F1F0EB" fontSize={12} fontWeight={700} fontFamily="IBM Plex Mono, monospace">
            +5V DC
          </text>

          {/* Integrated Socket Power Reference Note */}
          <rect x={40} y={148} width={178} height={58} rx={3} fill="#1B2026" stroke="#39434D" strokeWidth={1} />
          <circle cx={52} cy={165} r={5} fill="#D13B31" stroke="#E5E5E1" strokeWidth={1} />
          <text x={62} y={169} fill="#F1F0EB" fontSize={10.4} fontWeight={600} fontFamily="IBM Plex Mono, monospace">
            +5V: Top of each Soc
          </text>
          <circle cx={52} cy={189} r={5} fill="#181C20" stroke="#E5E5E1" strokeWidth={1} />
          <text x={62} y={193} fill="#D6D5CE" fontSize={10.4} fontWeight={600} fontFamily="IBM Plex Mono, monospace">
            GND: Bot of each Soc
          </text>
          </g>
        </g>

        {/* ================= D & E. CLOCK & PULSE GENERATORS ================= */}
        <g>
          <rect x={topRow.clock.x} y={topRow.clock.y} width={topRow.clock.width} height={topRow.clock.height} rx={4} fill="#252B32" stroke="#47505A" strokeWidth={1} />
          <g transform={`translate(${clkOx}, 0)`}>
          <text x={250} y={66} fill="#F1F0EB" fontSize={12.5} fontWeight={700} fontFamily="IBM Plex Mono, monospace">
            CLOCK &amp; PULSE GENERATOR
          </text>

          {/* Clock Mode Buttons */}
          {(['manual', 'single-step', 'auto'] as const).map((m, idx) => {
            const active = circuit.clock.mode === m;
            const bx = 250 + idx * 62;
            return (
              <g
                key={m}
                className="cursor-pointer"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={() => setClockMode(m)}
              >
                <rect
                  x={bx}
                  y={74}
                  width={58}
                  height={21}
                  rx={2.5}
                  fill={active ? '#456A83' : '#1B2026'}
                  stroke={active ? '#7EB0D1' : '#47505A'}
                  strokeWidth={1}
                />
                <text
                  x={bx + 29}
                  y={88}
                  textAnchor="middle"
                  fill="#F1F0EB"
                  fontSize={10.4}
                  fontWeight={700}
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {m === 'manual' ? 'MANUAL' : m === 'single-step' ? 'STEP' : 'AUTO'}
                </text>
              </g>
            );
          })}

          {/* Clock Action Button */}
          {circuit.clock.mode === 'manual' && (
            <g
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
              <rect x={250} y={102} width={110} height={32} rx={3} fill="#36404A" stroke="#747C82" strokeWidth={1.2} />
              <circle cx={266} cy={118} r={6.5} fill={circuit.clock.level === 1 && circuit.powerOn ? '#DF5D55' : '#7B2B26'} />
              <text x={315} y={122} textAnchor="middle" fill="#F1F0EB" fontSize={10.8} fontWeight={700} fontFamily="IBM Plex Mono, monospace">
                HOLD PULSE
              </text>
            </g>
          )}
          {circuit.clock.mode === 'single-step' && (
            <g
              className="cursor-pointer"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={triggerSingleStepClock}
            >
              <rect x={250} y={102} width={110} height={32} rx={3} fill="#36404A" stroke="#747C82" strokeWidth={1.2} />
              <text x={305} y={122} textAnchor="middle" fill="#F1F0EB" fontSize={11} fontWeight={700} fontFamily="IBM Plex Mono, monospace">
                STEP ({circuit.clock.level}→{circuit.clock.level === 1 ? 0 : 1})
              </text>
            </g>
          )}
          {circuit.clock.mode === 'auto' && (
            <g
              className="cursor-pointer"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={toggleAutoClock}
            >
              <rect
                x={250}
                y={102}
                width={110}
                height={32}
                rx={3}
                fill={circuit.clock.autoRunning ? '#587965' : '#36404A'}
                stroke="#747C82"
                strokeWidth={1.2}
              />
              <text x={305} y={122} textAnchor="middle" fill="#F1F0EB" fontSize={11} fontWeight={700} fontFamily="IBM Plex Mono, monospace">
                {circuit.clock.autoRunning ? 'STOP AUTO' : 'START AUTO'}
              </text>
            </g>
          )}

          {/* Clock LED + Telemetry */}
          <circle
            cx={377}
            cy={118}
            r={6.5}
            fill={circuit.powerOn && circuit.clock.level === 1 ? '#66A37D' : '#1E2329'}
            stroke="#5A636D"
            strokeWidth={1}
          />
          <text x={390} y={114} fill="#F1F0EB" fontSize={11} fontWeight={700} fontFamily="IBM Plex Mono, monospace">
            {circuit.clock.frequencyHz.toFixed(1)}Hz
          </text>
          <text x={390} y={128} fill="#B5BDC4" fontSize={10.2} fontWeight={600} fontFamily="IBM Plex Mono, monospace">
            {circuit.clock.dutyCyclePercent}%
          </text>

          <text x={468} y={91} textAnchor="middle" fill="#F1F0EB" fontSize={11.5} fontWeight={700} fontFamily="IBM Plex Mono, monospace">CLK</text>
          <SvgLogicText x={506} y={91} text="~CLK" textAnchor="middle" fill="#F1F0EB" fontSize={11.5} fontWeight={700} fontFamily="IBM Plex Mono, monospace" />

          {/* Divider */}
          <line x1={250} y1={144} x2={516} y2={144} stroke="#3A424B" strokeWidth={1} />

          {/* Pulse Generator */}
          <text x={250} y={162} fill="#E4E3DC" fontSize={11} fontWeight={700} fontFamily="IBM Plex Mono, monospace">
            AUX PULSE GEN
          </text>
          <g
            className="cursor-pointer"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={togglePulseGenerator}
          >
            <rect
              x={250}
              y={170}
              width={102}
              height={30}
              rx={3}
              fill={circuit.pulse.running ? '#456A83' : '#1B2026'}
              stroke="#5A636D"
              strokeWidth={1}
            />
            <text x={301} y={189} textAnchor="middle" fill="#F1F0EB" fontSize={10.6} fontWeight={700} fontFamily="IBM Plex Mono, monospace">
              {circuit.pulse.running ? 'STOP PULSE' : 'START PULSE'}
            </text>
          </g>
          <circle
            cx={368}
            cy={186}
            r={6.5}
            fill={circuit.powerOn && circuit.pulse.level === 1 ? '#66A37D' : '#1E2329'}
            stroke="#5A636D"
            strokeWidth={1}
          />
          <text x={382} y={183} fill="#F1F0EB" fontSize={11} fontWeight={700} fontFamily="IBM Plex Mono, monospace">
            {circuit.pulse.frequencyHz.toFixed(1)}Hz
          </text>
          <text x={382} y={197} fill="#B5BDC4" fontSize={10.2} fontWeight={600} fontFamily="IBM Plex Mono, monospace">
            {circuit.pulse.dutyCyclePercent}%
          </text>
          <text x={487} y={169} textAnchor="middle" fill="#F1F0EB" fontSize={11.5} fontWeight={700} fontFamily="IBM Plex Mono, monospace">
            PULSE
          </text>
          </g>
        </g>

        {/* ================= F. SINGLE ONBOARD SEVEN-SEGMENT DISPLAY (LTS542) ================= */}
        <g>
          <rect x={topRow.display.x} y={topRow.display.y} width={topRow.display.width} height={topRow.display.height} rx={4} fill="#252B32" stroke="#47505A" strokeWidth={1} />
          <g transform={`translate(${dispOx}, 0)`}>
          <text x={551} y={65} fill="#F1F0EB" fontSize={12} fontWeight={700} fontFamily="IBM Plex Mono, monospace">
            7-SEG DISPLAY (LTS542)
          </text>

          <SevenSegDigitSVG
            x={616}
            y={70}
            label="D1"
            segments={simulation.displays.DISP1.segments}
            powerOn={circuit.powerOn}
          />

          {/* Single Display Segment Pin Labels (generous 38px horizontal spacing) */}
          {(['a', 'b', 'c', 'd', 'e'] as const).map((seg, i) => (
            <text
              key={seg}
              x={572 + i * 38}
              y={186}
              textAnchor="middle"
              fill="#F1F0EB"
              fontSize={12}
              fontWeight={700}
              fontFamily="IBM Plex Mono, monospace"
            >
              {seg}
            </text>
          ))}
          {(['f', 'g', 'dp', 'CA'] as const).map((seg, i) => (
            <text
              key={seg}
              x={591 + i * 38}
              y={216}
              textAnchor="middle"
              fill={seg === 'CA' ? '#FF857A' : '#F1F0EB'}
              fontSize={12}
              fontWeight={700}
              fontFamily="IBM Plex Mono, monospace"
            >
              {seg}
            </text>
          ))}
          </g>
        </g>

        {/* ================= C. EXPANDED & OPTIMIZED 16 DIGITAL OUTPUT LEDS ================= */}
        <g>
          <rect x={topRow.leds.x} y={topRow.leds.y} width={topRow.leds.width} height={topRow.leds.height} rx={4} fill="#252B32" stroke="#47505A" strokeWidth={1} />
          <text x={topRow.leds.x + 14} y={64} fill="#F1F0EB" fontSize={12.5} fontWeight={700} fontFamily="IBM Plex Mono, monospace">
            DIGITAL OUTPUT INDICATORS (L0 – L15)
          </text>

          {(() => {
            const ledLayout = topRow.leds;
            return Array.from({ length: 16 }).map((_, i) => {
              const row = Math.floor(i / 8);
              const col = i % 8;
              const x = ledLayout.colStartX + col * ledLayout.colStepX;
              const ledY = row === 0 ? 81 : 156;
              const lvl = simulation.ledStates[i] ?? 'Z';
              const colors = ledFill(lvl, circuit.powerOn);
              const connectedName = getConnectedPinDisplayName(`LED:${i}`, circuit.wires, circuit.placedICs);

              return (
                <g
                  key={i}
                  data-led-index={i}
                  data-led-state={circuit.powerOn ? String(lvl) : 'OFF'}
                  data-led-label={connectedName ?? `L${i}`}
                >
                  <circle cx={x} cy={ledY} r={10} fill="#181C20" stroke="#47505A" strokeWidth={1.1} />
                  <circle cx={x} cy={ledY} r={7.3} fill={colors.fill} stroke={colors.ring} strokeWidth={1.2} />
                  <text
                    x={x}
                    y={ledY + 3.8}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize={10.5}
                    fontWeight={700}
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {circuit.powerOn ? String(lvl) : ''}
                  </text>
                </g>
              );
            });
          })()}
        </g>

        {/* ================= I. INTERACTIVE IC DUSTBIN DISPOSAL MODULE (x=1252, w=116) ================= */}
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
            rx={4}
            fill={isBinOpen ? '#332424' : '#252B32'}
            stroke={isBinOpen ? '#DF5D55' : hoverDustbin ? '#8D959C' : '#47505A'}
            strokeWidth={isBinOpen ? 2 : 1.2}
          />
          <text
            x={topRow.dustbin.centerX}
            y={66}
            textAnchor="middle"
            fill={isBinOpen ? '#FF857A' : '#F1F0EB'}
            fontSize={12}
            fontWeight={700}
            fontFamily="IBM Plex Mono, monospace"
          >
            IC DUSTBIN
          </text>

          {/* Animated Dustbin Vector Graphic */}
          <g transform={`translate(${binOx}, 0)`}>
          <g
            style={{
              transformBox: 'fill-box',
              transformOrigin: 'center center',
              transform: isBinZoomed ? 'scale(1.18)' : 'scale(1)',
              transition: 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            {/* Dustbin Lid + Handle */}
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
              <path
                d="M 1299 110 L 1299 100 Q 1299 97 1302 97 L 1318 97 Q 1321 97 1321 100 L 1321 110"
                fill="none"
                stroke={isBinOpen ? '#FF9A92' : '#F1F0EB'}
                strokeWidth={4.2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <line
                x1={1280}
                y1={111}
                x2={1340}
                y2={111}
                stroke={isBinOpen ? '#FF9A92' : '#F1F0EB'}
                strokeWidth={5.2}
                strokeLinecap="round"
              />
            </g>

            {/* Tapered Dustbin Bucket Body */}
            <path
              d="M 1287 118 L 1291 174 Q 1291.5 180 1297 180 L 1323 180 Q 1328.5 180 1329 174 L 1333 118"
              fill="#181C20"
              stroke={isBinOpen ? '#FF857A' : '#F1F0EB'}
              strokeWidth={4.4}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
          </g>

          <text
            x={topRow.dustbin.centerX}
            y={209}
            textAnchor="middle"
            fill={isBinOpen ? '#FF9A92' : '#B5BDC4'}
            fontSize={isBinOpen ? 9.4 : 10.2}
            fontWeight={700}
            fontFamily="IBM Plex Mono, monospace"
          >
            {isBinOpen ? 'RELEASE TO DELETE' : 'DRAG IC HERE'}
          </text>
        </g>

        {/* ================= H. 5 ZIF IC SOCKETS (4 × 16-PIN + 1 × 24-PIN) ================= */}
        {ALL_ZIF_SOCKETS.map((sockId) => renderZifSocket(sockId))}

        {/* ================= B. 16 DIGITAL INPUT SWITCHES ================= */}
        <g>
          <rect x={32} y={660} width={boardWidth - 64} height={168} rx={4} fill="#252B32" stroke="#47505A" strokeWidth={1} />
          <text x={44} y={677} fill="#F1F0EB" fontSize={12.5} fontWeight={700} fontFamily="IBM Plex Mono, monospace">
            DIGITAL INPUT SWITCHES (SW0 – SW15)
          </text>

          {Array.from({ length: 16 }).map((_, i) => {
            const x = getSwitchX(i, boardWidth);
            const val = circuit.switches[i] ?? 0;
            const isHigh = val === 1;
            const connectedName = getConnectedPinDisplayName(`SW:${i}`, circuit.wires, circuit.placedICs);
            const displayLabel = connectedName ?? `SW${i}`;
            const visibleLabelLen = stripTildeText(displayLabel).length;
            const labelFontSize = visibleLabelLen >= 7 ? 10.2 : visibleLabelLen >= 5 ? 11.2 : 12;

            return (
              <g key={i} data-switch-index={i} data-switch-label={displayLabel}>
                {/* State indicator */}
                <text
                  x={x}
                  y={723}
                  textAnchor="middle"
                  fill={isHigh && circuit.powerOn ? '#86C49D' : '#B5BDC4'}
                  fontSize={11.5}
                  fontWeight={700}
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {isHigh ? '1 (HI)' : '0 (LO)'}
                </text>
                {/* Physical toggle switch */}
                <g
                  role="switch"
                  aria-checked={isHigh}
                  aria-label={connectedName ? `Input Switch SW${i} (${connectedName})` : `Input Switch SW${i}`}
                  className="cursor-pointer"
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={() => toggleSwitch(i)}
                >
                  <rect x={x - 14} y={731} width={28} height={54} rx={3} fill="#181C20" stroke="#5A636D" strokeWidth={1.2} />
                  <circle cx={x} cy={758} r={7} fill="#47505A" />
                  {/* Lever arm */}
                  <rect
                    x={x - 5}
                    y={isHigh ? 735 : 757}
                    width={10}
                    height={24}
                    rx={3}
                    fill={isHigh ? '#D6D5CE' : '#8D949B'}
                    stroke="#20252B"
                    strokeWidth={1}
                  />
                </g>
                {/* Switch Pin Name Plate (replaces SWi with connected IC pin name when wired) */}
                {connectedName ? (
                  <g>
                    <rect
                      x={x - 33}
                      y={793}
                      width={66}
                      height={22}
                      rx={3}
                      fill="#17212B"
                      stroke="#5D92B8"
                      strokeWidth={1.1}
                    />
                    <SvgLogicText
                      x={x}
                      y={808.5}
                      text={displayLabel}
                      textAnchor="middle"
                      fill="#9CD0F5"
                      fontSize={labelFontSize}
                      fontWeight={700}
                      fontFamily="IBM Plex Mono, monospace"
                    />
                  </g>
                ) : (
                  <text
                    x={x}
                    y={808}
                    textAnchor="middle"
                    fill="#F1F0EB"
                    fontSize={12}
                    fontWeight={700}
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    {displayLabel}
                  </text>
                )}
              </g>
            );
          })}
        </g>

        {/* ================= ORTHOGONAL BUS PATCH CORDS (CRISP EDA ROUTING + FOCUS ISOLATION) ================= */}
        <g pointerEvents={wiringFrom || isMarqueeDragging ? 'none' : 'auto'}>
          {/* Render unfocused wires first, then focused/hovered/selected wires on top for zero occlusion */}
          {[false, true].map((renderFocusedPass) =>
            circuit.wires.map((wire) => {
              const isFocused = focusedWireIds.has(wire.id);
              if (isFocused !== renderFocusedPass) return null;

              const routed = routedWires[wire.id];
              if (!routed) return null;
              const { d } = routed;
              const colors = WIRE_COLOR_HEX[wire.color];
              const isSelected = selectedWireIds.includes(wire.id) || selectedWireId === wire.id;
              const isHovered = hoverWireId === wire.id;
              const baseStrokeW = wire.kind === 'jumper' ? 2.2 : 2.6;
              const activeStrokeW = isSelected || isHovered || isFocused ? baseStrokeW + 1.0 : baseStrokeW;
              const wireOpacity = hasWireFocus && !isFocused ? 0.22 : 1;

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
                setDraggingWireMid({
                  wireId: wire.id,
                  startX: pt.x,
                  startY: pt.y,
                  origDx: wire.controlOffset?.dx ?? 0,
                  origDy: wire.controlOffset?.dy ?? 0,
                });
              };

              return (
                <g
                  key={wire.id}
                  data-wire-id={wire.id}
                  data-wire-selected={isSelected ? 'true' : 'false'}
                  style={{ opacity: wireOpacity, transition: 'opacity 140ms ease' }}
                  onMouseEnter={() => {
                    if (!isMarqueeDragging) setHoverWireId(wire.id);
                  }}
                  onMouseLeave={() => setHoverWireId((prev) => (prev === wire.id ? null : prev))}
                >
                  {/* Selection / focus outer glow halo */}
                  {(isSelected || isHovered || isFocused) && (
                    <path
                      d={d}
                      fill="none"
                      stroke={isSelected ? '#FFFFFF' : colors.highlight}
                      strokeOpacity={isSelected ? 0.72 : 0.35}
                      strokeWidth={activeStrokeW + 4.0}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      pointerEvents="none"
                    />
                  )}
                  {/* Crisp dark EDA separation casing so crossing wires remain visually distinct */}
                  <path
                    d={d}
                    fill="none"
                    stroke="#14181D"
                    strokeOpacity={0.85}
                    strokeWidth={activeStrokeW + 1.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    pointerEvents="none"
                  />
                  {/* Generous transparent hit target for easy hover-trace & drag */}
                  <path
                    d={d}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={12}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    pointerEvents={wiringFrom ? 'none' : 'stroke'}
                    className="cursor-grab active:cursor-grabbing"
                    onMouseDown={startWireDragFromAnyPoint}
                  />
                  {/* Primary insulated conductor */}
                  <path
                    d={d}
                    fill="none"
                    stroke={isSelected || isHovered || isFocused ? colors.highlight : colors.stroke}
                    strokeWidth={activeStrokeW}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    pointerEvents={wiringFrom ? 'none' : 'stroke'}
                    className="cursor-grab active:cursor-grabbing"
                    onMouseDown={startWireDragFromAnyPoint}
                  />
                </g>
              );
            })
          )}
        </g>

        {/* ================= TERMINAL SOCKETS (ALWAYS CLICKABLE ON TOP OF CORDS) ================= */}
        {renderTerminalSockets()}

        {/* ================= PRECISION PIN BOOTS & SELECTED WIRE HANDLES ================= */}
        <g>
          {circuit.wires.map((wire) => {
            const fromG = getTerm(wire.from);
            const toG = getTerm(wire.to);
            const routed = routedWires[wire.id];
            if (!fromG || !toG || !routed) return null;
            const colors = WIRE_COLOR_HEX[wire.color];
            const isSelected = selectedWireIds.includes(wire.id) || selectedWireId === wire.id;
            const isFocused = focusedWireIds.has(wire.id);
            const bootR = isFocused ? 4.4 : wire.kind === 'jumper' ? 2.8 : 3.6;
            const bootOpacity = hasWireFocus && !isFocused ? 0.3 : 1;
            const { midX, midY } = routed;

            return (
              <g key={`boots-${wire.id}`} style={{ opacity: bootOpacity, transition: 'opacity 140ms ease' }}>
                {/* Precision pin connector collars */}
                <circle
                  cx={fromG.x}
                  cy={fromG.y}
                  r={bootR}
                  fill={isFocused ? colors.highlight : colors.stroke}
                  stroke="#14181D"
                  strokeWidth={1.1}
                  pointerEvents="none"
                />
                <circle
                  cx={toG.x}
                  cy={toG.y}
                  r={bootR}
                  fill={isFocused ? colors.highlight : colors.stroke}
                  stroke="#14181D"
                  strokeWidth={1.1}
                  pointerEvents="none"
                />

                {/* Draggable Midpoint & Quick-Delete Handle when selected */}
                {isSelected && (
                  <g>
                    <circle
                      cx={midX}
                      cy={midY}
                      r={6}
                      fill="#F1F0EB"
                      stroke="#14181D"
                      strokeWidth={1.5}
                      className="cursor-move"
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        const pt = toSvgCoords(e.clientX, e.clientY);
                        if (!pt) return;
                        setDraggingWireMid({
                          wireId: wire.id,
                          startX: pt.x,
                          startY: pt.y,
                          origDx: wire.controlOffset?.dx ?? 0,
                          origDy: wire.controlOffset?.dy ?? 0,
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
                      <circle cx={midX + 18} cy={midY - 8} r={8.5} fill="#B83A32" stroke="#F1F0EB" strokeWidth={1.1} />
                      <text
                        x={midX + 18}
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

          {/* Active Orthogonal Wiring Preview with Magnetic Pin Snap */}
          {wiringFrom && pointerSvg && (() => {
            const fromG = getTerm(wiringFrom);
            if (!fromG) return null;
            const targetG = hoverTerminal && hoverTerminal !== wiringFrom ? getTerm(hoverTerminal) : null;
            const endPt = targetG ?? pointerSvg;
            const { d } = computeWirePath(fromG, endPt, 'patch-cord', 0, undefined, undefined, boardWidth);
            const colors = WIRE_COLOR_HEX[selectedWireColor];
            return (
              <g pointerEvents="none">
                <path
                  d={d}
                  fill="none"
                  stroke="#14181D"
                  strokeOpacity={0.85}
                  strokeWidth={5.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={d}
                  fill="none"
                  stroke={targetG ? '#7AD09F' : colors.highlight}
                  strokeWidth={3.0}
                  strokeDasharray={targetG ? undefined : '7 4'}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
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
              const x = ledLayout.colStartX + col * ledLayout.colStepX;
              const labelCenterY = row === 0 ? 102 : 177;
              const connectedName = getConnectedPinDisplayName(`LED:${i}`, circuit.wires, circuit.placedICs);
              const displayLabel = connectedName ?? `L${i}`;
              const visibleLabelLen = stripTildeText(displayLabel).length;
              const labelFontSize =
                visibleLabelLen >= 7 ? 8.8 : visibleLabelLen >= 5 ? 9.8 : 11;
              const plateW = connectedName ? Math.min(52, Math.max(34, visibleLabelLen * 7.2 + 12)) : 30;

              return (
                <g key={`led-lbl-${i}`} data-led-label-plate={i}>
                  <rect
                    x={x - plateW / 2}
                    y={labelCenterY - 8.5}
                    width={plateW}
                    height={17}
                    rx={2.5}
                    fill={connectedName ? '#16241E' : '#1B2026'}
                    stroke={connectedName ? '#6CA181' : '#3C4650'}
                    strokeWidth={connectedName ? 1.1 : 0.8}
                  />
                  <SvgLogicText
                    x={x}
                    y={labelCenterY + 4.1}
                    text={displayLabel}
                    textAnchor="middle"
                    fill={connectedName ? '#8CE0AC' : '#F1F0EB'}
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
          const scale =
            dragIC.phase === 'deleting-drop'
              ? 0.14
              : dragIC.phase === 'deleting-close'
              ? 0.03
              : isDragOverBin
              ? 0.25
              : 1.02;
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
                {/* Metallic leads */}
                {Array.from({ length: half }).map((_, i) => {
                  const py = -hh + 11 + i * stepY;
                  return (
                    <g key={i}>
                      <rect x={-hw - 7} y={py - 2.5} width={10} height={5} fill="#CFD3D7" />
                      <rect x={hw - 3} y={py - 2.5} width={10} height={5} fill="#CFD3D7" />
                    </g>
                  );
                })}
                {/* IC Body */}
                <rect
                  x={-hw}
                  y={-hh}
                  width={dragIC.chipW}
                  height={dragIC.chipH}
                  rx={2.5}
                  fill="#181B1F"
                  stroke={isDragOverBin || dragIC.phase.startsWith('deleting') ? '#DF5D55' : '#8CE0AC'}
                  strokeWidth={2.2}
                />
                {/* Pin 1 dot */}
                <circle cx={-hw + 8} cy={-hh + 10} r={2.4} fill="#C6C9CD" />
                {/* Silkscreen */}
                <text
                  x={0}
                  y={0}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill="#FFFFFF"
                  fontSize={13.5}
                  fontWeight={700}
                  fontFamily="IBM Plex Mono, monospace"
                  transform="rotate(-90)"
                >
                  {dragIC.silkscreen}
                </text>
              </g>
            </g>
          );
        })()}

        {/* ================= LIVE MANUAL WIRING GUIDANCE HUD ================= */}
        {wiringFrom && (() => {
          const srcLabel = getShortTerminalLabel(wiringFrom);
          const dstLabel =
            hoverTerminal && hoverTerminal !== wiringFrom
              ? getShortTerminalLabel(hoverTerminal)
              : 'Click target pin';
          const text = `WIRING: ${srcLabel} → ${dstLabel}  ·  Right-click or Esc to cancel`;
          const boxW = Math.min(boardWidth - 80, Math.max(360, stripTildeText(text).length * 7.0 + 28));
          const tx = (boardWidth - boxW) / 2;
          return (
            <g pointerEvents="none" data-testid="wiring-guidance-hud">
              <rect
                x={tx}
                y={13}
                width={boxW}
                height={28}
                rx={4}
                fill="#14191F"
                stroke={hoverTerminal && hoverTerminal !== wiringFrom ? '#7AD09F' : '#F6CA5E'}
                strokeWidth={1.4}
              />
              <SvgLogicText
                x={boardWidth / 2}
                y={31}
                text={text}
                textAnchor="middle"
                fill="#F7F6F2"
                fontSize={11.2}
                fontWeight={700}
                fontFamily="IBM Plex Mono, monospace"
              />
            </g>
          );
        })()}

        {/* ================= HOVER WIRE CONNECTION TRACE CALLOUT ================= */}
        {hoverWireId && !hoverTerminal && !wiringFrom && !dragIC && !isMarqueeDragging && (() => {
          const w = circuit.wires.find((item) => item.id === hoverWireId);
          const routed = routedWires[hoverWireId];
          if (!w || !routed) return null;
          const fromLbl = getShortTerminalLabel(w.from);
          const toLbl = getShortTerminalLabel(w.to);
          const lvl = simulation.terminalStates[w.from] ?? simulation.terminalStates[w.to] ?? 'Z';
          const text = `${fromLbl} ⟷ ${toLbl}  [${circuit.powerOn ? lvl : 'OFF'}]`;
          const visibleLen = stripTildeText(text).length;
          const boxW = Math.min(540, Math.max(195, visibleLen * 7.0 + 26));
          const tx = Math.min(boardWidth - boxW - 14, Math.max(14, routed.midX - boxW / 2));
          const ty = routed.midY < 70 ? routed.midY + 18 : routed.midY - 34;
          const colors = WIRE_COLOR_HEX[w.color];
          return (
            <g pointerEvents="none" data-testid="wire-hover-callout">
              <rect
                x={tx}
                y={ty}
                width={boxW}
                height={26}
                rx={4}
                fill="#14191F"
                stroke={colors.highlight}
                strokeWidth={1.3}
              />
              <SvgLogicText
                x={tx + boxW / 2}
                y={ty + 17}
                text={text}
                textAnchor="middle"
                fill="#F7F6F2"
                fontSize={11.2}
                fontWeight={700}
                fontFamily="IBM Plex Mono, monospace"
              />
            </g>
          );
        })()}

        {/* ================= LIVE LOGIC PROBE / TERMINAL TOOLTIP ================= */}
        {hoverTerminal && !dragIC && !isMarqueeDragging && (() => {
          const g = getTerm(hoverTerminal);
          if (!g) return null;
          const baseText = getTerminalTooltip(hoverTerminal);
          const linkedWires = circuit.wires.filter(
            (w) => w.from === hoverTerminal || w.to === hoverTerminal
          );
          const peerSummary =
            !wiringFrom && linkedWires.length > 0
              ? ` · Wired: ${linkedWires
                  .slice(0, 2)
                  .map((w) => getShortTerminalLabel(w.from === hoverTerminal ? w.to : w.from))
                  .join(', ')}${linkedWires.length > 2 ? ` +${linkedWires.length - 2}` : ''}`
              : '';
          const text = `${baseText}${peerSummary}`;
          const visibleLen = stripTildeText(text).length;
          const boxW = Math.min(680, Math.max(185, visibleLen * 6.9 + 24));
          const tx = Math.min(boardWidth - boxW - 12, Math.max(12, g.x - boxW / 2));
          const ty = g.y < 76 ? g.y + 18 : g.y - 34;
          return (
            <g pointerEvents="none" data-testid="terminal-probe-tooltip">
              <rect
                x={tx}
                y={ty}
                width={boxW}
                height={26}
                rx={4}
                fill="#14191F"
                stroke={wiringFrom && wiringFrom !== hoverTerminal ? '#7AD09F' : '#7EB0D1'}
                strokeWidth={1.2}
              />
              <SvgLogicText
                x={tx + boxW / 2}
                y={ty + 17}
                text={text}
                textAnchor="middle"
                fill="#F1F0EB"
                fontSize={11.2}
                fontWeight={600}
                fontFamily="IBM Plex Mono, monospace"
              />
            </g>
          );
        })()}
      </svg>
    </div>
  );
};
