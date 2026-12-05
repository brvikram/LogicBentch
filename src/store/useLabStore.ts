import { create } from 'zustand';
import {
  canInsertIntoZif,
  canPlaceOnBreadboard,
  getICDefinition,
} from '../ic-library';
import { SimulationRunner } from '../simulation/runner';
import {
  createEmptyCircuit,
  createNewProject,
  deleteProjectById,
  generateProjectId,
  listProjectRevisions,
  listStoredProjects,
  loadProjectById,
  prepareImportedProjectAsCopy,
  recordProjectRevision,
  restoreProjectRevision,
  saveProjectToStorage,
} from '../storage/projectStorage';
import { buildCircuitFromExperimentPreset } from '../experiments/templates';
import {
  CircuitSnapshot,
  ExperimentPresetCircuit,
  ICPlacementTarget,
  PlacedIC,
  ProjectDocument,
  ProjectRevision,
  SaveProjectResult,
  SimulationSnapshot,
  TerminalId,
  Wire,
  WireColor,
  ZIFSocketId,
} from '../types/circuit';
import {
  applyThemeToDocument,
  getSystemPrefersDark,
  persistThemeMode,
  readStoredThemeMode,
  ResolvedTheme,
  resolveThemeMode,
  ThemeMode,
} from '../theme/theme';

export type AppView = 'dashboard' | 'workspace' | 'library' | 'experiments' | 'about';

interface LabState {
  activeView: AppView;
  themeMode: ThemeMode;
  resolvedTheme: ResolvedTheme;
  project: ProjectDocument;
  recentProjects: ProjectDocument[];
  projectRevisions: ProjectRevision[];
  lastSaveResult: SaveProjectResult | null;
  previousStudentProjectId: string | null;
  simulation: SimulationSnapshot;
  undoStack: CircuitSnapshot[];
  redoStack: CircuitSnapshot[];

  // Interactive wiring & placement tools
  selectedWireColor: WireColor;
  wiringFrom: TerminalId | null;
  selectedWireId: string | null;
  selectedWireIds: string[];
  pendingInsertIC: string | null; // Part number chosen from IC library ready to insert
  targetInsertSocketId: ZIFSocketId | null; // Empty socket clicked on trainer board to pick an IC for
  selectedICInstanceId: string | null;
  placementError: string | null;
  activeExperimentId: string;
  activeExperimentPartId: string | null;
  loadedExperimentId: string | null;
  loadedExperimentPartId: string | null;
  loadedExperimentNonce: number;

  // Actions
  setActiveView: (view: AppView) => void;
  setThemeMode: (mode: ThemeMode) => void;
  syncSystemTheme: (prefersDark: boolean) => void;
  openLibraryForSocket: (socketId: ZIFSocketId) => void;
  clearTargetInsertSocket: () => void;
  setSelectedWireColor: (color: WireColor) => void;
  setPendingInsertIC: (partNumber: string | null) => void;
  setSelectedICInstanceId: (id: string | null) => void;
  setSelectedWireId: (id: string | null) => void;
  setSelectedWireIds: (ids: string[]) => void;
  toggleSelectedWireId: (id: string) => void;
  clearPlacementError: () => void;

  // Circuit & Hardware Actions
  togglePower: () => void;
  toggleSwitch: (index: number) => void;
  setSwitchesBatch: (updates: Record<number, 0 | 1>) => Promise<SimulationSnapshot>;

  // Clock & Pulse Controls
  setClockMode: (mode: 'manual' | 'auto' | 'single-step') => void;
  setClockFrequency: (hz: number) => void;
  setClockDutyCycle: (pct: number) => void;
  triggerManualClockPress: (pressed: boolean) => Promise<SimulationSnapshot>;
  triggerSingleStepClock: () => Promise<SimulationSnapshot>;
  toggleAutoClock: () => void;
  tickAutoClockLevel: (nextLevel: 0 | 1) => void;

  togglePulseGenerator: () => void;
  setPulseFrequency: (hz: number) => void;
  setPulseDutyCycle: (pct: number) => void;
  tickPulseLevel: (nextLevel: 0 | 1) => void;

  // IC Placement
  insertIC: (partNumber: string, target: ICPlacementTarget) => { ok: boolean; error?: string };
  moveICToSocket: (instanceId: string, targetSocketId: ZIFSocketId) => { ok: boolean; error?: string };
  removeIC: (instanceId: string) => void;

  // Patch cords & jumpers
  startOrCompleteWiring: (terminalId: TerminalId) => void;
  cancelWiring: () => void;
  removeWire: (wireId: string) => void;
  removeWires: (wireIds: string[]) => void;
  updateWireOffset: (wireId: string, dx: number, dy: number) => void;

  // History & Project Management
  undo: () => void;
  redo: () => void;
  resetCircuit: () => void;
  newProject: (name?: string) => void;
  renameProject: (name: string) => void;
  saveCurrentProject: () => Promise<SaveProjectResult>;
  refreshRecentProjects: () => Promise<void>;
  openProjectById: (id: string) => Promise<void>;
  restoreRevisionById: (revisionId: string) => Promise<ProjectDocument | null>;
  importProjectDocument: (
    doc: ProjectDocument,
    options?: { mode?: 'copy' | 'overwrite' }
  ) => Promise<SaveProjectResult>;
  deleteStoredProject: (id: string) => Promise<void>;
  setActiveExperimentId: (id: string) => void;
  setActiveExperimentPartId: (partId: string | null) => void;
  updateExperimentNotes: (expId: string, observedNotes: string, finalResult: string) => void;
  loadPrebuiltCircuit: (
    name: string,
    description: string,
    preset: ExperimentPresetCircuit,
    experimentId?: string,
    partId?: string,
    options?: { stayInView?: boolean }
  ) => Promise<void>;
}

const simRunner = new SimulationRunner();

function cloneCircuit(c: CircuitSnapshot): CircuitSnapshot {
  return {
    powerOn: c.powerOn,
    switches: [...c.switches],
    clock: { ...c.clock },
    pulse: { ...c.pulse },
    placedICs: c.placedICs.map((ic) => ({
      ...ic,
      placement: { ...ic.placement },
    })),
    wires: c.wires.map((w) => ({
      ...w,
      controlOffset: w.controlOffset ? { ...w.controlOffset } : undefined,
    })),
  };
}

function cloneCircuitSignalsOnly(c: CircuitSnapshot): CircuitSnapshot {
  return {
    powerOn: c.powerOn,
    switches: [...c.switches],
    clock: { ...c.clock },
    pulse: { ...c.pulse },
    placedICs: c.placedICs,
    wires: c.wires,
  };
}

const initialProject = createNewProject('Lab Bench 01', 'LogicBench Digital Trainer Circuit');

const emptySimulation: SimulationSnapshot = {
  simTimeNs: 0,
  powerOn: true,
  terminalStates: {},
  ledStates: Array(16).fill('Z'),
  displays: {
    DISP1: {
      caLevel: 1,
      segments: { a: false, b: false, c: false, d: false, e: false, f: false, g: false, dp: false },
      pinLevels: { a: 'Z', b: 'Z', c: 'Z', d: 'Z', e: 'Z', f: 'Z', g: 'Z', dp: 'Z', CA: 1 },
    },
    DISP2: {
      caLevel: 1,
      segments: { a: false, b: false, c: false, d: false, e: false, f: false, g: false, dp: false },
      pinLevels: { a: 'Z', b: 'Z', c: 'Z', d: 'Z', e: 'Z', f: 'Z', g: 'Z', dp: 'Z', CA: 1 },
    },
  },
  icStates: {},
  diagnostics: [],
  netCount: 0,
};

let autoSaveTimer: ReturnType<typeof setTimeout> | null = null;
let autoSavePendingProject: ProjectDocument | null = null;
let simStepSequence = 0;

function scheduleAutoSave(
  getState: () => LabState,
  setState: (partial: Partial<LabState>) => void
) {
  autoSavePendingProject = getState().project;
  if (autoSaveTimer) clearTimeout(autoSaveTimer);
  autoSaveTimer = setTimeout(() => {
    autoSaveTimer = null;
    const projectToSave = autoSavePendingProject ?? getState().project;
    autoSavePendingProject = null;
    void saveProjectToStorage(projectToSave, { reason: 'autosave' }).then(async (res) => {
      setState({ lastSaveResult: res });
      const [recentProjects, projectRevisions] = await Promise.all([
        listStoredProjects(),
        listProjectRevisions(),
      ]);
      setState({ recentProjects, projectRevisions });
    });
  }, 800);
}

async function flushPendingAutoSave(
  setState: (partial: Partial<LabState>) => void
): Promise<void> {
  if (autoSaveTimer) {
    clearTimeout(autoSaveTimer);
    autoSaveTimer = null;
  }
  const projectToSave = autoSavePendingProject;
  autoSavePendingProject = null;
  if (projectToSave) {
    const res = await saveProjectToStorage(projectToSave, { reason: 'autosave' });
    setState({ lastSaveResult: res });
  }
}

async function runSimulationStepForCircuit(
  circuit: CircuitSnapshot,
  setState: (partial: Partial<LabState>) => void
): Promise<SimulationSnapshot> {
  const seq = ++simStepSequence;
  const snapshot = await simRunner.step(cloneCircuit(circuit));
  if (seq === simStepSequence) {
    setState({ simulation: snapshot });
  }
  return snapshot;
}

interface CommitOptions {
  pushHistory?: boolean;
  preserveTopologyRefs?: boolean;
  skipAutoSave?: boolean;
}

export const useLabStore = create<LabState>((set, get) => {
  const commitCircuitChange = (
    updater: (prev: CircuitSnapshot) => CircuitSnapshot,
    optionsOrPushHistory: boolean | CommitOptions = true
  ): Promise<SimulationSnapshot> => {
    const opts: CommitOptions =
      typeof optionsOrPushHistory === 'boolean'
        ? { pushHistory: optionsOrPushHistory }
        : optionsOrPushHistory;
    const pushHistory = opts.pushHistory ?? true;
    const preserveTopologyRefs = opts.preserveTopologyRefs ?? false;
    const skipAutoSave = opts.skipAutoSave ?? false;

    const st = get();
    const prevCircuit = st.project.circuit;
    const workingCopy = preserveTopologyRefs
      ? cloneCircuitSignalsOnly(prevCircuit)
      : cloneCircuit(prevCircuit);
    const nextCircuit = updater(workingCopy);
    const nextProject: ProjectDocument = {
      ...st.project,
      updatedAt: skipAutoSave ? st.project.updatedAt : new Date().toISOString(),
      circuit: nextCircuit,
    };

    set({
      project: nextProject,
      undoStack: pushHistory ? [...st.undoStack.slice(-39), cloneCircuit(prevCircuit)] : st.undoStack,
      redoStack: pushHistory ? [] : st.redoStack,
    });

    if (!skipAutoSave) {
      scheduleAutoSave(get, set);
    }
    return runSimulationStepForCircuit(nextCircuit, set);
  };

  const initialThemeMode = readStoredThemeMode();
  const initialResolvedTheme = resolveThemeMode(initialThemeMode, getSystemPrefersDark());

  return {
    activeView: typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('autostart') === '1'
      ? 'workspace'
      : 'dashboard',
    themeMode: initialThemeMode,
    resolvedTheme: initialResolvedTheme,
    project: initialProject,
    recentProjects: [],
    projectRevisions: [],
    lastSaveResult: null,
    previousStudentProjectId: null,
    simulation: emptySimulation,
    undoStack: [],
    redoStack: [],

    selectedWireColor: 'yellow',
    wiringFrom: null,
    selectedWireId: null,
    selectedWireIds: [],
    pendingInsertIC: null,
    targetInsertSocketId: null,
    selectedICInstanceId: null,
    placementError: null,
    activeExperimentId: 'exp-01',
    activeExperimentPartId: null,
    loadedExperimentId: null,
    loadedExperimentPartId: null,
    loadedExperimentNonce: 0,

    setActiveView: (view) =>
      set((state) => ({
        activeView: view,
        targetInsertSocketId: view === 'workspace' ? state.targetInsertSocketId : null,
      })),
    setThemeMode: (mode) => {
      const resolved = resolveThemeMode(mode, getSystemPrefersDark());
      persistThemeMode(mode);
      applyThemeToDocument(resolved);
      set({ themeMode: mode, resolvedTheme: resolved });
    },
    syncSystemTheme: (prefersDark) => {
      const st = get();
      if (st.themeMode !== 'system') return;
      const resolved = resolveThemeMode('system', prefersDark);
      applyThemeToDocument(resolved);
      if (st.resolvedTheme !== resolved) {
        set({ resolvedTheme: resolved });
      }
    },
    openLibraryForSocket: (socketId) =>
      set({
        targetInsertSocketId: socketId,
        pendingInsertIC: null,
        placementError: null,
        wiringFrom: null,
      }),
    clearTargetInsertSocket: () => set({ targetInsertSocketId: null }),
    setSelectedWireColor: (color) => set({ selectedWireColor: color }),
    setPendingInsertIC: (partNumber) => set({ pendingInsertIC: partNumber, placementError: null }),
    setSelectedICInstanceId: (id) => set({ selectedICInstanceId: id }),
    setSelectedWireId: (id) => set({ selectedWireId: id, selectedWireIds: id ? [id] : [] }),
    setSelectedWireIds: (ids) => {
      const unique = Array.from(new Set(ids));
      set({ selectedWireIds: unique, selectedWireId: unique[0] ?? null });
    },
    toggleSelectedWireId: (id) => {
      const st = get();
      const exists = st.selectedWireIds.includes(id);
      const next = exists
        ? st.selectedWireIds.filter((wId) => wId !== id)
        : [...st.selectedWireIds, id];
      set({ selectedWireIds: next, selectedWireId: next[0] ?? null });
    },
    clearPlacementError: () => set({ placementError: null }),

    togglePower: () => {
      void commitCircuitChange(
        (c) => {
          c.powerOn = !c.powerOn;
          if (!c.powerOn) {
            c.clock.autoRunning = false;
            c.pulse.running = false;
          }
          return c;
        },
        { pushHistory: false, preserveTopologyRefs: true }
      );
    },

    toggleSwitch: (index) => {
      if (index < 0 || index >= 16) return;
      void commitCircuitChange(
        (c) => {
          c.switches[index] = c.switches[index] === 1 ? 0 : 1;
          return c;
        },
        { pushHistory: true, preserveTopologyRefs: true }
      );
    },

    setSwitchesBatch: (updates) => {
      return commitCircuitChange(
        (c) => {
          for (const [k, v] of Object.entries(updates)) {
            const idx = Number(k);
            if (idx >= 0 && idx < 16) c.switches[idx] = v;
          }
          return c;
        },
        { pushHistory: true, preserveTopologyRefs: true }
      );
    },

    setClockMode: (mode) => {
      void commitCircuitChange(
        (c) => {
          c.clock.mode = mode;
          if (mode !== 'auto') c.clock.autoRunning = false;
          return c;
        },
        { pushHistory: false, preserveTopologyRefs: true }
      );
    },

    setClockFrequency: (hz) => {
      void commitCircuitChange(
        (c) => {
          c.clock.frequencyHz = Math.max(0.25, Math.min(20, hz));
          return c;
        },
        { pushHistory: false, preserveTopologyRefs: true }
      );
    },

    setClockDutyCycle: (pct) => {
      void commitCircuitChange(
        (c) => {
          c.clock.dutyCyclePercent = Math.max(10, Math.min(90, pct));
          return c;
        },
        { pushHistory: false, preserveTopologyRefs: true }
      );
    },

    triggerManualClockPress: (pressed) => {
      return commitCircuitChange(
        (c) => {
          if (!c.powerOn) return c;
          c.clock.level = pressed ? 1 : 0;
          return c;
        },
        { pushHistory: false, preserveTopologyRefs: true, skipAutoSave: true }
      );
    },

    triggerSingleStepClock: () => {
      return commitCircuitChange(
        (c) => {
          if (!c.powerOn) return c;
          c.clock.level = c.clock.level === 1 ? 0 : 1;
          return c;
        },
        { pushHistory: false, preserveTopologyRefs: true, skipAutoSave: true }
      );
    },

    toggleAutoClock: () => {
      void commitCircuitChange(
        (c) => {
          if (!c.powerOn) return c;
          c.clock.mode = 'auto';
          c.clock.autoRunning = !c.clock.autoRunning;
          return c;
        },
        { pushHistory: false, preserveTopologyRefs: true }
      );
    },

    tickAutoClockLevel: (nextLevel) => {
      const st = get();
      if (!st.project.circuit.powerOn || !st.project.circuit.clock.autoRunning) return;
      if (st.project.circuit.clock.level === nextLevel) return;
      void commitCircuitChange(
        (c) => {
          c.clock.level = nextLevel;
          return c;
        },
        { pushHistory: false, preserveTopologyRefs: true, skipAutoSave: true }
      );
    },

    togglePulseGenerator: () => {
      void commitCircuitChange(
        (c) => {
          if (!c.powerOn) return c;
          c.pulse.running = !c.pulse.running;
          if (!c.pulse.running) c.pulse.level = 0;
          return c;
        },
        { pushHistory: false, preserveTopologyRefs: true }
      );
    },

    setPulseFrequency: (hz) => {
      void commitCircuitChange(
        (c) => {
          c.pulse.frequencyHz = Math.max(0.5, Math.min(25, hz));
          return c;
        },
        { pushHistory: false, preserveTopologyRefs: true }
      );
    },

    setPulseDutyCycle: (pct) => {
      void commitCircuitChange(
        (c) => {
          c.pulse.dutyCyclePercent = Math.max(10, Math.min(90, pct));
          return c;
        },
        { pushHistory: false, preserveTopologyRefs: true }
      );
    },

    tickPulseLevel: (nextLevel) => {
      const st = get();
      if (!st.project.circuit.powerOn || !st.project.circuit.pulse.running) return;
      if (st.project.circuit.pulse.level === nextLevel) return;
      void commitCircuitChange(
        (c) => {
          c.pulse.level = nextLevel;
          return c;
        },
        { pushHistory: false, preserveTopologyRefs: true, skipAutoSave: true }
      );
    },

    insertIC: (partNumber, target) => {
      const def = getICDefinition(partNumber);
      if (!def) {
        const error = `Unknown IC part number: ${partNumber}`;
        set({ placementError: error });
        return { ok: false, error };
      }

      const st = get();
      if (target.kind === 'zif') {
        const compat = canInsertIntoZif(partNumber, target.socketId);
        if (!compat.ok) {
          set({ placementError: compat.reason ?? 'Incompatible socket.' });
          return { ok: false, error: compat.reason };
        }
        const occupied = st.project.circuit.placedICs.find(
          (p) => p.placement.kind === 'zif' && p.placement.socketId === target.socketId
        );
        if (occupied) {
          const error = `${target.socketId} already holds ${occupied.partNumber}. Remove it first before inserting ${partNumber}.`;
          set({ placementError: error });
          return { ok: false, error };
        }
      } else {
        const existingBB = st.project.circuit.placedICs
          .filter((p): p is PlacedIC & { placement: { kind: 'breadboard'; startCol: number } } =>
            p.placement.kind === 'breadboard'
          )
          .map((p) => ({
            instanceId: p.instanceId,
            partNumber: p.partNumber,
            startCol: p.placement.startCol,
          }));
        const compat = canPlaceOnBreadboard(partNumber, target.startCol, existingBB);
        if (!compat.ok) {
          set({ placementError: compat.reason ?? 'Invalid breadboard placement.' });
          return { ok: false, error: compat.reason };
        }
      }

      const instanceId = `ic_${partNumber}_${Date.now().toString(36)}`;
      void commitCircuitChange((c) => {
        c.placedICs.push({
          instanceId,
          partNumber,
          placement: target,
        });
        return c;
      });
      set({
        pendingInsertIC: null,
        targetInsertSocketId: null,
        selectedICInstanceId: instanceId,
        placementError: null,
      });
      return { ok: true };
    },

    moveICToSocket: (instanceId, targetSocketId) => {
      const st = get();
      const ic = st.project.circuit.placedICs.find((p) => p.instanceId === instanceId);
      if (!ic) return { ok: false, error: 'IC not found.' };
      if (ic.placement.kind === 'zif' && ic.placement.socketId === targetSocketId) {
        return { ok: true };
      }
      const compat = canInsertIntoZif(ic.partNumber, targetSocketId);
      if (!compat.ok) {
        set({ placementError: compat.reason ?? 'Incompatible socket.' });
        return { ok: false, error: compat.reason };
      }
      const occupied = st.project.circuit.placedICs.find(
        (p) => p.instanceId !== instanceId && p.placement.kind === 'zif' && p.placement.socketId === targetSocketId
      );
      if (occupied) {
        const error = `${targetSocketId} already holds ${occupied.partNumber}.`;
        set({ placementError: error });
        return { ok: false, error };
      }
      void commitCircuitChange((c) => {
        const target = c.placedICs.find((p) => p.instanceId === instanceId);
        if (target) {
          target.placement = { kind: 'zif', socketId: targetSocketId };
        }
        return c;
      });
      set({ selectedICInstanceId: instanceId, placementError: null });
      return { ok: true };
    },

    removeIC: (instanceId) => {
      void commitCircuitChange((c) => {
        c.placedICs = c.placedICs.filter((ic) => ic.instanceId !== instanceId);
        return c;
      });
      if (get().selectedICInstanceId === instanceId) {
        set({ selectedICInstanceId: null });
      }
    },

    startOrCompleteWiring: (terminalId) => {
      const st = get();
      if (!st.wiringFrom) {
        set({ wiringFrom: terminalId, selectedWireId: null, selectedWireIds: [], placementError: null });
        return;
      }
      if (st.wiringFrom === terminalId) {
        set({ wiringFrom: null });
        return;
      }

      const from = st.wiringFrom;
      const to = terminalId;
      // Check if exact identical wire already exists
      const duplicate = st.project.circuit.wires.find(
        (w) => (w.from === from && w.to === to) || (w.from === to && w.to === from)
      );
      if (duplicate) {
        set({ wiringFrom: null, selectedWireId: duplicate.id, selectedWireIds: [duplicate.id] });
        return;
      }

      const kind: Wire['kind'] =
        from.startsWith('BB:') && to.startsWith('BB:') ? 'jumper' : 'patch-cord';

      const newWire: Wire = {
        id: `wire_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        from,
        to,
        color: st.selectedWireColor,
        kind,
      };

      void commitCircuitChange((c) => {
        c.wires.push(newWire);
        return c;
      });
      set({ wiringFrom: null, selectedWireId: newWire.id, selectedWireIds: [newWire.id] });
    },

    cancelWiring: () => set({ wiringFrom: null }),

    removeWire: (wireId) => {
      void commitCircuitChange((c) => {
        c.wires = c.wires.filter((w) => w.id !== wireId);
        return c;
      });
      const st = get();
      const nextIds = st.selectedWireIds.filter((id) => id !== wireId);
      set({
        selectedWireIds: nextIds,
        selectedWireId: nextIds[0] ?? null,
      });
    },

    removeWires: (wireIds) => {
      if (wireIds.length === 0) return;
      const idSet = new Set(wireIds);
      void commitCircuitChange((c) => {
        c.wires = c.wires.filter((w) => !idSet.has(w.id));
        return c;
      });
      const st = get();
      const nextIds = st.selectedWireIds.filter((id) => !idSet.has(id));
      set({
        selectedWireIds: nextIds,
        selectedWireId: nextIds[0] ?? null,
      });
    },

    updateWireOffset: (wireId, dx, dy) => {
      const clampedDx = Math.max(-950, Math.min(950, Math.round(dx)));
      const clampedDy = Math.max(-950, Math.min(950, Math.round(dy)));
      const st = get();
      const prevCircuit = st.project.circuit;
      let changed = false;
      const nextWires = prevCircuit.wires.map((w) => {
        if (w.id !== wireId) return w;
        if (w.controlOffset?.dx === clampedDx && w.controlOffset?.dy === clampedDy) return w;
        changed = true;
        return { ...w, controlOffset: { dx: clampedDx, dy: clampedDy } };
      });
      if (!changed) return;

      const nextCircuit: CircuitSnapshot = {
        ...prevCircuit,
        wires: nextWires,
      };
      set({
        project: {
          ...st.project,
          updatedAt: new Date().toISOString(),
          circuit: nextCircuit,
        },
      });
      scheduleAutoSave(get, set);
    },

    undo: () => {
      const st = get();
      if (st.undoStack.length === 0) return;
      const previous = st.undoStack[st.undoStack.length - 1];
      const nextUndo = st.undoStack.slice(0, -1);
      const nextRedo = [...st.redoStack, cloneCircuit(st.project.circuit)];
      set({
        project: {
          ...st.project,
          updatedAt: new Date().toISOString(),
          circuit: previous,
        },
        undoStack: nextUndo,
        redoStack: nextRedo,
        wiringFrom: null,
        selectedWireId: null,
        selectedWireIds: [],
      });
      void runSimulationStepForCircuit(previous, set);
      scheduleAutoSave(get, set);
    },

    redo: () => {
      const st = get();
      if (st.redoStack.length === 0) return;
      const next = st.redoStack[st.redoStack.length - 1];
      const nextRedo = st.redoStack.slice(0, -1);
      const nextUndo = [...st.undoStack, cloneCircuit(st.project.circuit)];
      set({
        project: {
          ...st.project,
          updatedAt: new Date().toISOString(),
          circuit: next,
        },
        undoStack: nextUndo,
        redoStack: nextRedo,
        wiringFrom: null,
        selectedWireId: null,
        selectedWireIds: [],
      });
      void runSimulationStepForCircuit(next, set);
      scheduleAutoSave(get, set);
    },

    resetCircuit: () => {
      const st = get();
      if (st.project.circuit.placedICs.length > 0 || st.project.circuit.wires.length > 0) {
        void recordProjectRevision(st.project, 'before-reset').then(() =>
          st.refreshRecentProjects()
        );
      }
      void simRunner.reset();
      void commitCircuitChange(() => createEmptyCircuit());
      set({
        wiringFrom: null,
        selectedWireId: null,
        selectedWireIds: [],
        selectedICInstanceId: null,
        pendingInsertIC: null,
        targetInsertSocketId: null,
        placementError: null,
        loadedExperimentId: null,
        loadedExperimentPartId: null,
      });
    },

    newProject: (name) => {
      const st = get();
      void flushPendingAutoSave(set);
      if (st.project.circuit.placedICs.length > 0 || st.project.circuit.wires.length > 0) {
        void saveProjectToStorage(st.project, { reason: 'autosave' });
      }
      void simRunner.reset();
      const doc = createNewProject(name);
      set({
        project: doc,
        undoStack: [],
        redoStack: [],
        wiringFrom: null,
        selectedWireId: null,
        selectedWireIds: [],
        selectedICInstanceId: null,
        pendingInsertIC: null,
        targetInsertSocketId: null,
        placementError: null,
        loadedExperimentId: null,
        loadedExperimentPartId: null,
        activeView: 'workspace',
      });
      void runSimulationStepForCircuit(doc.circuit, set);
      void saveProjectToStorage(doc, { reason: 'manual-save' }).then((res) => {
        set({ lastSaveResult: res });
        return get().refreshRecentProjects();
      });
    },

    renameProject: (name) => {
      const st = get();
      const updated = { ...st.project, name, updatedAt: new Date().toISOString() };
      set({ project: updated });
      scheduleAutoSave(get, set);
    },

    saveCurrentProject: async () => {
      await flushPendingAutoSave(set);
      const st = get();
      const res = await saveProjectToStorage(st.project, { reason: 'manual-save' });
      set({ lastSaveResult: res });
      await st.refreshRecentProjects();
      return res;
    },

    refreshRecentProjects: async () => {
      const [list, revisions] = await Promise.all([
        listStoredProjects(),
        listProjectRevisions(),
      ]);
      set({ recentProjects: list, projectRevisions: revisions });
    },

    openProjectById: async (id) => {
      await flushPendingAutoSave(set);
      const st = get();
      if (
        st.project.id !== id &&
        (st.project.circuit.placedICs.length > 0 || st.project.circuit.wires.length > 0)
      ) {
        await saveProjectToStorage(st.project, { reason: 'autosave' });
      }
      const loaded = await loadProjectById(id);
      if (!loaded) return;
      await simRunner.reset();
      set({
        project: loaded,
        undoStack: [],
        redoStack: [],
        wiringFrom: null,
        selectedWireId: null,
        selectedWireIds: [],
        selectedICInstanceId: loaded.circuit.placedICs[0]?.instanceId ?? null,
        loadedExperimentId: loaded.activeExperimentId ?? null,
        loadedExperimentPartId: null,
        activeView: 'workspace',
      });
      await runSimulationStepForCircuit(loaded.circuit, set);
      await get().refreshRecentProjects();
    },

    restoreRevisionById: async (revisionId) => {
      await flushPendingAutoSave(set);
      const restored = await restoreProjectRevision(revisionId);
      if (!restored) return null;
      await simRunner.reset();
      set({
        project: restored,
        undoStack: [],
        redoStack: [],
        wiringFrom: null,
        selectedWireId: null,
        selectedWireIds: [],
        selectedICInstanceId: restored.circuit.placedICs[0]?.instanceId ?? null,
        loadedExperimentId: restored.activeExperimentId ?? null,
        loadedExperimentPartId: null,
        activeView: 'workspace',
      });
      await get().refreshRecentProjects();
      await runSimulationStepForCircuit(restored.circuit, set);
      return restored;
    },

    importProjectDocument: async (doc, options) => {
      await flushPendingAutoSave(set);
      const st = get();
      // Persist current bench if it has work before switching to imported project
      if (st.project.circuit.placedICs.length > 0 || st.project.circuit.wires.length > 0) {
        await saveProjectToStorage(st.project, { reason: 'import' });
      }

      const existing = await listStoredProjects();
      const mode = options?.mode ?? 'copy';
      const targetDoc =
        mode === 'copy' ? prepareImportedProjectAsCopy(doc, existing) : doc;

      await simRunner.reset();
      set({
        project: targetDoc,
        undoStack: [],
        redoStack: [],
        wiringFrom: null,
        selectedWireId: null,
        selectedWireIds: [],
        selectedICInstanceId: targetDoc.circuit.placedICs[0]?.instanceId ?? null,
        loadedExperimentId: targetDoc.activeExperimentId ?? null,
        loadedExperimentPartId: null,
        activeView: 'workspace',
      });
      const saveRes = await saveProjectToStorage(targetDoc, { reason: 'import' });
      set({ lastSaveResult: saveRes });
      await get().refreshRecentProjects();
      await runSimulationStepForCircuit(targetDoc.circuit, set);
      return saveRes;
    },

    deleteStoredProject: async (id) => {
      await deleteProjectById(id);
      await get().refreshRecentProjects();
    },

    setActiveExperimentId: (id) => set({ activeExperimentId: id, activeExperimentPartId: null }),
    setActiveExperimentPartId: (partId) => set({ activeExperimentPartId: partId }),

    updateExperimentNotes: (expId, observedNotes, finalResult) => {
      const st = get();
      const updated: ProjectDocument = {
        ...st.project,
        updatedAt: new Date().toISOString(),
        experimentNotes: {
          ...(st.project.experimentNotes ?? {}),
          [expId]: { observedNotes, finalResult },
        },
      };
      set({ project: updated });
      scheduleAutoSave(get, set);
    },

    loadPrebuiltCircuit: async (name, description, preset, experimentId, partId, options) => {
      await flushPendingAutoSave(set);
      const st = get();
      const currentHasWork =
        st.project.circuit.placedICs.length > 0 || st.project.circuit.wires.length > 0;
      const isCurrentPresetProject = st.project.id.startsWith('proj_preset_');

      // Always save the student's current work and record a revision before opening a reference preset,
      // and open the reference preset in its own separate project so the student's circuit is never replaced.
      let nextPreviousStudentProjectId = st.previousStudentProjectId;
      if (currentHasWork && !isCurrentPresetProject) {
        await recordProjectRevision(st.project, 'before-preset');
        await saveProjectToStorage(st.project, { reason: 'before-preset' });
        nextPreviousStudentProjectId = st.project.id;
      }

      await simRunner.reset();
      const now = new Date().toISOString();
      const nextCircuit = buildCircuitFromExperimentPreset(preset);
      const presetProjectId = partId
        ? `proj_preset_${partId}`
        : generateProjectId('proj_preset');

      const nextProject: ProjectDocument = {
        schema: 'logicbench-project/v1',
        id: presetProjectId,
        name,
        description,
        createdAt: now,
        updatedAt: now,
        activeExperimentId: experimentId ?? st.activeExperimentId,
        circuit: nextCircuit,
        experimentNotes: st.project.experimentNotes ?? {},
      };

      set({
        project: nextProject,
        previousStudentProjectId: nextPreviousStudentProjectId,
        activeExperimentId: experimentId ?? st.activeExperimentId,
        activeExperimentPartId: partId ?? st.activeExperimentPartId,
        loadedExperimentId: experimentId ?? null,
        loadedExperimentPartId: partId ?? null,
        loadedExperimentNonce: st.loadedExperimentNonce + 1,
        undoStack: [],
        redoStack: [],
        wiringFrom: null,
        selectedWireId: null,
        selectedWireIds: [],
        selectedICInstanceId: nextCircuit.placedICs[0]?.instanceId ?? null,
        pendingInsertIC: null,
        targetInsertSocketId: null,
        placementError: null,
        activeView: options?.stayInView ? st.activeView : 'workspace',
      });
      await runSimulationStepForCircuit(nextCircuit, set);
      const saveRes = await saveProjectToStorage(nextProject, { reason: 'before-preset' });
      set({ lastSaveResult: saveRes });
      await get().refreshRecentProjects();
    },
  };
});

export function getZifOccupant(placedICs: PlacedIC[], socketId: ZIFSocketId): PlacedIC | undefined {
  return placedICs.find(
    (p) => p.placement.kind === 'zif' && p.placement.socketId === socketId
  );
}
