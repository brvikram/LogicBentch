import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Box,
  Cable,
  CheckCircle2,
  ChevronDown,
  Cpu,
  Download,
  Info,
  Layers,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  Redo2,
  Search,
  ShieldCheck,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { findLoadedExperimentPart } from '../experiments/liveChecker';
import { canInsertIntoZif, getAllICDefinitions, getICDefinition } from '../ic-library';
import {
  describeTerminalEndpoint,
  formatDirectionTag,
  getDisplayedZifPinInfo,
} from '../simulation/netlist';
import { saveProjectFileToDisk } from '../storage/projectStorage';
import { useLabStore } from '../store/useLabStore';
import { BOARD_HEIGHT, BOARD_WIDTH, MAX_BOARD_WIDTH, WIRE_COLOR_HEX } from '../trainer/boardLayout';
import {
  buildICSearchResults,
  resolveActiveSearchHighlight,
} from '../trainer/icSearchSelection';
import { ICDefinition, PlacedIC, WireColor, ZIFSocketId } from '../types/circuit';
import { ICInternalDiagram } from './ICInternalDiagram';
import { InspectorExperimentPanel } from './InspectorExperimentPanel';
import { LogicText } from './LogicLabel';
import { TrainerBoard3D } from './TrainerBoard3D';
import { TrainerBoardSVG } from './TrainerBoardSVG';

/**
 * Realistic 3D-shaded miniature DIP IC package symbol displayed beside each IC
 * in the search bar popover and socket picker (beveled epoxy body, extruded 3D
 * skirt, bent tinned-silver gull-wing leads, concave Pin-1 notch & micro marking).
 */
const MiniDipChipIcon: React.FC<{
  pinCount: number;
  partNumber?: string;
  selected?: boolean;
}> = ({ pinCount, partNumber, selected = false }) => {
  const pinsPerSide = Math.min(8, Math.floor(pinCount / 2));
  const uid = `dip-${pinCount}-${selected ? 'sel' : 'std'}-${partNumber ?? 'x'}`;

  return (
    <svg
      width={34}
      height={40}
      viewBox="0 0 34 40"
      className="shrink-0 drop-shadow-[0_2px_3px_rgba(0,0,0,0.28)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${uid}-top`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={selected ? '#383E49' : '#353B45'} />
          <stop offset="52%" stopColor={selected ? '#1E2229' : '#21252C'} />
          <stop offset="100%" stopColor="#121419" />
        </linearGradient>
        <linearGradient id={`${uid}-skirt`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1A1D24" />
          <stop offset="100%" stopColor="#090B0E" />
        </linearGradient>
        <linearGradient id={`${uid}-pinL`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#8E99A6" />
          <stop offset="45%" stopColor="#E6EDF4" />
          <stop offset="100%" stopColor="#7C8794" />
        </linearGradient>
        <linearGradient id={`${uid}-pinR`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#7C8794" />
          <stop offset="55%" stopColor="#E6EDF4" />
          <stop offset="100%" stopColor="#8E99A6" />
        </linearGradient>
      </defs>

      {/* Ambient contact shadow under chip */}
      <rect x={8} y={6} width={19} height={31} rx={2.5} fill="rgba(0,0,0,0.28)" />

      {/* Metallic 3D bent gull-wing leads (left & right rails) */}
      {Array.from({ length: pinsPerSide }).map((_, idx) => {
        const y = 5.4 + idx * (25.6 / Math.max(1, pinsPerSide - 1));
        return (
          <g key={idx}>
            {/* Left bent lead: shadow foot + bright tinned shoulder */}
            <rect x={2.2} y={y + 1.4} width={5.6} height={1.4} rx={0.4} fill="#505A66" />
            <rect
              x={2.6}
              y={y}
              width={5.6}
              height={1.9}
              rx={0.5}
              fill={selected ? '#F0B699' : `url(#${uid}-pinL)`}
            />
            <rect x={3.2} y={y + 0.25} width={4.2} height={0.55} fill="rgba(255,255,255,0.55)" />

            {/* Right bent lead: shadow foot + bright tinned shoulder */}
            <rect x={26.2} y={y + 1.4} width={5.6} height={1.4} rx={0.4} fill="#505A66" />
            <rect
              x={25.8}
              y={y}
              width={5.6}
              height={1.9}
              rx={0.5}
              fill={selected ? '#F0B699' : `url(#${uid}-pinR)`}
            />
            <rect x={26.6} y={y + 0.25} width={4.2} height={0.55} fill="rgba(255,255,255,0.55)" />
          </g>
        );
      })}

      {/* 3D Lower extruded epoxy side skirt */}
      <rect
        x={7.5}
        y={4.5}
        width={19}
        height={31.5}
        rx={2.2}
        fill={`url(#${uid}-skirt)`}
      />

      {/* Molded beveled top epoxy surface */}
      <rect
        x={7.5}
        y={2}
        width={19}
        height={30.5}
        rx={2}
        fill={`url(#${uid}-top)`}
        stroke={selected ? '#FF5A1F' : 'rgba(180,192,208,0.32)'}
        strokeWidth={selected ? 1.25 : 0.8}
      />

      {/* Top specular chamfer highlight */}
      <line
        x1={9.2}
        y1={2.9}
        x2={24.8}
        y2={2.9}
        stroke="rgba(255,255,255,0.26)"
        strokeWidth={0.75}
      />

      {/* Molded Pin-1 semicircular notch + orientation dimple */}
      <path d="M 14 2 A 3 3 0 0 0 20 2" fill="#0B0D11" stroke="rgba(255,255,255,0.16)" strokeWidth={0.5} />
      <circle cx={10.8} cy={6.2} r={1.05} fill={selected ? '#FF6B2B' : '#6A7585'} />

      {/* Subtle laser-etched micro part code on chip face */}
      {partNumber && (
        <text
          x={17}
          y={20.5}
          textAnchor="middle"
          fontSize={5.2}
          fontFamily="monospace"
          fontWeight={700}
          fill={selected ? '#FFD5C2' : 'rgba(215,224,234,0.72)'}
          letterSpacing="0.2"
        >
          {partNumber.slice(0, 5)}
        </text>
      )}
    </svg>
  );
};

function formatTerminalDisplay(terminalId: string, placedICs: PlacedIC[]): string {
  if (terminalId.startsWith('PWR:+5V:')) {
    const idx = Number(terminalId.split(':')[2]);
    return `Soc-${idx + 1}:+5V`;
  }
  if (terminalId.startsWith('PWR:GND:')) {
    const idx = Number(terminalId.split(':')[2]);
    return `Soc-${idx + 1}:GND`;
  }
  if (terminalId.startsWith('ZIF')) {
    const [sock, pinStr] = terminalId.split(':');
    const physPin = Number(pinStr);
    const prettySock = sock.replace('ZIF', 'Soc-');
    const info = getDisplayedZifPinInfo(sock as ZIFSocketId, physPin, placedICs);
    if (info.icPinName) {
      const dirTag = formatDirectionTag(info.icPinDirection);
      return `${prettySock}:Pin ${info.displayedPin} (${info.icPinName} · ${dirTag})`;
    }
    return `${prettySock}:Pin ${info.displayedPin}`;
  }
  return terminalId;
}

interface TrainerWorkspaceProps {
  onSaveAndExport?: () => void;
}

export const TrainerWorkspace: React.FC<TrainerWorkspaceProps> = ({ onSaveAndExport }) => {
  const project = useLabStore((s) => s.project);
  const previousStudentProjectId = useLabStore((s) => s.previousStudentProjectId);
  const openProjectById = useLabStore((s) => s.openProjectById);
  const simulation = useLabStore((s) => s.simulation);
  const undoStack = useLabStore((s) => s.undoStack);
  const redoStack = useLabStore((s) => s.redoStack);

  const selectedWireColor = useLabStore((s) => s.selectedWireColor);
  const selectedWireId = useLabStore((s) => s.selectedWireId);
  const selectedWireIds = useLabStore((s) => s.selectedWireIds);
  const selectedICInstanceId = useLabStore((s) => s.selectedICInstanceId);
  const targetInsertSocketId = useLabStore((s) => s.targetInsertSocketId);
  const placementError = useLabStore((s) => s.placementError);
  const loadedExperimentId = useLabStore((s) => s.loadedExperimentId);
  const loadedExperimentPartId = useLabStore((s) => s.loadedExperimentPartId);
  const loadedExperimentNonce = useLabStore((s) => s.loadedExperimentNonce);

  const setSelectedWireColor = useLabStore((s) => s.setSelectedWireColor);
  const setSelectedWireIds = useLabStore((s) => s.setSelectedWireIds);
  const toggleSelectedWireId = useLabStore((s) => s.toggleSelectedWireId);
  const setPendingInsertIC = useLabStore((s) => s.setPendingInsertIC);
  const clearTargetInsertSocket = useLabStore((s) => s.clearTargetInsertSocket);
  const clearPlacementError = useLabStore((s) => s.clearPlacementError);
  const cancelWiring = useLabStore((s) => s.cancelWiring);
  const insertIC = useLabStore((s) => s.insertIC);
  const removeIC = useLabStore((s) => s.removeIC);
  const removeWire = useLabStore((s) => s.removeWire);
  const removeWires = useLabStore((s) => s.removeWires);
  const undo = useLabStore((s) => s.undo);
  const redo = useLabStore((s) => s.redo);
  const resetCircuit = useLabStore((s) => s.resetCircuit);
  const renameProject = useLabStore((s) => s.renameProject);

  const setClockFrequency = useLabStore((s) => s.setClockFrequency);
  const setClockDutyCycle = useLabStore((s) => s.setClockDutyCycle);
  const tickAutoClockLevel = useLabStore((s) => s.tickAutoClockLevel);
  const setPulseFrequency = useLabStore((s) => s.setPulseFrequency);
  const setPulseDutyCycle = useLabStore((s) => s.setPulseDutyCycle);
  const tickPulseLevel = useLabStore((s) => s.tickPulseLevel);

  const [quickICPart, setQuickICPart] = useState('7400');
  const [icSearchOpen, setIcSearchOpen] = useState(false);
  const [icSearchQuery, setIcSearchQuery] = useState('');
  const [manualSearchPick, setManualSearchPick] = useState<string | null>(null);
  const [boardViewMode, setBoardViewMode] = useState<'3d' | '2d'>('3d');
  const icSearchContainerRef = useRef<HTMLDivElement>(null);
  const icSearchInputRef = useRef<HTMLInputElement>(null);

  // In-Lab Socket IC Picker Modal state (triggered by clicking an empty ZIF socket)
  const [socketPickerQuery, setSocketPickerQuery] = useState('');
  const [socketPickerSelectedPart, setSocketPickerSelectedPart] = useState('7400');
  const socketPickerInputRef = useRef<HTMLInputElement>(null);

  const [inspectorTab, setInspectorTab] = useState<'diagnostics' | 'ic' | 'wires' | 'clock'>(
    'diagnostics'
  );
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
  const [showResetConfirmModal, setShowResetConfirmModal] = useState(false);

  const loadedExperiment = useMemo(
    () => findLoadedExperimentPart(loadedExperimentId, loadedExperimentPartId),
    [loadedExperimentId, loadedExperimentPartId]
  );

  // Automatically open the ICs / Experiment Companion tab whenever a prebuilt experiment is loaded
  useEffect(() => {
    if (loadedExperimentNonce > 0 && loadedExperiment) {
      setInspectorTab('ic');
      setInspectorCollapsed(false);
    }
  }, [loadedExperimentNonce, loadedExperiment]);

  const stageRef = useRef<HTMLDivElement>(null);
  const [stageBox, setStageBox] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  const [isDesktopViewport, setIsDesktopViewport] = useState(
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

  // Measure board stage dynamically (handles window resize and inspector collapse/expand)
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateSize = () => {
      setIsDesktopViewport(window.innerWidth >= 1024);
      const rect = el.getBoundingClientRect();
      setStageBox((prev) =>
        Math.abs(prev.width - rect.width) < 1 && Math.abs(prev.height - rect.height) < 1
          ? prev
          : { width: rect.width, height: rect.height }
      );
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    window.addEventListener('resize', updateSize);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, []);

  // Adaptive full-width proportional trainer board width: fills 100% of horizontal stage
  // edge-to-edge (eliminating left/right empty margins when the Inspector is minimized)
  // while scaling internal hardware components proportionally with zero distortion.
  const { adaptiveBoardWidth, boardContainerStyle } = useMemo<{
    adaptiveBoardWidth: number;
    boardContainerStyle: React.CSSProperties | undefined;
  }>(() => {
    if (!isDesktopViewport || stageBox.width <= 0 || stageBox.height <= 0) {
      return { adaptiveBoardWidth: BOARD_WIDTH, boardContainerStyle: undefined };
    }
    const stagePad = 8; // p-1 (4px each side)
    const framePad = 10; // TrainerBoardSVG p-1 (4px*2) + 2px border
    const availW = Math.max(320, stageBox.width - stagePad - framePad);
    const availH = Math.max(200, stageBox.height - stagePad - framePad);
    const desiredW = Math.round(BOARD_HEIGHT * (availW / availH));
    const width = Math.max(BOARD_WIDTH, Math.min(MAX_BOARD_WIDTH, desiredW));
    const aspect = width / BOARD_HEIGHT;
    const svgW = Math.floor(Math.min(availW, availH * aspect));
    const svgH = Math.floor(svgW / aspect);
    return {
      adaptiveBoardWidth: width,
      boardContainerStyle: {
        width: `${svgW + framePad}px`,
        height: `${svgH + framePad}px`,
      },
    };
  }, [isDesktopViewport, stageBox.width, stageBox.height]);

  const allICs = getAllICDefinitions();
  const selectedQuickICDef = getICDefinition(quickICPart) ?? allICs[0];
  const { circuit } = project;

  // Close IC search popover when clicking outside
  useEffect(() => {
    if (!icSearchOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        icSearchContainerRef.current &&
        !icSearchContainerRef.current.contains(e.target as Node)
      ) {
        setIcSearchOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [icSearchOpen]);

  // Initialize Socket IC Picker Modal when user clicks an empty ZIF socket
  useEffect(() => {
    if (!targetInsertSocketId) return;
    setSocketPickerQuery('');
    const compat = canInsertIntoZif(quickICPart, targetInsertSocketId);
    setSocketPickerSelectedPart(compat.ok ? quickICPart : '7400');
    const timer = setTimeout(() => socketPickerInputRef.current?.focus(), 20);
    return () => clearTimeout(timer);
  }, [targetInsertSocketId, quickICPart]);

  // Compute organized IC cards for the top-bar search picker
  const searchResults = useMemo(
    () => buildICSearchResults(allICs, icSearchQuery),
    [allICs, icSearchQuery]
  );

  // Dynamically highlight the top matching IC whenever the user types a search query
  // (e.g., typing "7404" immediately highlights 7404 instead of staying stuck on 7400)
  const activeSearchPart = useMemo(
    () =>
      resolveActiveSearchHighlight(
        icSearchQuery,
        searchResults,
        quickICPart,
        manualSearchPick
      ),
    [icSearchQuery, searchResults, quickICPart, manualSearchPick]
  );

  const activeSearchICDef = useMemo(
    () => getICDefinition(activeSearchPart) ?? selectedQuickICDef,
    [activeSearchPart, selectedQuickICDef]
  );

  // Compute organized IC cards for the dedicated in-lab Socket IC Picker Modal
  const socketPickerResults = useMemo(
    () => buildICSearchResults(allICs, socketPickerQuery),
    [allICs, socketPickerQuery]
  );

  // Keep socket picker highlight synchronized with top search match while typing inside the modal
  useEffect(() => {
    if (!targetInsertSocketId || !socketPickerQuery.trim()) return;
    const firstCompat = socketPickerResults.ranked.find(
      ({ ic }) => canInsertIntoZif(ic.partNumber, targetInsertSocketId).ok
    );
    if (firstCompat) {
      setSocketPickerSelectedPart(firstCompat.ic.partNumber);
    }
  }, [socketPickerQuery, socketPickerResults, targetInsertSocketId]);

  // Escape key cancels active patch cord routing, pending IC placement, modals, or wire selection;
  // Delete / Backspace deletes all selected wires
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        cancelWiring();
        setPendingInsertIC(null);
        clearTargetInsertSocket();
        setShowResetConfirmModal(false);
        setIcSearchOpen(false);
        setSelectedWireIds([]);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && !isEditable) {
        if (selectedWireIds.length > 0) {
          e.preventDefault();
          removeWires(selectedWireIds);
        } else if (selectedWireId) {
          e.preventDefault();
          removeWire(selectedWireId);
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !isEditable) {
        if (e.shiftKey) redo();
        else undo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    cancelWiring,
    setPendingInsertIC,
    clearTargetInsertSocket,
    setSelectedWireIds,
    selectedWireIds,
    selectedWireId,
    removeWires,
    removeWire,
    undo,
    redo,
  ]);

  // Automatic Clock Generator Timer (respects frequencyHz & dutyCyclePercent)
  useEffect(() => {
    if (!circuit.powerOn || !circuit.clock.autoRunning) return;
    const periodMs = 1000 / Math.max(0.25, circuit.clock.frequencyHz);
    const highMs = Math.max(20, periodMs * (circuit.clock.dutyCyclePercent / 100));
    const lowMs = Math.max(20, periodMs - highMs);
    let active = true;
    let timer: ReturnType<typeof setTimeout>;

    const scheduleNext = (currentLevel: 0 | 1) => {
      const wait = currentLevel === 1 ? highMs : lowMs;
      timer = setTimeout(() => {
        if (!active) return;
        const next: 0 | 1 = currentLevel === 1 ? 0 : 1;
        tickAutoClockLevel(next);
        scheduleNext(next);
      }, wait);
    };

    scheduleNext(circuit.clock.level);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    circuit.powerOn,
    circuit.clock.autoRunning,
    circuit.clock.frequencyHz,
    circuit.clock.dutyCyclePercent,
    circuit.clock.level,
    tickAutoClockLevel,
  ]);

  // Pulse Generator Timer
  useEffect(() => {
    if (!circuit.powerOn || !circuit.pulse.running) return;
    const periodMs = 1000 / Math.max(0.5, circuit.pulse.frequencyHz);
    const highMs = Math.max(15, periodMs * (circuit.pulse.dutyCyclePercent / 100));
    const lowMs = Math.max(15, periodMs - highMs);
    let active = true;
    let timer: ReturnType<typeof setTimeout>;

    const scheduleNext = (currentLevel: 0 | 1) => {
      const wait = currentLevel === 1 ? highMs : lowMs;
      timer = setTimeout(() => {
        if (!active) return;
        const next: 0 | 1 = currentLevel === 1 ? 0 : 1;
        tickPulseLevel(next);
        scheduleNext(next);
      }, wait);
    };

    scheduleNext(circuit.pulse.level);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    circuit.powerOn,
    circuit.pulse.running,
    circuit.pulse.frequencyHz,
    circuit.pulse.dutyCyclePercent,
    circuit.pulse.level,
    tickPulseLevel,
  ]);

  const insertICIntoNextAvailableSocket = (partNumber: string) => {
    setQuickICPart(partNumber);
    const occupiedSockets = new Set(
      circuit.placedICs
        .filter((p) => p.placement.kind === 'zif')
        .map((p) => (p.placement.kind === 'zif' ? p.placement.socketId : ''))
    );
    const candidateSockets = (['ZIF1', 'ZIF2', 'ZIF3', 'ZIF4', 'ZIF5'] as const).filter(
      (sockId) => canInsertIntoZif(partNumber, sockId).ok
    );
    const openSocket = candidateSockets.find((sockId) => !occupiedSockets.has(sockId));
    if (openSocket) {
      insertIC(partNumber, { kind: 'zif', socketId: openSocket });
    }
  };

  const inspectedIC =
    circuit.placedICs.find((p) => p.instanceId === selectedICInstanceId) ??
    circuit.placedICs[0] ??
    null;
  const inspectedICDef = inspectedIC ? getICDefinition(inspectedIC.partNumber) : null;
  const inspectedICRt = inspectedIC ? simulation.icStates[inspectedIC.instanceId] : undefined;

  const wireColors: WireColor[] = ['red', 'black', 'yellow', 'blue', 'green'];

  const errorCount = simulation.diagnostics.filter((d) => d.severity === 'error').length;
  const warnCount = simulation.diagnostics.filter((d) => d.severity === 'warning').length;

  const occupiedSocketMap = useMemo(() => {
    const map = new Map<ZIFSocketId, string>();
    for (const ic of circuit.placedICs) {
      if (ic.placement.kind === 'zif') {
        map.set(ic.placement.socketId, ic.partNumber);
      }
    }
    return map;
  }, [circuit.placedICs]);

  const placeActiveSearchICIntoSocket = (socketId: ZIFSocketId) => {
    if (!activeSearchPart) return;
    const compat = canInsertIntoZif(activeSearchPart, socketId);
    if (!compat.ok) return;
    setQuickICPart(activeSearchPart);
    insertIC(activeSearchPart, { kind: 'zif', socketId });
    setIcSearchOpen(false);
    setManualSearchPick(null);
  };

  const renderICPickerCard = (ic: ICDefinition, isRelated = false) => {
    const isHighlighted = ic.partNumber === activeSearchPart;
    return (
      <button
        key={ic.partNumber}
        type="button"
        data-testid={`ic-card-${ic.partNumber}`}
        data-highlighted={isHighlighted ? 'true' : 'false'}
        onClick={() => {
          setManualSearchPick(ic.partNumber);
          setQuickICPart(ic.partNumber);
        }}
        onDoubleClick={() => {
          insertICIntoNextAvailableSocket(ic.partNumber);
          setIcSearchOpen(false);
          setManualSearchPick(null);
        }}
        title="Click to select for socket placement below, or double-click for auto-insert"
        className={`flex items-center gap-2.5 px-2.5 py-2 rounded-[4px] border text-left transition-all cursor-pointer ${
          isHighlighted
            ? 'bg-accent/15 border-accent ring-1 ring-accent shadow-sm'
            : isRelated
            ? 'bg-canvas/70 border-ink/10 hover:border-accent/60 hover:bg-canvas'
            : 'bg-canvas border-ink/15 hover:border-accent hover:bg-surface-canvas'
        }`}
      >
        <MiniDipChipIcon
          pinCount={ic.pinCount}
          partNumber={ic.partNumber}
          selected={isHighlighted}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1">
            <span
              className={`text-xs font-mono font-bold truncate ${
                isHighlighted ? 'text-accent' : 'text-ink'
              }`}
            >
              {ic.partNumber}
            </span>
            <span className="text-[10px] font-mono px-1 py-0.2 rounded-[2px] bg-surface border border-ink/10 text-ink/65 shrink-0">
              {ic.pinCount}P
            </span>
          </div>
          <div className="text-[11px] text-ink/60 truncate mt-0.5" title={ic.name}>
            {ic.name}
          </div>
        </div>
      </button>
    );
  };

  const handleConfirmSocketInsert = (partToInsert?: string) => {
    if (!targetInsertSocketId) return;
    const chosenPart = partToInsert ?? socketPickerSelectedPart;
    const compat = canInsertIntoZif(chosenPart, targetInsertSocketId);
    if (!compat.ok) return;
    insertIC(chosenPart, { kind: 'zif', socketId: targetInsertSocketId });
    setQuickICPart(chosenPart);
    clearTargetInsertSocket();
  };

  const renderSocketPickerCard = (ic: ICDefinition, isRelated = false) => {
    const compat = targetInsertSocketId
      ? canInsertIntoZif(ic.partNumber, targetInsertSocketId)
      : { ok: true };
    const isSelected = ic.partNumber === socketPickerSelectedPart && compat.ok;
    return (
      <button
        key={ic.partNumber}
        type="button"
        disabled={!compat.ok}
        data-testid={`socket-picker-card-${ic.partNumber}`}
        onClick={() => setSocketPickerSelectedPart(ic.partNumber)}
        onDoubleClick={() => handleConfirmSocketInsert(ic.partNumber)}
        title={!compat.ok ? `${ic.partNumber} requires 24-pin Soc-5 socket` : `${ic.partNumber} — ${ic.name}`}
        className={`flex items-center gap-2.5 px-3 py-2 rounded-[4px] border text-left transition-all ${
          !compat.ok
            ? 'bg-canvas/40 border-ink/5 opacity-40 cursor-not-allowed'
            : isSelected
            ? 'bg-accent/15 border-accent ring-1 ring-accent cursor-pointer'
            : isRelated
            ? 'bg-canvas/70 border-ink/10 hover:border-accent/60 hover:bg-canvas cursor-pointer'
            : 'bg-canvas border-ink/15 hover:border-accent hover:bg-surface-canvas cursor-pointer'
        }`}
      >
        <MiniDipChipIcon
          pinCount={ic.pinCount}
          partNumber={ic.partNumber}
          selected={isSelected}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1">
            <span
              className={`text-xs font-mono font-bold truncate ${
                isSelected ? 'text-accent' : 'text-ink'
              }`}
            >
              {ic.partNumber}
            </span>
            <span
              className={`text-[10px] font-mono px-1 py-0.2 rounded-[2px] border shrink-0 ${
                !compat.ok
                  ? 'bg-accent/15 border-accent/30 text-accent'
                  : 'bg-surface border-ink/10 text-ink/65'
              }`}
            >
              {!compat.ok ? 'Soc-5 only' : `${ic.pinCount}P`}
            </span>
          </div>
          <div className="text-[11px] text-ink/60 truncate mt-0.5" title={ic.name}>
            {ic.name}
          </div>
        </div>
      </button>
    );
  };

  return (
    <main className="flex-1 min-h-0 flex flex-col overflow-hidden bg-canvas text-ink transition-colors duration-200">
      {/* Compact Single-Row Instrument Bench Toolbar — comfortably inset from edges */}
      <div
        data-testid="bench-toolbar"
        className="bg-surface border-b border-ink/10 px-4 sm:px-5 py-1 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5 shrink-0"
      >
        {/* Project & IC Search + Insertion Controls */}
        <div className="flex flex-wrap lg:flex-nowrap items-center gap-1.5 min-w-0">
          <input
            type="text"
            aria-label="Current project name"
            value={project.name}
            onChange={(e) => renameProject(e.target.value)}
            className="px-2 py-[3px] text-[11px] font-mono font-medium bg-canvas border border-ink/15 rounded-[4px] text-ink w-28 xl:w-36 shrink-0 focus:outline-none focus:border-accent"
          />

          <div className="h-3.5 w-px bg-ink/15 shrink-0" />

          {/* Interactive IC Search Bar + Visual DIP Card Popover */}
          <div ref={icSearchContainerRef} className="relative shrink-0" data-testid="ic-search-container">
            <div
              onClick={() => {
                setIcSearchOpen(true);
                setManualSearchPick(null);
                setTimeout(() => icSearchInputRef.current?.focus(), 10);
              }}
              className={`flex items-center gap-1.5 px-2 py-[3px] bg-canvas border rounded-[4px] text-[11px] cursor-pointer transition-colors w-[180px] sm:w-[215px] xl:w-[245px] ${
                icSearchOpen
                  ? 'border-accent ring-1 ring-accent'
                  : 'border-ink/15 hover:border-accent'
              }`}
            >
              <Search className="w-3 h-3 text-ink/60 shrink-0" />
              {icSearchOpen ? (
                <input
                  ref={icSearchInputRef}
                  type="text"
                  data-testid="ic-search-input"
                  value={icSearchQuery}
                  onChange={(e) => {
                    setIcSearchQuery(e.target.value);
                    setManualSearchPick(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && activeSearchPart) {
                      insertICIntoNextAvailableSocket(activeSearchPart);
                      setIcSearchOpen(false);
                      setManualSearchPick(null);
                    }
                  }}
                  placeholder="Search 7400, 7404, NAND, Adder, 6116..."
                  className="w-full bg-transparent text-xs font-mono text-ink placeholder-ink/40 focus:outline-none"
                />
              ) : (
                <button
                  type="button"
                  data-testid="ic-search-trigger"
                  className="flex items-center justify-between gap-1.5 w-full text-left font-mono text-xs text-ink truncate cursor-pointer"
                >
                  <span className="truncate">
                    <strong className="text-accent">{selectedQuickICDef.partNumber}</strong> — {selectedQuickICDef.name}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-ink/60 shrink-0" />
                </button>
              )}
              {icSearchOpen && icSearchQuery && (
                <button
                  type="button"
                  aria-label="Clear IC search query"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIcSearchQuery('');
                    setManualSearchPick(null);
                    icSearchInputRef.current?.focus();
                  }}
                  className="p-0.5 text-ink/60 hover:text-ink cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {icSearchOpen && (
              <div
                data-testid="ic-search-popover"
                className="absolute left-0 top-full mt-1.5 z-50 w-[92vw] max-w-[780px] max-h-[480px] flex flex-col overflow-hidden bg-surface border border-ink/20 rounded-[5px] shadow-2xl"
              >
                {/* Scrollable IC Catalog Grid */}
                <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3">
                  {searchResults.mode === 'default' ? (
                    <>
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/10 pb-1">
                          <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-accent">
                            Essential Basic Logic Gates (Default)
                          </span>
                          <span className="text-[10px] font-mono text-ink/55">
                            Click IC → pick socket below · Double-click for auto-place
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                          {searchResults.basicGates.map((ic) => renderICPickerCard(ic, false))}
                        </div>
                      </div>

                      <div className="space-y-2 pt-1">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/10 pb-1">
                          <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-ink">
                            Combinational, Sequential &amp; Static RAM ICs
                          </span>
                          <span className="text-[10px] font-mono text-ink/55">
                            Adders · Decoders · MUX · Flip-Flops · Counters · 6116 RAM
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                          {searchResults.advancedICs.map((ic) => renderICPickerCard(ic, false))}
                        </div>
                      </div>
                    </>
                  ) : searchResults.ranked.length === 0 ? (
                    <div className="py-6 text-center text-xs font-mono text-ink/60">
                      No matching IC found for &ldquo;{icSearchQuery}&rdquo;. Try searching 7400, 7404,
                      NAND, Adder, Counter, Decoder, MUX, or 6116.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/10 pb-1">
                        <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-accent">
                          Top Search Matches &amp; Related ICs ({searchResults.ranked.length})
                        </span>
                        <span className="text-[10px] font-mono text-ink/55">
                          Pick socket below or press Enter to auto-place
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                        {searchResults.ranked.map(({ ic, isRelated }) =>
                          renderICPickerCard(ic, isRelated)
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Sticky Bottom Socket Placement Bar inside the IC Search Popover */}
                <div
                  data-testid="search-popover-socket-bar"
                  className="shrink-0 border-t border-ink/15 bg-surface-subtle dark:bg-canvas px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[3px] bg-accent/12 border border-accent/35 font-mono text-[11px] font-bold text-accent shrink-0">
                      {activeSearchICDef.partNumber}
                      <span className="text-[9.5px] font-normal text-ink/70">
                        {activeSearchICDef.pinCount}P
                      </span>
                    </span>
                    <span className="text-[11px] font-mono text-ink/65 truncate">
                      Place into ZIF socket:
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    {(['ZIF1', 'ZIF2', 'ZIF3', 'ZIF4', 'ZIF5'] as const).map((sockId, idx) => {
                      const sockLabel = `+Soc${idx + 1}`;
                      const isUniversal = sockId === 'ZIF5';
                      const compat = canInsertIntoZif(activeSearchICDef.partNumber, sockId);
                      const occupant = occupiedSocketMap.get(sockId);
                      return (
                        <button
                          key={sockId}
                          type="button"
                          disabled={!compat.ok}
                          data-testid={`popover-place-${sockId}`}
                          onClick={() => placeActiveSearchICIntoSocket(sockId)}
                          title={
                            !compat.ok
                              ? `${activeSearchICDef.partNumber} requires 24-pin Soc-5`
                              : occupant
                              ? `Place ${activeSearchICDef.partNumber} in Soc-${idx + 1} (currently ${occupant})`
                              : `Insert ${activeSearchICDef.partNumber} into Soc-${idx + 1}`
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] font-mono text-[11px] font-semibold transition-colors whitespace-nowrap ${
                            !compat.ok
                              ? 'bg-canvas/50 border border-ink/10 text-ink/35 cursor-not-allowed'
                              : isUniversal
                              ? 'bg-accent text-white hover:bg-accent-hover cursor-pointer shadow-xs'
                              : 'bg-canvas border border-ink/20 text-ink hover:border-accent hover:text-accent cursor-pointer'
                          }`}
                        >
                          <span>{sockLabel}</span>
                          {occupant && (
                            <span
                              className={`text-[9px] font-normal ${
                                isUniversal ? 'text-white/80' : 'text-ink/50'
                              }`}
                            >
                              ({occupant})
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 3D/2D Mode Toggle, Patch Cord Color & Bench Actions */}
        <div className="flex flex-wrap lg:flex-nowrap items-center gap-1.5 shrink-0">
          <div
            data-testid="board-view-mode-toggle"
            role="group"
            aria-label="DKT Board view mode"
            className="inline-flex items-center bg-canvas border border-ink/15 rounded-[4px] p-[2px]"
          >
            <button
              type="button"
              data-testid="view-mode-3d"
              onClick={() => setBoardViewMode('3d')}
              aria-pressed={boardViewMode === '3d'}
              title="Interactive 3D DKT Board"
              className={`inline-flex items-center gap-1 px-2 py-[2px] rounded-[3px] font-mono text-[10.5px] font-semibold transition-colors cursor-pointer ${
                boardViewMode === '3d'
                  ? 'bg-accent text-white'
                  : 'text-ink/70 hover:text-ink'
              }`}
            >
              <Box className="w-3 h-3" />
              3D
            </button>
            <button
              type="button"
              data-testid="view-mode-2d"
              onClick={() => setBoardViewMode('2d')}
              aria-pressed={boardViewMode === '2d'}
              title="Flat 2D Precision Schematic Board"
              className={`inline-flex items-center gap-1 px-2 py-[2px] rounded-[3px] font-mono text-[10.5px] font-semibold transition-colors cursor-pointer ${
                boardViewMode === '2d'
                  ? 'bg-accent text-white'
                  : 'text-ink/70 hover:text-ink'
              }`}
            >
              <Layers className="w-3 h-3" />
              2D
            </button>
          </div>

          <div className="flex items-center gap-1 bg-canvas border border-ink/15 rounded-[4px] px-1.5 py-[3px]">
            <span className="text-[10.5px] font-mono text-ink/60 mr-0.5 hidden xl:inline">Cord:</span>
            {wireColors.map((c) => {
              const active = selectedWireColor === c;
              return (
                <button
                  key={c}
                  type="button"
                  title={WIRE_COLOR_HEX[c].label}
                  aria-label={`Select ${WIRE_COLOR_HEX[c].label} patch cord`}
                  onClick={() => setSelectedWireColor(c)}
                  className={`w-3.5 h-3.5 rounded-full border transition-transform cursor-pointer ${
                    active ? 'scale-110 ring-2 ring-accent border-white' : 'border-ink/30'
                  }`}
                  style={{ backgroundColor: WIRE_COLOR_HEX[c].stroke }}
                />
              );
            })}
          </div>

          <button
            type="button"
            onClick={undo}
            disabled={undoStack.length === 0}
            aria-label="Undo circuit edit"
            title="Undo (Ctrl+Z)"
            className="p-1 bg-canvas border border-ink/15 rounded-[4px] text-ink hover:border-accent disabled:opacity-40 cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={redoStack.length === 0}
            aria-label="Redo circuit edit"
            title="Redo (Ctrl+Shift+Z)"
            className="p-1 bg-canvas border border-ink/15 rounded-[4px] text-ink hover:border-accent disabled:opacity-40 cursor-pointer"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowResetConfirmModal(true)}
            aria-label="Reset trainer circuit"
            title="Reset Trainer Circuit"
            className="inline-flex items-center gap-1 px-2 py-[3px] text-[10.5px] font-mono uppercase bg-canvas border border-ink/15 rounded-[4px] text-ink hover:border-accent whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
          {previousStudentProjectId &&
            previousStudentProjectId !== project.id &&
            project.id.startsWith('proj_preset_') && (
              <button
                type="button"
                data-testid="return-student-bench-btn"
                onClick={() => void openProjectById(previousStudentProjectId)}
                title="Switch back to your student circuit project"
                className="inline-flex items-center gap-1 px-2 py-[3px] text-[10.5px] font-mono font-semibold bg-canvas border border-accent/60 rounded-[4px] text-accent hover:bg-accent hover:text-white whitespace-nowrap cursor-pointer transition-colors"
              >
                ← My Bench
              </button>
            )}
          <button
            type="button"
            data-testid="download-json-btn"
            onClick={() => {
              if (onSaveAndExport) {
                onSaveAndExport();
              } else {
                void (async () => {
                  await useLabStore.getState().saveCurrentProject();
                  await saveProjectFileToDisk(useLabStore.getState().project);
                })();
              }
            }}
            aria-label="Save project locally and download JSON"
            title="Save project and download .logicbench.json file"
            className="inline-flex items-center gap-1.5 px-2.5 py-[3px] text-[10.5px] font-mono font-bold uppercase bg-accent text-white rounded-[4px] hover:bg-accent-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3 h-3" />
            <span>Save Project</span>
          </button>
        </div>
      </div>

      {/* Main Split: Zero-Scroll Exact-Aspect Trainer Canvas + Minimizable Right Inspector */}
      <div className="flex-1 min-h-0 overflow-hidden flex flex-col lg:flex-row">
        {/* Hardware Board Stage — fits 100% inside viewport with tight side margins and zero stretching */}
        <div
          ref={stageRef}
          data-testid="trainer-board-stage"
          className="relative flex-1 min-w-0 min-h-0 overflow-auto lg:overflow-hidden p-1 flex items-start lg:items-center justify-center bg-canvas"
        >

          {/* Floating non-shifting placement error notice (never pushes board down) */}
          {placementError && (
            <div
              role="alert"
              className="absolute top-3 right-3 z-20 max-w-md bg-surface text-accent border border-accent/50 rounded-[4px] px-3 py-1.5 text-xs font-mono shadow-lg flex items-center gap-2"
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{placementError}</span>
              <button
                type="button"
                onClick={clearPlacementError}
                aria-label="Dismiss error"
                className="p-0.5 text-ink/60 hover:text-ink cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {boardViewMode === '3d' ? (
            <div
              data-testid="trainer-board-container"
              className="w-full h-full min-h-[420px]"
            >
              <TrainerBoard3D />
            </div>
          ) : (
            <div
              data-testid="trainer-board-container"
              style={boardContainerStyle}
              className="w-full shrink-0"
            >
              <TrainerBoardSVG boardWidth={adaptiveBoardWidth} />
            </div>
          )}
        </div>

        {/* Right Engineering Inspector — Horizontally Minimizable & Retractable */}
        <aside
          data-testid="inspector-panel"
          data-collapsed={inspectorCollapsed ? 'true' : 'false'}
          aria-label={inspectorCollapsed ? 'Minimized Engineering Inspector' : 'Engineering Inspector'}
          className={`shrink-0 border-t lg:border-t-0 lg:border-l border-ink/10 flex flex-col overflow-hidden transition-[background-color,border-color] duration-150 text-ink ${
            inspectorCollapsed
              ? 'w-full h-12 lg:w-12 lg:h-full bg-surface'
              : 'w-full h-72 lg:w-80 lg:h-full bg-surface'
          }`}
        >
          {inspectorCollapsed ? (
            <div className="w-full h-full flex lg:flex-col items-center justify-between lg:justify-start py-1.5 lg:py-2.5 px-2.5 lg:px-1.5 gap-2">
              <button
                type="button"
                data-testid="expand-inspector-btn"
                onClick={() => setInspectorCollapsed(false)}
                title="Expand Inspector Panel"
                aria-label="Expand Inspector Panel"
                className="w-8 h-8 flex items-center justify-center rounded-[4px] bg-accent text-white hover:bg-accent-hover transition-colors cursor-pointer shrink-0"
              >
                <PanelRightOpen className="w-4 h-4" />
              </button>

              <div className="hidden lg:block w-6 h-px bg-ink/15 my-0.5 shrink-0" />

              <div className="flex lg:flex-col items-center gap-1.5 text-[10px] font-mono tabular-nums text-ink">
                <button
                  type="button"
                  onClick={() => {
                    setInspectorTab('diagnostics');
                    setInspectorCollapsed(false);
                  }}
                  title={`Electrical Checks (${errorCount} errors, ${warnCount} warnings)`}
                  aria-label={`Open Checks (${errorCount + warnCount})`}
                  className={`w-9 py-1.5 rounded-[4px] border flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                    errorCount > 0
                      ? 'bg-accent/12 border-accent/40 text-accent'
                      : 'bg-canvas border-ink/12 text-ink/75 hover:border-accent hover:text-ink'
                  }`}
                >
                  {errorCount > 0 ? (
                    <AlertTriangle className="w-3.5 h-3.5" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  )}
                  <span className="font-bold leading-none">{errorCount + warnCount}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setInspectorTab('ic');
                    setInspectorCollapsed(false);
                  }}
                  title={loadedExperiment ? 'Experiment Truth Table & ICs' : `Installed ICs (${circuit.placedICs.length})`}
                  aria-label={`Open ICs (${circuit.placedICs.length})`}
                  className={`w-9 py-1.5 rounded-[4px] border flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                    loadedExperiment
                      ? 'bg-canvas border-accent/45 text-accent'
                      : 'bg-canvas border-ink/12 text-ink/75 hover:border-accent hover:text-ink'
                  }`}
                >
                  <Cpu className="w-3.5 h-3.5" />
                  <span className="font-bold leading-none">
                    {loadedExperiment ? 'LAB' : circuit.placedICs.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setInspectorTab('wires');
                    setInspectorCollapsed(false);
                  }}
                  title={`Patch Cords (${circuit.wires.length})`}
                  aria-label={`Open Patch Cords (${circuit.wires.length})`}
                  className="w-9 py-1.5 rounded-[4px] bg-canvas border border-ink/12 text-ink/75 hover:border-accent hover:text-ink flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer"
                >
                  <Cable className="w-3.5 h-3.5" />
                  <span className="font-bold leading-none">{circuit.wires.length}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setInspectorTab('clock');
                    setInspectorCollapsed(false);
                  }}
                  title="Clock & Pulse Timing"
                  aria-label="Open Clock & Pulse Timing"
                  className="w-9 py-1.5 rounded-[4px] bg-canvas border border-ink/12 text-ink/75 hover:border-accent hover:text-ink flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer"
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span className="font-bold leading-none">CLK</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="w-full lg:w-80 h-full flex flex-col">
            {/* Inspector Tabs + Horizontal Collapse Button */}
            <div className="flex items-center border-b border-ink/10 bg-surface-subtle dark:bg-canvas text-[11px] font-mono shrink-0">
              <div className="grid grid-cols-4 flex-1">
                <button
                  type="button"
                  onClick={() => setInspectorTab('diagnostics')}
                  className={`py-2 px-1 text-center border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                    inspectorTab === 'diagnostics'
                      ? 'border-accent bg-surface text-accent font-bold'
                      : 'border-transparent text-ink/60 hover:text-ink'
                  }`}
                >
                  Checks ({errorCount + warnCount})
                </button>
                <button
                  type="button"
                  data-testid="inspector-tab-ic"
                  onClick={() => setInspectorTab('ic')}
                  className={`py-2 px-1 text-center border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                    inspectorTab === 'ic'
                      ? 'border-accent bg-surface text-accent font-bold'
                      : 'border-transparent text-ink/60 hover:text-ink'
                  }`}
                >
                  ICs ({circuit.placedICs.length})
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorTab('wires')}
                  className={`py-2 px-1 text-center border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                    inspectorTab === 'wires'
                      ? 'border-accent bg-surface text-accent font-bold'
                      : 'border-transparent text-ink/60 hover:text-ink'
                  }`}
                >
                  Wires ({circuit.wires.length})
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorTab('clock')}
                  className={`py-2 px-1 text-center border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                    inspectorTab === 'clock'
                      ? 'border-accent bg-surface text-accent font-bold'
                      : 'border-transparent text-ink/60 hover:text-ink'
                  }`}
                >
                  Timing
                </button>
              </div>

              <button
                type="button"
                data-testid="collapse-inspector-btn"
                onClick={() => setInspectorCollapsed(true)}
                title="Minimize Inspector Horizontally"
                aria-label="Minimize Inspector Horizontally"
                className="px-2 py-2 text-ink/60 hover:bg-surface hover:text-accent border-l border-ink/10 transition-colors cursor-pointer shrink-0"
              >
                <PanelRightClose className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
              {/* TAB 1: DIAGNOSTICS */}
              {inspectorTab === 'diagnostics' && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-mono text-ink/60">
                    <span>Sim Time: {simulation.simTimeNs} ns</span>
                    <span>Nets: {simulation.netCount}</span>
                  </div>

                  {simulation.diagnostics.length === 0 ? (
                    <div className="bg-canvas border border-sig-out/35 rounded-[4px] p-3 flex items-start gap-2.5 text-xs">
                      <CheckCircle2 className="w-4 h-4 text-sig-out shrink-0 mt-0.5" />
                      <div>
                        <div className="font-semibold text-ink">Electrical Checks Nominal</div>
                        <div className="text-ink/65 mt-0.5">
                          All placed ICs have valid +5V/GND rails and no bus conflicts detected.
                        </div>
                      </div>
                    </div>
                  ) : (
                    simulation.diagnostics.map((d) => (
                      <div
                        key={d.id}
                        className={`bg-canvas border rounded-[4px] p-2.5 flex items-start gap-2 text-xs ${
                          d.severity === 'error'
                            ? 'border-accent'
                            : d.severity === 'warning'
                            ? 'border-sig-warn'
                            : 'border-ink/15'
                        }`}
                      >
                        {d.severity === 'error' || d.severity === 'warning' ? (
                          <AlertTriangle
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              d.severity === 'error' ? 'text-accent' : 'text-sig-warn'
                            }`}
                          />
                        ) : (
                          <Info className="w-4 h-4 text-accent shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-ink">
                            <LogicText text={d.title} />
                          </div>
                          <div className="text-ink/65 mt-0.5 leading-snug">
                            <LogicText text={d.detail} />
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* TAB 2: PREBUILT EXPERIMENT TRUTH TABLE COMPANION OR CUSTOM IC INSPECTOR */}
              {inspectorTab === 'ic' && (
                <div className="space-y-3">
                  {loadedExperiment ? (
                    <>
                      {/* Live Experiment Truth Table, Pin Key & Procedure (replaces Internal Logic & Live Pin States) */}
                      <InspectorExperimentPanel
                        experiment={loadedExperiment.experiment}
                        part={loadedExperiment.part}
                      />

                      {/* Keep live 6116 SRAM contents visible when testing Exp 12 */}
                      {(() => {
                        const ramIC = circuit.placedICs.find((ic) => ic.partNumber === '6116');
                        const ramRt = ramIC ? simulation.icStates[ramIC.instanceId] : undefined;
                        if (!ramIC || !ramRt?.internalMemory) return null;
                        return (
                          <div className="bg-canvas border border-ink/15 rounded-[4px] overflow-hidden">
                            <div className="px-3 py-1.5 bg-surface border-b border-ink/10 text-[11px] font-mono font-semibold text-ink">
                              6116 SRAM Contents (0x00–0x1F)
                            </div>
                            <div className="p-2 font-mono text-[10.5px] grid grid-cols-4 gap-1 tabular-nums">
                              {Array.from({ length: 32 }).map((_, addr) => {
                                const val = ramRt.internalMemory![addr] ?? 0;
                                return (
                                  <div
                                    key={addr}
                                    className={`px-1.5 py-0.5 rounded-[2px] border ${
                                      val !== 0
                                        ? 'bg-accent/15 border-accent text-accent font-semibold'
                                        : 'bg-surface border-ink/10 text-ink/55'
                                    }`}
                                  >
                                    {addr.toString(16).padStart(2, '0').toUpperCase()}:
                                    {val.toString(16).padStart(2, '0').toUpperCase()}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}

                      {/* Compact Installed ICs Reference Strip */}
                      {circuit.placedICs.length > 0 && (
                        <div className="bg-canvas border border-ink/15 rounded-[4px] overflow-hidden">
                          <div className="px-2.5 py-1.5 bg-surface border-b border-ink/10 text-[11px] font-semibold text-ink">
                            Installed ICs ({circuit.placedICs.length})
                          </div>
                          <div className="divide-y divide-ink/10">
                            {circuit.placedICs.map((ic) => {
                              const loc =
                                ic.placement.kind === 'zif'
                                  ? ic.placement.socketId.replace('ZIF', 'Soc-')
                                  : `Col ${ic.placement.startCol}`;
                              return (
                                <div
                                  key={ic.instanceId}
                                  className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] font-mono"
                                >
                                  <span className="flex items-center gap-1.5 text-ink font-semibold">
                                    <Cpu className="w-3 h-3 text-accent shrink-0" />
                                    {ic.partNumber}
                                    <span className="text-ink/55 font-normal">({loc})</span>
                                  </span>
                                  <button
                                    type="button"
                                    aria-label={`Remove ${ic.partNumber}`}
                                    onClick={() => removeIC(ic.instanceId)}
                                    className="p-0.5 text-ink/50 hover:text-accent rounded cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </>
                  ) : circuit.placedICs.length === 0 ? (
                    <div className="bg-canvas border border-ink/15 rounded-[4px] p-4 text-center text-xs text-ink/60">
                      No ICs installed. Click any empty socket on the trainer board or search for an IC
                      in the toolbar above to insert one.
                    </div>
                  ) : (
                    <>
                      <div className="space-y-1.5">
                        {circuit.placedICs.map((ic) => {
                          const rt = simulation.icStates[ic.instanceId];
                          const loc =
                            ic.placement.kind === 'zif'
                              ? ic.placement.socketId.replace('ZIF', 'Soc-')
                              : `Col ${ic.placement.startCol}`;
                          const active = inspectedIC?.instanceId === ic.instanceId;
                          return (
                            <div
                              key={ic.instanceId}
                              className={`p-2.5 rounded-[4px] border flex items-center justify-between gap-2 text-xs ${
                                active
                                  ? 'bg-accent/15 text-ink border-accent'
                                  : 'bg-canvas text-ink/85 border-ink/15'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  useLabStore.getState().setSelectedICInstanceId(ic.instanceId)
                                }
                                className="text-left flex-1 min-w-0 cursor-pointer"
                              >
                                <div className="font-mono font-semibold flex items-center gap-1.5">
                                  <Cpu className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-accent' : 'text-ink/60'}`} />
                                  {ic.partNumber} ({loc})
                                </div>
                                <div
                                  className={`text-[11px] font-mono ${
                                    rt?.powered ? 'text-sig-out' : 'text-ink/55'
                                  }`}
                                >
                                  {rt?.powered ? 'Powered (+5V/GND OK)' : 'Unpowered'}
                                </div>
                              </button>
                              <button
                                type="button"
                                aria-label={`Remove ${ic.partNumber}`}
                                onClick={() => removeIC(ic.instanceId)}
                                className="p-1 text-ink/55 hover:text-accent hover:bg-accent/10 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>

                      {inspectedIC && inspectedICDef && (
                        <>
                          <div className="bg-canvas border border-ink/15 rounded-[4px] overflow-hidden">
                            <div className="px-3 py-2 bg-surface-canvas border-b border-ink/10 text-xs font-mono font-semibold text-ink">
                              {inspectedICDef.partNumber} Internal Logic Structure
                            </div>
                            <div className="p-2">
                              <ICInternalDiagram
                                ic={inspectedICDef}
                                pinStates={inspectedICRt?.pinStates}
                                compact
                              />
                            </div>
                          </div>

                          <div className="bg-canvas border border-ink/15 rounded-[4px] overflow-hidden">
                            <div className="px-3 py-2 bg-surface-canvas border-b border-ink/10 text-xs font-mono font-semibold text-ink">
                              {inspectedICDef.partNumber} Live Pin States
                            </div>
                            <div className="max-h-52 overflow-y-auto divide-y divide-ink/10">
                              {inspectedICDef.pins.map((pin) => {
                                const lvl = inspectedICRt?.pinStates[pin.pin] ?? 'Z';
                                return (
                                  <div
                                    key={pin.pin}
                                    className="px-3 py-1 flex items-center justify-between text-[11px] font-mono"
                                  >
                                    <span className="text-ink/90">
                                      {pin.pin}. <LogicText text={pin.name} />{' '}
                                      <span className="text-[10px] text-ink/50">
                                        ({formatDirectionTag(pin.direction)})
                                      </span>
                                    </span>
                                    <span
                                      className={`px-1.5 py-0.5 rounded-[2px] font-semibold ${
                                        lvl === 1
                                          ? 'bg-sig-out/20 text-sig-out'
                                          : lvl === 0
                                          ? 'bg-ink/10 text-ink'
                                          : lvl === 'X'
                                          ? 'bg-accent/20 text-accent'
                                          : 'text-ink/45'
                                      }`}
                                    >
                                      {String(lvl)}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </>
                      )}

                      {/* 6116 Memory Inspector */}
                      {inspectedIC?.partNumber === '6116' && inspectedICRt?.internalMemory && (
                        <div className="bg-canvas border border-ink/15 rounded-[4px] overflow-hidden">
                          <div className="px-3 py-2 bg-surface-canvas border-b border-ink/10 text-xs font-mono font-semibold text-ink">
                            6116 SRAM Contents (0x00–0x1F)
                          </div>
                          <div className="p-2 font-mono text-[11px] grid grid-cols-4 gap-1">
                            {Array.from({ length: 32 }).map((_, addr) => {
                              const val = inspectedICRt.internalMemory![addr] ?? 0;
                              return (
                                <div
                                  key={addr}
                                  className={`px-1.5 py-0.5 rounded-[2px] border ${
                                    val !== 0
                                      ? 'bg-accent/15 border-accent text-accent font-semibold'
                                      : 'bg-surface border-ink/10 text-ink/55'
                                  }`}
                                >
                                  {addr.toString(16).padStart(2, '0').toUpperCase()}:
                                  {val.toString(16).padStart(2, '0').toUpperCase()}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* TAB 3: WIRES LIST WITH MULTI-SELECT & CONNECTION CLASSIFICATION */}
              {inspectorTab === 'wires' && (
                <div className="space-y-2.5">
                  {circuit.wires.length === 0 ? (
                    <div className="bg-canvas border border-ink/15 rounded-[4px] p-4 text-center text-xs text-ink/60">
                      Click any circular terminal socket on the trainer, then click a second
                      terminal to route a patch cord. You can also drag a selection box on the
                      board to select and delete multiple wires at once.
                    </div>
                  ) : (
                    <>
                      {/* Batch Selection & Multi-Delete Toolbar */}
                      <div className="bg-canvas border border-ink/15 rounded-[4px] p-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedWireIds(circuit.wires.map((w) => w.id))}
                            className="px-2 py-0.5 rounded-[2px] bg-surface border border-ink/20 text-ink hover:border-accent cursor-pointer"
                          >
                            Select All ({circuit.wires.length})
                          </button>
                          {selectedWireIds.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setSelectedWireIds([])}
                              className="px-2 py-0.5 rounded-[2px] bg-surface border border-ink/20 text-ink/70 hover:text-ink cursor-pointer"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          data-testid="inspector-delete-selected-wires"
                          disabled={selectedWireIds.length === 0}
                          onClick={() => removeWires(selectedWireIds)}
                          className="px-2 py-0.5 rounded-[2px] bg-accent text-white font-semibold hover:bg-accent-hover disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                        >
                          Delete Selected ({selectedWireIds.length})
                        </button>
                      </div>

                      <div className="text-[10px] font-mono text-ink/55 leading-snug">
                        Tip: Drag a box across patch cords on the trainer panel (or Shift+Click) to
                        select multiple wires and press Delete.
                      </div>

                      {circuit.wires.map((w) => {
                        const fromLabel = formatTerminalDisplay(w.from, circuit.placedICs);
                        const toLabel = formatTerminalDisplay(w.to, circuit.placedICs);
                        const isChecked =
                          selectedWireIds.includes(w.id) || selectedWireId === w.id;

                        return (
                          <div
                            key={w.id}
                            className={`rounded-[4px] border px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs font-mono transition-colors ${
                              isChecked
                                ? 'bg-accent/15 border-accent'
                                : 'bg-canvas border-ink/15'
                            }`}
                          >
                            <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleSelectedWireId(w.id)}
                                aria-label={`Select wire ${fromLabel} to ${toLabel}`}
                                className="accent-accent cursor-pointer"
                              />
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: WIRE_COLOR_HEX[w.color].stroke }}
                              />
                              <span
                                className="text-[11px] text-ink font-semibold truncate"
                                title={`${fromLabel} → ${toLabel}`}
                              >
                                <LogicText text={`${fromLabel} → ${toLabel}`} />
                              </span>
                            </label>
                            <button
                              type="button"
                              aria-label={`Disconnect ${w.from} to ${w.to}`}
                              onClick={() => removeWire(w.id)}
                              className="p-1 text-ink/50 hover:text-accent shrink-0 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </>
                  )}
                </div>
              )}

              {/* TAB 4: CLOCK & PULSE PARAMETERS */}
              {inspectorTab === 'clock' && (
                <div className="space-y-4">
                  <div className="bg-canvas border border-ink/15 rounded-[4px] p-3 space-y-3">
                    <div className="text-xs font-display font-bold uppercase tracking-tight text-ink">
                      Automatic Clock Parameters
                    </div>
                    <div>
                      <div className="flex justify-between text-xs font-mono text-ink/80 mb-1">
                        <label htmlFor="clk-freq">Frequency</label>
                        <span className="text-accent font-bold">{circuit.clock.frequencyHz.toFixed(1)} Hz</span>
                      </div>
                      <input
                        id="clk-freq"
                        type="range"
                        min={0.5}
                        max={15}
                        step={0.5}
                        value={circuit.clock.frequencyHz}
                        onChange={(e) => setClockFrequency(Number(e.target.value))}
                        className="w-full accent-accent"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-xs font-mono text-ink/80 mb-1">
                        <label htmlFor="clk-duty">Duty Cycle</label>
                        <span className="text-accent font-bold">{circuit.clock.dutyCyclePercent}%</span>
                      </div>
                      <input
                        id="clk-duty"
                        type="range"
                        min={10}
                        max={90}
                        step={5}
                        value={circuit.clock.dutyCyclePercent}
                        onChange={(e) => setClockDutyCycle(Number(e.target.value))}
                        className="w-full accent-accent"
                      />
                    </div>
                  </div>

                  <div className="bg-canvas border border-ink/15 rounded-[4px] p-3 space-y-3">
                    <div className="text-xs font-display font-bold uppercase tracking-tight text-ink">
                      Auxiliary Pulse Generator
                    </div>
                    <div>
                      <div className="flex justify-between text-xs font-mono text-ink/80 mb-1">
                        <label htmlFor="pulse-freq">Frequency</label>
                        <span className="text-accent font-bold">{circuit.pulse.frequencyHz.toFixed(1)} Hz</span>
                      </div>
                      <input
                        id="pulse-freq"
                        type="range"
                        min={0.5}
                        max={20}
                        step={0.5}
                        value={circuit.pulse.frequencyHz}
                        onChange={(e) => setPulseFrequency(Number(e.target.value))}
                        className="w-full accent-accent"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-xs font-mono text-ink/80 mb-1">
                        <label htmlFor="pulse-duty">Duty Cycle</label>
                        <span className="text-accent font-bold">{circuit.pulse.dutyCyclePercent}%</span>
                      </div>
                      <input
                        id="pulse-duty"
                        type="range"
                        min={10}
                        max={90}
                        step={5}
                        value={circuit.pulse.dutyCyclePercent}
                        onChange={(e) => setPulseDutyCycle(Number(e.target.value))}
                        className="w-full accent-accent"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
          )}
        </aside>
      </div>

      {/* Reset Caution Confirmation Modal Popup */}
      {showResetConfirmModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-caution-title"
          data-testid="reset-confirm-modal"
          className="fixed inset-0 z-50 bg-black/55 dark:bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setShowResetConfirmModal(false)}
        >
          <div
            className="bg-surface border border-ink/20 rounded-[4px] shadow-2xl max-w-md w-full overflow-hidden text-ink"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-surface-subtle dark:bg-canvas border-b border-ink/10 text-ink px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-accent" />
                <h2 id="reset-caution-title" className="text-sm font-semibold font-mono text-ink">
                  CAUTION — RESET TRAINER KIT
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close reset confirmation popup"
                onClick={() => setShowResetConfirmModal(false)}
                className="text-ink/60 hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs text-ink/85">
              <p className="leading-relaxed">
                Are you sure you want to reset the <strong>LogicBench Digital Trainer Kit</strong>? This
                action will clear all inserted ICs from sockets <strong>Soc-1..Soc-5</strong>,
                disconnect all patch cords, and return all input switches and clock generators to
                their default laboratory state.
              </p>
              <div className="bg-canvas border border-ink/15 rounded-[4px] px-3 py-2 font-mono text-[11px] flex items-center justify-between text-accent">
                <span>Placed ICs: {circuit.placedICs.length}</span>
                <span>Patch Cords: {circuit.wires.length}</span>
              </div>
              <p className="text-[11px] text-ink/60">
                Tip: Even after confirming a reset, you can press <strong>Ctrl+Z (Undo)</strong> if
                you need to restore your previous wiring.
              </p>
            </div>

            <div className="bg-surface-subtle dark:bg-canvas border-t border-ink/10 px-4 py-2.5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowResetConfirmModal(false)}
                className="px-3 py-1.5 text-xs font-mono bg-surface border border-ink/20 rounded-[4px] text-ink hover:border-ink/50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-reset-btn"
                onClick={() => {
                  resetCircuit();
                  setShowResetConfirmModal(false);
                }}
                className="px-3.5 py-1.5 text-xs font-mono font-bold uppercase bg-accent text-white rounded-[4px] hover:bg-accent-hover cursor-pointer"
              >
                Confirm Reset
              </button>
            </div>
          </div>
        </div>
      )}
      {/* In-Lab Socket IC Picker Modal (triggered by clicking an empty ZIF socket) */}
      {targetInsertSocketId && (() => {
        const socketNum = targetInsertSocketId.replace('ZIF', '');
        const is24Pin = targetInsertSocketId === 'ZIF5';
        const selectedDef = getICDefinition(socketPickerSelectedPart);
        const selectedCompat = canInsertIntoZif(socketPickerSelectedPart, targetInsertSocketId);

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="socket-ic-picker-title"
            data-testid="socket-ic-picker-modal"
            className="fixed inset-0 z-50 bg-black/55 dark:bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-4"
            onClick={() => clearTargetInsertSocket()}
          >
            <div
              className="bg-surface border border-ink/20 rounded-[4px] shadow-2xl w-full max-w-[820px] max-h-[86vh] flex flex-col overflow-hidden text-ink"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="bg-surface-subtle dark:bg-canvas border-b border-ink/10 text-ink px-4 py-3 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Cpu className="w-4 h-4 text-accent shrink-0" />
                  <h2 id="socket-ic-picker-title" className="text-sm font-semibold font-mono truncate">
                    INSERT IC INTO SOC-{socketNum} ({is24Pin ? '14/16/24-PIN' : '14/16-PIN'})
                  </h2>
                </div>
                <button
                  type="button"
                  aria-label="Close IC picker modal"
                  onClick={() => clearTargetInsertSocket()}
                  className="text-ink/60 hover:text-ink cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Search Bar */}
              <div className="px-4 py-2.5 bg-surface-canvas border-b border-ink/10 flex items-center gap-2 shrink-0">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-ink/50 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={socketPickerInputRef}
                    type="text"
                    data-testid="socket-picker-search"
                    value={socketPickerQuery}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSocketPickerQuery(val);
                      const nextResults = buildICSearchResults(allICs, val);
                      if (nextResults.mode === 'search') {
                        const firstCompat = nextResults.ranked.find(
                          (item) => canInsertIntoZif(item.ic.partNumber, targetInsertSocketId).ok
                        );
                        if (firstCompat) setSocketPickerSelectedPart(firstCompat.ic.partNumber);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && selectedCompat.ok) {
                        e.preventDefault();
                        handleConfirmSocketInsert();
                      }
                    }}
                    placeholder="Search IC by number or function (e.g. 7400, NAND, 7476, Adder, Counter, 6116)..."
                    className="w-full pl-9 pr-8 py-1.5 text-xs font-mono bg-canvas border border-ink/20 rounded-[4px] text-ink placeholder-ink/40 focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent"
                  />
                  {socketPickerQuery && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() => {
                        setSocketPickerQuery('');
                        socketPickerInputRef.current?.focus();
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-ink/50 hover:text-ink cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <span className="hidden sm:inline text-[11px] font-mono text-ink/55 shrink-0">
                  Click an IC, then press Insert
                </span>
              </div>

              {/* Scrollable DIP IC Card Grid (exact visual layout as top-bar IC picker) */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
                {socketPickerResults.mode === 'default' ? (
                  <>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between border-b border-ink/10 pb-1">
                        <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-accent">
                          Essential Basic Logic Gates (Default)
                        </span>
                        <span className="text-[10px] font-mono text-ink/55">
                          Click to select · Double-click to insert immediately
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                        {socketPickerResults.basicGates.map((ic) =>
                          renderSocketPickerCard(ic, false)
                        )}
                      </div>
                    </div>

                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between border-b border-ink/10 pb-1">
                        <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-ink">
                          Combinational, Sequential &amp; Static RAM ICs
                        </span>
                        <span className="text-[10px] font-mono text-ink/55">
                          Adders · Decoders · MUX · Flip-Flops · Counters · 6116 RAM
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                        {socketPickerResults.advancedICs.map((ic) =>
                          renderSocketPickerCard(ic, false)
                        )}
                      </div>
                    </div>
                  </>
                ) : socketPickerResults.ranked.length === 0 ? (
                  <div className="py-10 text-center text-xs font-mono text-ink/60">
                    No matching IC found for &ldquo;{socketPickerQuery}&rdquo;. Try searching 7400,
                    NAND, 7476, Adder, Counter, Decoder, MUX, or 6116.
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between border-b border-ink/10 pb-1">
                      <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-accent">
                        Top Search Matches &amp; Related ICs ({socketPickerResults.ranked.length})
                      </span>
                      <span className="text-[10px] font-mono text-ink/55">
                        Press Enter or click Insert below
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                      {socketPickerResults.ranked.map(({ ic, isRelated }) =>
                        renderSocketPickerCard(ic, isRelated)
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Footer with Selected IC Summary + Explicit Insert Action */}
              <div className="bg-surface-subtle dark:bg-canvas border-t border-ink/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2 min-w-0 text-xs">
                  {selectedDef ? (
                    <>
                      <span className="font-mono font-bold text-accent px-1.5 py-0.5 rounded-[2px] bg-surface border border-accent/40">
                        {selectedDef.partNumber}
                      </span>
                      <span className="text-ink truncate">{selectedDef.name}</span>
                      <span className="text-[11px] font-mono text-ink/55 shrink-0">
                        · {selectedDef.packageType}
                      </span>
                    </>
                  ) : (
                    <span className="text-ink/55">Select an IC card above</span>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => clearTargetInsertSocket()}
                    className="px-3 py-1.5 text-xs font-mono bg-surface border border-ink/20 rounded-[4px] text-ink hover:border-ink/50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!selectedCompat.ok}
                    data-testid="socket-picker-insert-btn"
                    onClick={() => handleConfirmSocketInsert()}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-mono font-bold uppercase bg-accent text-white rounded-[4px] hover:bg-accent-hover disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Cpu className="w-3.5 h-3.5" />
                    Insert {socketPickerSelectedPart} into Soc-{socketNum}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </main>
  );
};
