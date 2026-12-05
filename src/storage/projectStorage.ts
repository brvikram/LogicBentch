import {
  canInsertIntoZif,
  canPlaceOnBreadboard,
  getICDefinition,
} from '../ic-library';
import { getAllTrainerTerminals } from '../simulation/netlist';
import {
  CircuitSnapshot,
  ClockConfig,
  PlacedIC,
  ProjectDocument,
  ProjectRevision,
  PulseConfig,
  SaveProjectResult,
  Wire,
  WireColor,
  ZIFSocketId,
} from '../types/circuit';

const DB_NAME = 'LogicBenchDB';
const DB_VERSION = 2;
const STORE_PROJECTS = 'projects';
const STORE_REVISIONS = 'project_revisions';
const LS_FALLBACK_KEY = 'logicbench_projects_v1';
const LS_REVISIONS_FALLBACK_KEY = 'logicbench_revisions_v1';

export const MAX_PROJECT_FILE_BYTES = 512 * 1024; // 512 KB hard ceiling
export const MAX_PLACED_ICS = 16;
export const MAX_WIRES = 250;
export const MAX_REVISIONS_PER_PROJECT = 15;
export const MAX_TOTAL_REVISIONS = 100;

const VALID_ZIF_SOCKETS = new Set<ZIFSocketId>(['ZIF1', 'ZIF2', 'ZIF3', 'ZIF4', 'ZIF5']);
const VALID_WIRE_COLORS = new Set<WireColor>(['red', 'black', 'yellow', 'blue', 'green']);
const VALID_WIRE_KINDS = new Set<Wire['kind']>(['patch-cord', 'jumper']);
const VALID_CLOCK_MODES = new Set<ClockConfig['mode']>(['manual', 'auto', 'single-step']);

let cachedValidTerminals: Set<string> | null = null;
function getValidTerminalSet(): Set<string> {
  if (!cachedValidTerminals) {
    cachedValidTerminals = new Set<string>(getAllTrainerTerminals());
  }
  return cachedValidTerminals;
}

export function isValidTerminalId(terminalId: unknown): terminalId is string {
  return typeof terminalId === 'string' && getValidTerminalSet().has(terminalId);
}

export function createEmptyCircuit(): CircuitSnapshot {
  return {
    powerOn: true,
    switches: Array(16).fill(0) as (0 | 1)[],
    clock: {
      mode: 'manual',
      autoRunning: false,
      frequencyHz: 1,
      dutyCyclePercent: 50,
      level: 0,
    },
    pulse: {
      running: false,
      frequencyHz: 2,
      dutyCyclePercent: 50,
      level: 0,
    },
    placedICs: [],
    wires: [],
  };
}

export function generateProjectId(prefix = 'proj'): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createNewProject(
  name = 'Untitled Trainer Circuit',
  description = 'LogicBench digital electronics laboratory workspace'
): ProjectDocument {
  const now = new Date().toISOString();
  return {
    schema: 'logicbench-project/v1',
    id: generateProjectId('proj'),
    name,
    description,
    createdAt: now,
    updatedAt: now,
    circuit: createEmptyCircuit(),
    experimentNotes: {},
  };
}

export function serializeProject(project: ProjectDocument): string {
  return JSON.stringify(project, null, 2);
}

/**
 * Validates file size and basic metadata BEFORE reading the file contents into memory.
 */
export function validateImportFileMeta(file: {
  name?: string;
  size: number;
  type?: string;
}): { ok: boolean; error?: string } {
  if (!file || typeof file.size !== 'number' || Number.isNaN(file.size)) {
    return { ok: false, error: 'Invalid file reference.' };
  }
  if (file.size <= 0) {
    return { ok: false, error: 'Project file is empty (0 bytes).' };
  }
  if (file.size > MAX_PROJECT_FILE_BYTES) {
    return {
      ok: false,
      error: `Project file size (${Math.ceil(file.size / 1024)} KB) exceeds the ${Math.round(
        MAX_PROJECT_FILE_BYTES / 1024
      )} KB limit.`,
    };
  }
  return { ok: true };
}

/**
 * Safely reads a Blob/File only after verifying its size ceiling, bounded by a slice
 * of MAX_PROJECT_FILE_BYTES + 1 bytes so oversized streams can never exhaust memory.
 */
export async function readAndValidateProjectFile(
  file: Blob & { name?: string }
): Promise<{
  ok: boolean;
  project?: ProjectDocument;
  error?: string;
}> {
  const metaCheck = validateImportFileMeta(file);
  if (!metaCheck.ok) {
    return { ok: false, error: metaCheck.error };
  }

  const boundedBlob = file.slice(0, MAX_PROJECT_FILE_BYTES + 1);
  const text = await boundedBlob.text();
  if (text.length > MAX_PROJECT_FILE_BYTES) {
    return {
      ok: false,
      error: `Project file content exceeds the ${Math.round(MAX_PROJECT_FILE_BYTES / 1024)} KB limit.`,
    };
  }
  return parseAndValidateProject(text);
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function isValidIsoTimestamp(val: unknown): val is string {
  return typeof val === 'string' && val.length >= 10 && val.length <= 64 && !Number.isNaN(Date.parse(val));
}

export function parseAndValidateProject(jsonText: string): {
  ok: boolean;
  project?: ProjectDocument;
  error?: string;
} {
  if (typeof jsonText !== 'string' || !jsonText.trim()) {
    return { ok: false, error: 'Project file is empty.' };
  }

  const byteLen =
    typeof Buffer !== 'undefined'
      ? Buffer.byteLength(jsonText, 'utf8')
      : new TextEncoder().encode(jsonText).byteLength;

  if (byteLen > MAX_PROJECT_FILE_BYTES) {
    return {
      ok: false,
      error: `Project payload size (${Math.ceil(byteLen / 1024)} KB) exceeds maximum limit of ${Math.round(
        MAX_PROJECT_FILE_BYTES / 1024
      )} KB.`,
    };
  }

  try {
    const rawParsed: unknown = JSON.parse(jsonText);
    if (!isPlainObject(rawParsed)) {
      return { ok: false, error: 'Invalid JSON object.' };
    }

    if (rawParsed.schema !== 'logicbench-project/v1') {
      return {
        ok: false,
        error: `Unsupported project schema: ${String(rawParsed.schema ?? 'missing')}. Expected logicbench-project/v1.`,
      };
    }

    // 1. Validate project metadata
    if (rawParsed.id !== undefined) {
      if (
        typeof rawParsed.id !== 'string' ||
        !rawParsed.id.trim() ||
        rawParsed.id.length > 128 ||
        /[\u0000-\u001F]/.test(rawParsed.id)
      ) {
        return { ok: false, error: 'Project metadata id is invalid.' };
      }
    }

    if (rawParsed.name !== undefined) {
      if (
        typeof rawParsed.name !== 'string' ||
        !rawParsed.name.trim() ||
        rawParsed.name.length > 120 ||
        /[\u0000-\u001F]/.test(rawParsed.name)
      ) {
        return {
          ok: false,
          error: 'Project metadata name must be a non-empty string up to 120 characters.',
        };
      }
    }

    if (rawParsed.description !== undefined) {
      if (typeof rawParsed.description !== 'string' || rawParsed.description.length > 1000) {
        return {
          ok: false,
          error: 'Project metadata description must be a string up to 1000 characters.',
        };
      }
    }

    if (rawParsed.createdAt !== undefined && !isValidIsoTimestamp(rawParsed.createdAt)) {
      return { ok: false, error: 'Project metadata createdAt must be a valid ISO timestamp.' };
    }

    if (rawParsed.updatedAt !== undefined && !isValidIsoTimestamp(rawParsed.updatedAt)) {
      return { ok: false, error: 'Project metadata updatedAt must be a valid ISO timestamp.' };
    }

    if (
      rawParsed.activeExperimentId !== undefined &&
      (typeof rawParsed.activeExperimentId !== 'string' ||
        !rawParsed.activeExperimentId.trim() ||
        rawParsed.activeExperimentId.length > 64)
    ) {
      return { ok: false, error: 'Project metadata activeExperimentId is invalid.' };
    }

    const validatedNotes: Record<string, { observedNotes: string; finalResult: string }> = {};
    if (rawParsed.experimentNotes !== undefined) {
      if (!isPlainObject(rawParsed.experimentNotes)) {
        return { ok: false, error: 'Project experimentNotes must be an object.' };
      }
      const noteEntries = Object.entries(rawParsed.experimentNotes);
      if (noteEntries.length > 64) {
        return { ok: false, error: 'Project experimentNotes exceeds maximum entry count (64).' };
      }
      for (const [expKey, noteVal] of noteEntries) {
        if (!expKey || expKey.length > 64 || !isPlainObject(noteVal)) {
          return { ok: false, error: `Malformed experiment note entry for "${expKey}".` };
        }
        if (
          typeof noteVal.observedNotes !== 'string' ||
          noteVal.observedNotes.length > 4000 ||
          typeof noteVal.finalResult !== 'string' ||
          noteVal.finalResult.length > 500
        ) {
          return {
            ok: false,
            error: `Experiment note fields for "${expKey}" must be valid bounded strings.`,
          };
        }
        validatedNotes[expKey] = {
          observedNotes: noteVal.observedNotes,
          finalResult: noteVal.finalResult,
        };
      }
    }

    // 2. Validate circuit container & switches
    if (!isPlainObject(rawParsed.circuit)) {
      return { ok: false, error: 'Project circuit object is missing.' };
    }
    const rawCircuit = rawParsed.circuit;

    if (typeof rawCircuit.powerOn !== 'boolean') {
      return { ok: false, error: 'Circuit powerOn flag must be a boolean.' };
    }

    if (!Array.isArray(rawCircuit.switches) || rawCircuit.switches.length !== 16) {
      return { ok: false, error: 'Project circuit data is malformed (missing 16 switches).' };
    }
    for (let i = 0; i < 16; i++) {
      const sw = rawCircuit.switches[i];
      if (sw !== 0 && sw !== 1) {
        return {
          ok: false,
          error: `Circuit switch SW${i} has invalid state "${String(sw)}" (expected 0 or 1).`,
        };
      }
    }

    // 3. Validate timing values (clock & pulse)
    const defaultCircuit = createEmptyCircuit();
    let validatedClock: ClockConfig = defaultCircuit.clock;
    if (rawCircuit.clock !== undefined) {
      if (!isPlainObject(rawCircuit.clock)) {
        return { ok: false, error: 'Circuit clock configuration must be an object.' };
      }
      const clk = rawCircuit.clock;
      if (!VALID_CLOCK_MODES.has(clk.mode as ClockConfig['mode'])) {
        return {
          ok: false,
          error: `Invalid clock mode "${String(clk.mode)}". Expected manual, auto, or single-step.`,
        };
      }
      if (typeof clk.autoRunning !== 'boolean') {
        return { ok: false, error: 'Clock autoRunning must be a boolean.' };
      }
      if (
        typeof clk.frequencyHz !== 'number' ||
        !Number.isFinite(clk.frequencyHz) ||
        clk.frequencyHz < 0.25 ||
        clk.frequencyHz > 20
      ) {
        return {
          ok: false,
          error: 'Clock frequencyHz must be a finite number between 0.25 Hz and 20 Hz.',
        };
      }
      if (
        typeof clk.dutyCyclePercent !== 'number' ||
        !Number.isFinite(clk.dutyCyclePercent) ||
        clk.dutyCyclePercent < 10 ||
        clk.dutyCyclePercent > 90
      ) {
        return {
          ok: false,
          error: 'Clock dutyCyclePercent must be a finite number between 10% and 90%.',
        };
      }
      if (clk.level !== 0 && clk.level !== 1) {
        return { ok: false, error: 'Clock level must be 0 or 1.' };
      }
      validatedClock = {
        mode: clk.mode as ClockConfig['mode'],
        autoRunning: clk.autoRunning,
        frequencyHz: clk.frequencyHz,
        dutyCyclePercent: clk.dutyCyclePercent,
        level: clk.level,
      };
    }

    let validatedPulse: PulseConfig = defaultCircuit.pulse;
    if (rawCircuit.pulse !== undefined) {
      if (!isPlainObject(rawCircuit.pulse)) {
        return { ok: false, error: 'Circuit pulse configuration must be an object.' };
      }
      const pls = rawCircuit.pulse;
      if (typeof pls.running !== 'boolean') {
        return { ok: false, error: 'Pulse running must be a boolean.' };
      }
      if (
        typeof pls.frequencyHz !== 'number' ||
        !Number.isFinite(pls.frequencyHz) ||
        pls.frequencyHz < 0.5 ||
        pls.frequencyHz > 25
      ) {
        return {
          ok: false,
          error: 'Pulse frequencyHz must be a finite number between 0.5 Hz and 25 Hz.',
        };
      }
      if (
        typeof pls.dutyCyclePercent !== 'number' ||
        !Number.isFinite(pls.dutyCyclePercent) ||
        pls.dutyCyclePercent < 10 ||
        pls.dutyCyclePercent > 90
      ) {
        return {
          ok: false,
          error: 'Pulse dutyCyclePercent must be a finite number between 10% and 90%.',
        };
      }
      if (pls.level !== 0 && pls.level !== 1) {
        return { ok: false, error: 'Pulse level must be 0 or 1.' };
      }
      validatedPulse = {
        running: pls.running,
        frequencyHz: pls.frequencyHz,
        dutyCyclePercent: pls.dutyCyclePercent,
        level: pls.level,
      };
    }

    // 4. Validate device placements (placedICs)
    if (!Array.isArray(rawCircuit.placedICs) || !Array.isArray(rawCircuit.wires)) {
      return { ok: false, error: 'Project circuit data is missing placedICs or wires.' };
    }
    if (rawCircuit.placedICs.length > MAX_PLACED_ICS) {
      return {
        ok: false,
        error: `Circuit contains too many placed ICs (${rawCircuit.placedICs.length} > ${MAX_PLACED_ICS}).`,
      };
    }

    const seenICIds = new Set<string>();
    const occupiedZifSockets = new Set<ZIFSocketId>();
    const breadboardPlaced: Array<{ instanceId: string; partNumber: string; startCol: number }> = [];
    const validatedPlacedICs: PlacedIC[] = [];

    for (let i = 0; i < rawCircuit.placedICs.length; i++) {
      const item = rawCircuit.placedICs[i];
      if (!isPlainObject(item)) {
        return { ok: false, error: `Placed IC at index ${i} is not a valid object.` };
      }
      const { instanceId, partNumber, placement } = item;
      if (typeof instanceId !== 'string' || !instanceId.trim() || instanceId.length > 64) {
        return { ok: false, error: `Placed IC at index ${i} has an invalid instanceId.` };
      }
      if (seenICIds.has(instanceId)) {
        return { ok: false, error: `Duplicate IC instanceId "${instanceId}".` };
      }
      seenICIds.add(instanceId);

      if (typeof partNumber !== 'string' || !getICDefinition(partNumber)) {
        return {
          ok: false,
          error: `Unknown or unsupported IC part number "${String(partNumber)}" at index ${i}.`,
        };
      }

      if (!isPlainObject(placement)) {
        return {
          ok: false,
          error: `Placed IC "${partNumber}" (${instanceId}) is missing placement details.`,
        };
      }

      if (placement.kind === 'zif') {
        const socketId = placement.socketId as ZIFSocketId;
        if (!VALID_ZIF_SOCKETS.has(socketId)) {
          return {
            ok: false,
            error: `Placed IC "${partNumber}" references invalid socket "${String(placement.socketId)}".`,
          };
        }
        if (occupiedZifSockets.has(socketId)) {
          return {
            ok: false,
            error: `Multiple ICs are assigned to the same socket "${socketId}".`,
          };
        }
        const compat = canInsertIntoZif(partNumber, socketId);
        if (!compat.ok) {
          return {
            ok: false,
            error: compat.reason ?? `IC "${partNumber}" is incompatible with socket "${socketId}".`,
          };
        }
        occupiedZifSockets.add(socketId);
        validatedPlacedICs.push({
          instanceId,
          partNumber,
          placement: { kind: 'zif', socketId },
        });
      } else if (placement.kind === 'breadboard') {
        const startCol = placement.startCol;
        if (typeof startCol !== 'number' || !Number.isInteger(startCol)) {
          return {
            ok: false,
            error: `Breadboard placement for "${partNumber}" has invalid startCol.`,
          };
        }
        const compat = canPlaceOnBreadboard(partNumber, startCol, breadboardPlaced);
        if (!compat.ok) {
          return {
            ok: false,
            error: compat.reason ?? `Invalid breadboard placement for "${partNumber}".`,
          };
        }
        breadboardPlaced.push({ instanceId, partNumber, startCol });
        validatedPlacedICs.push({
          instanceId,
          partNumber,
          placement: { kind: 'breadboard', startCol },
        });
      } else {
        return {
          ok: false,
          error: `Placed IC "${partNumber}" has unsupported placement kind "${String(placement.kind)}".`,
        };
      }
    }

    // 5. Validate wire endpoints, colors, kinds, and control offsets
    if (rawCircuit.wires.length > MAX_WIRES) {
      return {
        ok: false,
        error: `Circuit contains too many wires (${rawCircuit.wires.length} > ${MAX_WIRES}).`,
      };
    }

    const seenWireIds = new Set<string>();
    const validatedWires: Wire[] = [];

    for (let i = 0; i < rawCircuit.wires.length; i++) {
      const w = rawCircuit.wires[i];
      if (!isPlainObject(w)) {
        return { ok: false, error: `Wire at index ${i} is not a valid object.` };
      }
      if (typeof w.id !== 'string' || !w.id.trim() || w.id.length > 64) {
        return { ok: false, error: `Wire at index ${i} has an invalid id.` };
      }
      if (seenWireIds.has(w.id)) {
        return { ok: false, error: `Duplicate wire id "${w.id}".` };
      }
      seenWireIds.add(w.id);

      if (!isValidTerminalId(w.from)) {
        return {
          ok: false,
          error: `Wire "${w.id}" has invalid source terminal endpoint "${String(w.from)}".`,
        };
      }
      if (!isValidTerminalId(w.to)) {
        return {
          ok: false,
          error: `Wire "${w.id}" has invalid destination terminal endpoint "${String(w.to)}".`,
        };
      }
      if (w.from === w.to) {
        return {
          ok: false,
          error: `Wire "${w.id}" cannot connect terminal "${w.from}" to itself.`,
        };
      }
      if (!VALID_WIRE_COLORS.has(w.color as WireColor)) {
        return {
          ok: false,
          error: `Wire "${w.id}" has invalid color "${String(w.color)}".`,
        };
      }
      if (!VALID_WIRE_KINDS.has(w.kind as Wire['kind'])) {
        return {
          ok: false,
          error: `Wire "${w.id}" has invalid kind "${String(w.kind)}".`,
        };
      }

      let controlOffset: { dx: number; dy: number } | undefined;
      if (w.controlOffset !== undefined) {
        if (!isPlainObject(w.controlOffset)) {
          return { ok: false, error: `Wire "${w.id}" has malformed controlOffset.` };
        }
        const { dx, dy } = w.controlOffset;
        if (
          typeof dx !== 'number' ||
          !Number.isFinite(dx) ||
          dx < -1000 ||
          dx > 1000 ||
          typeof dy !== 'number' ||
          !Number.isFinite(dy) ||
          dy < -1000 ||
          dy > 1000
        ) {
          return {
            ok: false,
            error: `Wire "${w.id}" controlOffset values must be finite numbers within [-1000, 1000].`,
          };
        }
        controlOffset = { dx, dy };
      }

      validatedWires.push({
        id: w.id,
        from: w.from,
        to: w.to,
        color: w.color as WireColor,
        kind: w.kind as Wire['kind'],
        controlOffset,
      });
    }

    const now = new Date().toISOString();
    const normalized: ProjectDocument = {
      schema: 'logicbench-project/v1',
      id: (rawParsed.id as string | undefined)?.trim() || generateProjectId('proj'),
      name: (rawParsed.name as string | undefined)?.trim() || 'Imported Circuit',
      description: (rawParsed.description as string | undefined) || '',
      createdAt: (rawParsed.createdAt as string | undefined) || now,
      updatedAt: (rawParsed.updatedAt as string | undefined) || now,
      circuit: {
        powerOn: rawCircuit.powerOn,
        switches: [...(rawCircuit.switches as (0 | 1)[])],
        clock: validatedClock,
        pulse: validatedPulse,
        placedICs: validatedPlacedICs,
        wires: validatedWires,
      },
      activeExperimentId: rawParsed.activeExperimentId as string | undefined,
      experimentNotes: validatedNotes,
    };

    return { ok: true, project: normalized };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to parse project JSON.',
    };
  }
}

/**
 * Prepares an imported ProjectDocument as a safe non-destructive copy by default so
 * importing an older export never overwrites newer work with the same project ID.
 */
export function prepareImportedProjectAsCopy(
  doc: ProjectDocument,
  existingProjects: ProjectDocument[] = []
): ProjectDocument {
  const now = new Date().toISOString();
  const baseName = doc.name.replace(/\s*\(Imported Copy(?:\s+\d+)?\)$/i, '').trim() || 'Imported Circuit';
  const existingNames = new Set(existingProjects.map((p) => p.name.trim().toLowerCase()));
  const idCollides = existingProjects.some((p) => p.id === doc.id);
  const nameCollides = existingNames.has(doc.name.trim().toLowerCase());

  let candidateName = doc.name.trim();
  if (idCollides || nameCollides) {
    candidateName = `${baseName} (Imported Copy)`;
    let counter = 2;
    while (existingNames.has(candidateName.toLowerCase())) {
      candidateName = `${baseName} (Imported Copy ${counter})`;
      counter += 1;
    }
  }

  return {
    ...doc,
    id: generateProjectId('proj_import'),
    importedFromId: doc.id,
    name: candidateName,
    createdAt: now,
    updatedAt: now,
  };
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_REVISIONS)) {
        db.createObjectStore(STORE_REVISIONS, { keyPath: 'revisionId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function getLocalFallbackProjects(): ProjectDocument[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function setLocalFallbackProjects(list: ProjectDocument[]): { ok: boolean; error?: string } {
  if (typeof localStorage === 'undefined') {
    return {
      ok: false,
      error: 'Browser storage is unavailable in this environment.',
    };
  }
  try {
    const serialized = JSON.stringify(list);
    localStorage.setItem(LS_FALLBACK_KEY, serialized);
    const verify = localStorage.getItem(LS_FALLBACK_KEY);
    if (verify !== serialized) {
      return {
        ok: false,
        error: 'Browser storage write verification failed.',
      };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Browser storage write failed (${err.message}). Export a .logicbench.json file to avoid data loss.`
          : 'Browser storage quota exceeded.',
    };
  }
}

function getLocalFallbackRevisions(): ProjectRevision[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LS_REVISIONS_FALLBACK_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function setLocalFallbackRevisions(list: ProjectRevision[]): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    localStorage.setItem(LS_REVISIONS_FALLBACK_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

function circuitsDiffer(a: CircuitSnapshot, b: CircuitSnapshot): boolean {
  if (a.powerOn !== b.powerOn) return true;
  if (a.placedICs.length !== b.placedICs.length) return true;
  if (a.wires.length !== b.wires.length) return true;
  return JSON.stringify(a.placedICs) !== JSON.stringify(b.placedICs) ||
    JSON.stringify(a.wires) !== JSON.stringify(b.wires);
}

/**
 * Records a recoverable revision snapshot for a project before an overwrite, reset,
 * preset switch, or significant update.
 */
export async function recordProjectRevision(
  project: ProjectDocument,
  reason: ProjectRevision['reason']
): Promise<ProjectRevision | null> {
  const revision: ProjectRevision = {
    revisionId: `rev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    projectId: project.id,
    projectName: project.name,
    savedAt: new Date().toISOString(),
    reason,
    project: JSON.parse(JSON.stringify(project)) as ProjectDocument,
  };

  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_REVISIONS, 'readwrite');
      tx.objectStore(STORE_REVISIONS).put(revision);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return revision;
  } catch {
    const all = getLocalFallbackRevisions();
    const filteredForProject = all.filter((r) => r.projectId === project.id);
    const others = all.filter((r) => r.projectId !== project.id);
    const nextForProject = [revision, ...filteredForProject].slice(0, MAX_REVISIONS_PER_PROJECT);
    const merged = [...nextForProject, ...others]
      .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
      .slice(0, MAX_TOTAL_REVISIONS);
    if (setLocalFallbackRevisions(merged)) {
      return revision;
    }
    return null;
  }
}

export async function listProjectRevisions(projectId?: string): Promise<ProjectRevision[]> {
  let idbRevisions: ProjectRevision[] = [];
  try {
    const db = await openDB();
    idbRevisions = await new Promise<ProjectRevision[]>((resolve, reject) => {
      const tx = db.transaction(STORE_REVISIONS, 'readonly');
      const req = tx.objectStore(STORE_REVISIONS).getAll();
      req.onsuccess = () => resolve((req.result as ProjectRevision[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    db.close();
  } catch {
    // IndexedDB unavailable; merge with localStorage fallback below
  }

  const fallbackRevisions = getLocalFallbackRevisions();
  const byId = new Map<string, ProjectRevision>();
  for (const rev of [...fallbackRevisions, ...idbRevisions]) {
    if (!rev || !rev.revisionId) continue;
    const prev = byId.get(rev.revisionId);
    if (!prev || rev.savedAt >= prev.savedAt) {
      byId.set(rev.revisionId, rev);
    }
  }

  const allRevisions = Array.from(byId.values());
  const filtered = projectId
    ? allRevisions.filter((r) => r.projectId === projectId)
    : allRevisions;
  return filtered.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export async function restoreProjectRevision(revisionId: string): Promise<ProjectDocument | null> {
  const all = await listProjectRevisions();
  const match = all.find((r) => r.revisionId === revisionId);
  if (!match) return null;
  const restored = prepareImportedProjectAsCopy(match.project, await listStoredProjects());
  restored.name = `${match.projectName} (Restored Revision)`;
  await saveProjectToStorage(restored, { reason: 'manual-save' });
  return restored;
}

export function getProjectFileName(project: ProjectDocument): string {
  const slug = project.name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'logicbench-circuit'}.logicbench.json`;
}

export async function saveProjectFileToDisk(
  project: ProjectDocument
): Promise<'saved' | 'cancelled'> {
  const json = serializeProject(project);
  const fileName = getProjectFileName(project);

  if (typeof window === 'undefined') return 'cancelled';

  const pickerWin = window as Window & {
    showSaveFilePicker?: (options?: {
      suggestedName?: string;
      types?: Array<{
        description?: string;
        accept: Record<string, string[]>;
      }>;
    }) => Promise<{
      createWritable: () => Promise<{
        write: (data: string) => Promise<void>;
        close: () => Promise<void>;
      }>;
    }>;
  };

  if (typeof pickerWin.showSaveFilePicker === 'function') {
    try {
      const handle = await pickerWin.showSaveFilePicker({
        suggestedName: fileName,
        types: [
          {
            description: 'LogicBench Circuit Project (.logicbench.json)',
            accept: { 'application/json': ['.logicbench.json', '.json'] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(json);
      await writable.close();
      return 'saved';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to browser download if blocked (e.g. iframe SecurityError)
    }
  }

  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return 'saved';
}

export async function saveProjectToStorage(
  project: ProjectDocument,
  options?: { reason?: ProjectRevision['reason'] }
): Promise<SaveProjectResult> {
  const stamped: ProjectDocument = {
    ...project,
    updatedAt: new Date().toISOString(),
  };

  // Check if an existing version of this project exists and has a different circuit state;
  // if so, record a recoverable revision before overwriting it.
  let revisionId: string | undefined;
  try {
    const existing = await loadProjectById(stamped.id);
    if (
      existing &&
      (existing.circuit.placedICs.length > 0 || existing.circuit.wires.length > 0) &&
      circuitsDiffer(existing.circuit, stamped.circuit)
    ) {
      const rev = await recordProjectRevision(
        existing,
        options?.reason ?? 'before-overwrite'
      );
      revisionId = rev?.revisionId;
    } else if (options?.reason === 'manual-save') {
      const rev = await recordProjectRevision(stamped, 'manual-save');
      revisionId = rev?.revisionId;
    }
  } catch {
    // Non-fatal revision check
  }

  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      tx.objectStore(STORE_PROJECTS).put(stamped);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    // Keep localStorage fallback reconciled if this project previously existed in fallback
    const fallbackList = getLocalFallbackProjects();
    if (fallbackList.some((p) => p.id === stamped.id)) {
      const updatedFallback = [stamped, ...fallbackList.filter((p) => p.id !== stamped.id)];
      setLocalFallbackProjects(updatedFallback);
    }
    return {
      ok: true,
      backend: 'indexeddb',
      project: stamped,
      revisionId,
    };
  } catch {
    const existing = getLocalFallbackProjects().filter((p) => p.id !== stamped.id);
    existing.unshift(stamped);
    const writeRes = setLocalFallbackProjects(existing);
    if (!writeRes.ok) {
      return {
        ok: false,
        backend: 'none',
        project: stamped,
        error: writeRes.error ?? 'Failed to save project to browser storage.',
      };
    }
    return {
      ok: true,
      backend: 'localstorage',
      project: stamped,
      revisionId,
    };
  }
}

/**
 * Merges projects from IndexedDB and localStorage fallback by id and newest updatedAt
 * so projects saved to localStorage during an IndexedDB outage remain visible and recoverable.
 */
function reconcileProjectLists(
  idbProjects: ProjectDocument[],
  fallbackProjects: ProjectDocument[]
): ProjectDocument[] {
  const byId = new Map<string, ProjectDocument>();
  for (const proj of [...fallbackProjects, ...idbProjects]) {
    if (!proj || !proj.id) continue;
    const prev = byId.get(proj.id);
    if (!prev || (proj.updatedAt ?? '') >= (prev.updatedAt ?? '')) {
      byId.set(proj.id, proj);
    }
  }
  return Array.from(byId.values()).sort((a, b) =>
    (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '')
  );
}

export async function listStoredProjects(): Promise<ProjectDocument[]> {
  let idbList: ProjectDocument[] = [];
  try {
    const db = await openDB();
    idbList = await new Promise<ProjectDocument[]>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const req = tx.objectStore(STORE_PROJECTS).getAll();
      req.onsuccess = () => resolve((req.result as ProjectDocument[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    db.close();
  } catch {
    // IndexedDB unavailable; fallbackProjects below will still be returned
  }

  const fallbackList = getLocalFallbackProjects();
  return reconcileProjectLists(idbList, fallbackList);
}

export async function loadProjectById(id: string): Promise<ProjectDocument | null> {
  let idbFound: ProjectDocument | null = null;
  try {
    const db = await openDB();
    idbFound = await new Promise<ProjectDocument | null>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const req = tx.objectStore(STORE_PROJECTS).get(id);
      req.onsuccess = () => resolve((req.result as ProjectDocument) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
  } catch {
    // IndexedDB unavailable; check fallback below
  }

  const fallbackFound = getLocalFallbackProjects().find((p) => p.id === id) ?? null;
  if (idbFound && fallbackFound) {
    return (fallbackFound.updatedAt ?? '') > (idbFound.updatedAt ?? '')
      ? fallbackFound
      : idbFound;
  }
  return idbFound ?? fallbackFound;
}

export async function deleteProjectById(id: string): Promise<boolean> {
  let idbDeleted = false;
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      tx.objectStore(STORE_PROJECTS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    idbDeleted = true;
  } catch {
    idbDeleted = false;
  }

  // Always remove from localStorage fallback as well so deleted fallback projects never reappear
  const fallbackList = getLocalFallbackProjects();
  let lsDeleted = true;
  if (fallbackList.some((p) => p.id === id)) {
    const filtered = fallbackList.filter((p) => p.id !== id);
    lsDeleted = setLocalFallbackProjects(filtered).ok;
  }

  return idbDeleted || lsDeleted;
}
