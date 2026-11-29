import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cpu,
  Info,
  Play,
  Search,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { MANUAL_EXPERIMENTS } from '../experiments/templates';
import { useLabStore } from '../store/useLabStore';
import {
  ExperimentGroup,
  ExperimentTableRow,
  ExperimentTruthTableSection,
  LogicLevel,
  SevenSegmentDigitState,
} from '../types/circuit';
import { LogicText } from './LogicLabel';

const GROUP_FILTERS: Array<{ id: 'all' | ExperimentGroup; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'Combinational Logic', label: 'Combinational' },
  { id: 'Sequential Logic', label: 'Sequential' },
  { id: 'Memory', label: 'Memory' },
];

const DISPLAY_PATTERN_TO_LABEL: Record<string, string> = {
  abcdef: '0',
  bc: '1',
  abdeg: '2',
  abcdg: '3',
  bcfg: '4',
  acdfg: '5',
  cdefg: '6',
  acdefg: '6',
  abc: '7',
  abcdefg: '8',
  abcfg: '9',
  abcdfg: '9',
  '': 'Blank',
};

function decodeSevenSegState(disp: SevenSegmentDigitState): { activeKey: string; label: string } {
  const order = ['a', 'b', 'c', 'd', 'e', 'f', 'g'] as const;
  const activeKey = order.filter((k) => disp.segments[k]).join('');
  const label = DISPLAY_PATTERN_TO_LABEL[activeKey] ?? (activeKey || 'Blank');
  return { activeKey, label };
}

interface RecordedRowCheck {
  observedSummary: string;
  passed: boolean;
}

export const ExperimentsView: React.FC = () => {
  const activeExperimentId = useLabStore((s) => s.activeExperimentId);
  const setActiveExperimentId = useLabStore((s) => s.setActiveExperimentId);
  const activeExperimentPartId = useLabStore((s) => s.activeExperimentPartId);
  const setActiveExperimentPartId = useLabStore((s) => s.setActiveExperimentPartId);
  const setActiveView = useLabStore((s) => s.setActiveView);
  const project = useLabStore((s) => s.project);
  const simulation = useLabStore((s) => s.simulation);
  const setSwitchesBatch = useLabStore((s) => s.setSwitchesBatch);
  const loadPrebuiltCircuit = useLabStore((s) => s.loadPrebuiltCircuit);
  const updateExperimentNotes = useLabStore((s) => s.updateExperimentNotes);

  const [searchQuery, setSearchQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<'all' | ExperimentGroup>('all');
  const [showWiring, setShowWiring] = useState(false);
  const [recordedRows, setRecordedRows] = useState<Record<string, RecordedRowCheck>>({});
  const [runningTableId, setRunningTableId] = useState<string | null>(null);
  const [loadingPreset, setLoadingPreset] = useState(false);

  const filteredExperiments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return MANUAL_EXPERIMENTS.filter((exp) => {
      if (groupFilter !== 'all' && exp.group !== groupFilter) return false;
      if (!q) return true;
      const allPartsText = exp.parts
        .map((p) => `${p.shortTitle} ${p.title} ${p.requiredICs.join(' ')}`)
        .join(' ');
      const haystack = `${exp.expLabel} ${exp.title} ${exp.summary} ${allPartsText}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [searchQuery, groupFilter]);

  const exp =
    MANUAL_EXPERIMENTS.find((e) => e.id === activeExperimentId) ?? MANUAL_EXPERIMENTS[0];

  const part = exp.parts.find((p) => p.id === activeExperimentPartId) ?? exp.parts[0];

  // Collapse wiring details when switching to a different experiment or part
  useEffect(() => {
    setShowWiring(false);
  }, [exp.id, part.id]);

  const savedNote = project.experimentNotes?.[part.id] ?? {
    observedNotes: '',
    finalResult: '',
  };

  const installedPartCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ic of project.circuit.placedICs) {
      counts.set(ic.partNumber, (counts.get(ic.partNumber) ?? 0) + 1);
    }
    return counts;
  }, [project.circuit.placedICs]);

  const expectedProjectName = `${exp.expLabel}: ${part.shortTitle}`;
  const isCircuitLoaded =
    project.name === expectedProjectName &&
    project.circuit.wires.length > 0 &&
    part.requiredICs.every((icPart) => (installedPartCounts.get(icPart) ?? 0) > 0);

  const ensureCircuitLoaded = async (stayInView: boolean) => {
    const latest = useLabStore.getState();
    const alreadyLoaded =
      latest.project.name === expectedProjectName &&
      latest.project.circuit.wires.length > 0 &&
      part.requiredICs.every((icPart) =>
        latest.project.circuit.placedICs.some((p) => p.partNumber === icPart)
      );
    if (alreadyLoaded) {
      if (!stayInView) setActiveView('workspace');
      return;
    }
    await loadPrebuiltCircuit(
      expectedProjectName,
      part.aim,
      part.preset,
      exp.id,
      part.id,
      { stayInView }
    );
  };

  const handleLoadCircuit = async () => {
    setLoadingPreset(true);
    try {
      await loadPrebuiltCircuit(
        expectedProjectName,
        part.aim,
        part.preset,
        exp.id,
        part.id,
        { stayInView: false }
      );
    } finally {
      setLoadingPreset(false);
    }
  };

  const handleTryRowOnTrainer = async (row: ExperimentTableRow) => {
    setLoadingPreset(true);
    try {
      await ensureCircuitLoaded(true);
      if (row.testInputs) {
        const swUpdates: Record<number, 0 | 1> = {};
        for (const [k, v] of Object.entries(row.testInputs)) {
          if (k.startsWith('SW')) {
            const idx = Number(k.slice(2));
            if (!Number.isNaN(idx)) swUpdates[idx] = v;
          }
        }
        setSwitchesBatch(swUpdates);
      }
      setActiveView('workspace');
    } finally {
      setLoadingPreset(false);
    }
  };

  const sampleSingleRow = async (
    tableId: string,
    row: ExperimentTableRow,
    autoLoad = true
  ): Promise<void> => {
    if (!row.testInputs) return;
    if (autoLoad) {
      await ensureCircuitLoaded(true);
    }

    return new Promise((resolve) => {
      const swUpdates: Record<number, 0 | 1> = {};
      for (const [k, v] of Object.entries(row.testInputs ?? {})) {
        if (k.startsWith('SW')) {
          const idx = Number(k.slice(2));
          if (!Number.isNaN(idx)) swUpdates[idx] = v;
        }
      }
      setSwitchesBatch(swUpdates);

      setTimeout(() => {
        const latestSim = useLabStore.getState().simulation;
        const key = `${part.id}:${tableId}:${row.id}`;

        if (row.expectedDisplay !== undefined) {
          const decoded = decodeSevenSegState(latestSim.displays.DISP1);
          const passed = latestSim.powerOn && decoded.label === row.expectedDisplay;
          setRecordedRows((prev) => ({
            ...prev,
            [key]: {
              observedSummary: latestSim.powerOn ? `Display = ${decoded.label}` : 'Power OFF',
              passed,
            },
          }));
          resolve();
          return;
        }

        const expected = row.testExpected ?? {};
        const observedParts: string[] = [];
        let allMatch = latestSim.powerOn && Object.keys(expected).length > 0;
        for (const [k, expVal] of Object.entries(expected)) {
          if (k.startsWith('LED')) {
            const idx = Number(k.slice(3));
            const actual: LogicLevel = latestSim.ledStates[idx] ?? 'Z';
            observedParts.push(`L${idx}=${actual}`);
            if (expVal !== 'X' && actual !== expVal) allMatch = false;
          }
        }

        setRecordedRows((prev) => ({
          ...prev,
          [key]: {
            observedSummary: latestSim.powerOn
              ? observedParts.join(', ') || 'Applied'
              : 'Power OFF',
            passed: allMatch,
          },
        }));
        resolve();
      }, 65);
    });
  };

  const handleRunEntireTable = async (table: ExperimentTruthTableSection) => {
    const testableRows = table.rows.filter((r) => Boolean(r.testInputs));
    if (testableRows.length === 0 || runningTableId) return;
    setRunningTableId(table.id);
    try {
      await ensureCircuitLoaded(true);
      for (const row of testableRows) {
        await sampleSingleRow(table.id, row, false);
      }
    } finally {
      setRunningTableId(null);
    }
  };

  return (
    <main className="flex-1 min-h-0 overflow-hidden bg-[#F1F0EB] text-[#20252B] flex flex-col lg:flex-row">
      {/* Left Sidebar: Clean 12-Experiment Manual Index */}
      <aside className="w-full lg:w-80 border-b lg:border-b-0 lg:border-r border-[#C9C9C3] bg-[#E5E5E1] flex flex-col shrink-0 max-h-64 lg:max-h-none">
        <div className="p-3 border-b border-[#C9C9C3] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-[#456A83]" />
              <h2 className="text-sm font-semibold text-[#20252B]">Lab Manual (12 Exp)</h2>
            </div>
            <span className="text-[11px] font-mono text-[#555C62]">
              {filteredExperiments.length}/{MANUAL_EXPERIMENTS.length}
            </span>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#747C82] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search experiment or IC (7483, RAM)..."
              aria-label="Search lab manual experiments"
              data-testid="experiment-search-input"
              className="w-full pl-8 pr-7 py-1.5 text-xs bg-[#F1F0EB] border border-[#B8B8B1] rounded text-[#20252B] focus:outline-none focus:border-[#456A83]"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear experiment search"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#747C82] hover:text-[#20252B] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1">
            {GROUP_FILTERS.map((g) => {
              const active = groupFilter === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGroupFilter(g.id)}
                  className={`py-0.5 px-2 text-[11px] font-medium rounded border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#303840] text-[#F1F0EB] border-[#20252B]'
                      : 'bg-[#F1F0EB] text-[#303840] border-[#C9C9C3] hover:bg-[#DAD9D3]'
                  }`}
                >
                  {g.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#C9C9C3]" data-testid="experiment-list">
          {filteredExperiments.length === 0 ? (
            <div className="p-4 text-xs text-[#555C62] text-center">
              No experiments match &ldquo;{searchQuery}&rdquo;.
            </div>
          ) : (
            filteredExperiments.map((item) => {
              const active = item.id === exp.id;
              const uniqueICs = Array.from(new Set(item.parts.flatMap((p) => p.requiredICs)));
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`exp-item-${item.id}`}
                  onClick={() => setActiveExperimentId(item.id)}
                  className={`w-full text-left px-3.5 py-2.5 transition-colors cursor-pointer ${
                    active ? 'bg-[#303840] text-[#F1F0EB]' : 'hover:bg-[#DAD9D3] text-[#20252B]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] font-mono font-semibold ${
                        active ? 'text-[#86C49D]' : 'text-[#456A83]'
                      }`}
                    >
                      {item.expLabel}
                    </span>
                    <span
                      className={`text-[10px] font-mono ${
                        active ? 'text-[#A5ACB2]' : 'text-[#747C82]'
                      }`}
                    >
                      {item.manualPages}
                    </span>
                  </div>
                  <div className="text-xs font-semibold mt-0.5 leading-snug">{item.title}</div>
                  <div
                    className={`text-[11px] font-mono mt-0.5 truncate ${
                      active ? 'text-[#D6D5CE]' : 'text-[#555C62]'
                    }`}
                  >
                    ICs: {uniqueICs.join(', ')}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Main Panel: Simple Student Guide + One-Click Prebuilt Circuit */}
      <section className="flex-1 overflow-y-auto p-4 lg:p-6" data-testid="experiment-sheet">
        <div className="max-w-4xl mx-auto space-y-4">
          {/* Header + One-Click Load Button */}
          <div className="bg-white border border-[#C9C9C3] rounded-md p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-xs font-mono text-[#555C62]">
                  <span className="font-semibold text-[#456A83]">{exp.expLabel}</span>
                  <span>·</span>
                  <span>Manual {exp.manualPages}</span>
                  <span>·</span>
                  <span>{exp.group}</span>
                </div>
                <h1 className="text-lg sm:text-xl font-semibold text-[#20252B]">{part.title}</h1>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {isCircuitLoaded && (
                  <button
                    type="button"
                    onClick={() => setActiveView('workspace')}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold bg-[#E9F1EC] border border-[#587965]/40 text-[#2E523D] rounded hover:bg-[#DCE9E1] transition-colors cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Loaded — Open Bench
                  </button>
                )}
                <button
                  type="button"
                  disabled={loadingPreset}
                  data-testid="load-circuit-btn"
                  onClick={() => void handleLoadCircuit()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#456A83] text-[#F1F0EB] rounded hover:bg-[#527B96] disabled:opacity-50 transition-colors cursor-pointer shadow-xs"
                >
                  <Zap className="w-3.5 h-3.5" />
                  {loadingPreset
                    ? 'Loading...'
                    : isCircuitLoaded
                    ? 'Reload Fresh Circuit'
                    : 'Load Prebuilt Circuit on Trainer'}
                </button>
              </div>
            </div>

            {/* Sub-part Tabs (shown when the manual experiment has multiple circuits) */}
            {exp.parts.length > 1 && (
              <div
                role="tablist"
                aria-label={`${exp.expLabel} circuit parts`}
                className="flex flex-wrap gap-1.5 pt-2 border-t border-[#E5E5E1]"
              >
                {exp.parts.map((p) => {
                  const isSelected = p.id === part.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      data-testid={`part-tab-${p.id}`}
                      onClick={() => setActiveExperimentPartId(p.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded border transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#303840] text-[#F1F0EB] border-[#20252B]'
                          : 'bg-[#F1F0EB] text-[#303840] border-[#C9C9C3] hover:bg-[#DAD9D3]'
                      }`}
                    >
                      {p.shortTitle}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Plain-English Objective + Chips Used */}
            <div className="pt-2.5 border-t border-[#E5E5E1] flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-[11px] font-mono uppercase tracking-wider font-semibold text-[#555C62]">
                  What You Will Build
                </div>
                <p className="text-sm text-[#20252B] leading-relaxed">
                  <LogicText text={part.aim} />
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0 pt-0.5">
                <span className="text-[11px] font-mono text-[#6B727A]">ICs:</span>
                {part.requiredICs.map((icPart) => {
                  const count = installedPartCounts.get(icPart) ?? 0;
                  return (
                    <span
                      key={icPart}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-mono border ${
                        count > 0
                          ? 'bg-[#E9F1EC] border-[#587965]/40 text-[#2E523D] font-semibold'
                          : 'bg-[#F1F0EB] border-[#C9C9C3] text-[#303840]'
                      }`}
                    >
                      <Cpu className="w-3 h-3" />
                      {icPart}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Switches, Clock & Outputs + Simple Step-by-Step Procedure linked directly to Prebuilt Circuit */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Controls & Outputs Key */}
            <div className="bg-white border border-[#C9C9C3] rounded-md p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#20252B]">
                  Switches, Clock &amp; Output LEDs
                </h2>
                <span className="text-[10px] font-mono text-[#6B727A]">Matched to board labels</span>
              </div>
              <div className="space-y-1.5">
                {part.controlKey.map((item, idx) => {
                  const roleTag =
                    item.role === 'output'
                      ? 'LED'
                      : item.role === 'display'
                      ? '7-Seg'
                      : item.role === 'clock'
                      ? 'Clock'
                      : 'Switch';
                  return (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-2 text-xs bg-[#F8F7F4] border border-[#E5E5E1] rounded px-2.5 py-1.5"
                    >
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                            item.role === 'output' || item.role === 'display'
                              ? 'bg-[#E9F1EC] border-[#587965]/30 text-[#2E523D]'
                              : item.role === 'clock'
                              ? 'bg-[#F5EFE3] border-[#BD8B43]/35 text-[#8A6121]'
                              : 'bg-[#E8F0F5] border-[#456A83]/30 text-[#34546B]'
                          }`}
                        >
                          {roleTag}
                        </span>
                        <span
                          className={`font-mono font-semibold whitespace-nowrap ${
                            item.role === 'output' || item.role === 'display'
                              ? 'text-[#3C6850]'
                              : item.role === 'clock'
                              ? 'text-[#9A6E28]'
                              : 'text-[#456A83]'
                          }`}
                        >
                          <LogicText text={item.control} />
                        </span>
                      </div>
                      <span className="text-[#303840] text-right">
                        <LogicText text={item.label} />
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Step-by-Step Student Procedure with Direct Prebuilt Circuit Links */}
            <div className="bg-white border border-[#C9C9C3] rounded-md p-4 flex flex-col justify-between gap-3">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[#20252B]">Step-by-Step Procedure</h2>
                  <button
                    type="button"
                    data-testid="step-load-circuit-link"
                    onClick={() => void handleLoadCircuit()}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#456A83] hover:text-[#20252B] underline underline-offset-2 cursor-pointer"
                  >
                    Open prebuilt circuit
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                </div>
                <ol className="space-y-2 text-xs text-[#303840] leading-relaxed">
                  {part.steps.map((step, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="w-5 h-5 rounded bg-[#E5E5E1] text-[#20252B] font-mono text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <div className="flex-1 space-y-1">
                        <span>
                          <LogicText text={step} />
                        </span>
                        {idx === 0 && (
                          <div>
                            <button
                              type="button"
                              onClick={() => void handleLoadCircuit()}
                              className="inline-flex items-center gap-1 mt-0.5 px-2 py-0.5 text-[11px] font-medium rounded bg-[#E8F0F5] border border-[#456A83]/35 text-[#34546B] hover:bg-[#DCE8F0] cursor-pointer"
                            >
                              <Zap className="w-3 h-3" />
                              {isCircuitLoaded
                                ? 'Go to Loaded Circuit on Trainer'
                                : `Load "${part.shortTitle}" on Trainer`}
                            </button>
                          </div>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
              {part.tip && (
                <div className="pt-2.5 border-t border-[#E5E5E1] flex items-start gap-2 text-xs text-[#4D545C]">
                  <Info className="w-3.5 h-3.5 text-[#456A83] shrink-0 mt-0.5" />
                  <span>
                    <LogicText text={part.tip} />
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Truth Table & Live Circuit Check */}
          <div className="space-y-4">
            {part.truthTables.map((table) => {
              const hasTestableRows = table.rows.some((r) => Boolean(r.testInputs));
              const hasRemarks = table.rows.some((r) => Boolean(r.note));
              const isRunning = runningTableId === table.id;

              let passedCount = 0;
              let testedCount = 0;
              if (hasTestableRows) {
                for (const r of table.rows) {
                  if (!r.testInputs) continue;
                  const rec = recordedRows[`${part.id}:${table.id}:${r.id}`];
                  if (rec) {
                    testedCount += 1;
                    if (rec.passed) passedCount += 1;
                  }
                }
              }

              return (
                <div
                  key={table.id}
                  data-testid={`truth-table-${table.id}`}
                  className="bg-white border border-[#C9C9C3] rounded-md overflow-hidden"
                >
                  <div className="px-4 py-2.5 bg-[#E5E5E1] border-b border-[#C9C9C3] flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-semibold text-[#20252B]">{table.title}</h2>
                      <p className="text-[11px] text-[#555C62]">
                        {hasTestableRows
                          ? 'Click Test or Test All Rows to automatically load this circuit and check every expected output.'
                          : 'Load the prebuilt circuit on the trainer bench and pulse the clock to verify each state.'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5">
                      {hasTestableRows && testedCount > 0 && (
                        <span className="text-[11px] font-mono text-[#3C6850] font-semibold">
                          Passed {passedCount}/{testedCount}
                        </span>
                      )}
                      {hasTestableRows ? (
                        <button
                          type="button"
                          disabled={Boolean(runningTableId)}
                          data-testid={`test-all-${table.id}`}
                          onClick={() => void handleRunEntireTable(table)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-[#456A83] text-[#F1F0EB] rounded hover:bg-[#527B96] disabled:opacity-50 cursor-pointer"
                        >
                          <Play className="w-3 h-3" />
                          {isRunning ? 'Testing...' : 'Test All Rows'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={loadingPreset}
                          onClick={() => void handleLoadCircuit()}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-[#456A83] text-[#F1F0EB] rounded hover:bg-[#527B96] disabled:opacity-50 cursor-pointer"
                        >
                          <Zap className="w-3 h-3" />
                          Load &amp; Practice on Trainer
                        </button>
                      )}
                    </div>
                  </div>

                  {!hasTestableRows && (
                    <div className="px-4 py-2 bg-[#F8F7F4] border-b border-[#E5E5E1] flex flex-wrap items-center justify-between gap-2 text-xs text-[#303840]">
                      <span className="font-mono">
                        Live Trainer LEDs (L3..L0):{' '}
                        <strong>
                          {[3, 2, 1, 0].map((idx) => simulation.ledStates[idx] ?? 'Z').join(' ')}
                        </strong>
                      </span>
                      <span className="text-[11px] text-[#555C62]">
                        {isCircuitLoaded
                          ? 'Circuit is ready on the Trainer Bench.'
                          : 'Click "Load & Practice on Trainer" to open this wired circuit.'}
                      </span>
                    </div>
                  )}

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-[#C9C9C3] bg-[#F8F7F4] font-mono text-[11px] text-[#303840]">
                          {table.inputColumns.map((col, idx) => (
                            <th
                              key={col.key}
                              className={`py-2 px-2.5 text-center ${
                                idx === table.inputColumns.length - 1
                                  ? 'border-r border-[#D4D3CD]'
                                  : ''
                              }`}
                            >
                              <div>
                                <LogicText text={col.label} />
                              </div>
                              {col.sublabel && (
                                <div className="text-[10px] font-normal text-[#747C82]">
                                  <LogicText text={col.sublabel} />
                                </div>
                              )}
                            </th>
                          ))}
                          {table.outputColumns.map((col, idx) => (
                            <th
                              key={col.key}
                              className={`py-2 px-2.5 text-center text-[#20252B] ${
                                idx === table.outputColumns.length - 1
                                  ? 'border-r border-[#D4D3CD]'
                                  : ''
                              }`}
                            >
                              <div>
                                <LogicText text={col.label} />
                              </div>
                              {col.sublabel && (
                                <div className="text-[10px] font-normal text-[#456A83]">
                                  <LogicText text={col.sublabel} />
                                </div>
                              )}
                            </th>
                          ))}
                          {hasRemarks && (
                            <th className="py-2 px-3 font-sans font-medium text-[#555C62] border-r border-[#D4D3CD]">
                              Note
                            </th>
                          )}
                          {hasTestableRows && (
                            <>
                              <th className="py-2 px-3 font-sans font-medium text-[#555C62] border-r border-[#D4D3CD]">
                                Live Result
                              </th>
                              <th className="py-2 px-3 text-right font-sans font-medium text-[#555C62]">
                                Check
                              </th>
                            </>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E5E1] font-mono text-xs">
                        {table.rows.map((row) => {
                          const rec = recordedRows[`${part.id}:${table.id}:${row.id}`];
                          return (
                            <tr key={row.id} className="hover:bg-[#F8F7F4]">
                              {table.inputColumns.map((col, idx) => (
                                <td
                                  key={col.key}
                                  className={`py-1.5 px-2.5 text-center text-[#303840] ${
                                    idx === table.inputColumns.length - 1
                                      ? 'border-r border-[#E5E5E1]'
                                      : ''
                                  }`}
                                >
                                  <LogicText text={row.values[col.key] ?? ''} />
                                </td>
                              ))}
                              {table.outputColumns.map((col, idx) => (
                                <td
                                  key={col.key}
                                  className={`py-1.5 px-2.5 text-center font-semibold text-[#20252B] bg-[#F8F7F4]/60 ${
                                    idx === table.outputColumns.length - 1
                                      ? 'border-r border-[#E5E5E1]'
                                      : ''
                                  }`}
                                >
                                  <LogicText text={row.values[col.key] ?? ''} />
                                </td>
                              ))}
                              {hasRemarks && (
                                <td className="py-1.5 px-3 font-sans text-[11px] text-[#555C62] border-r border-[#E5E5E1]">
                                  <LogicText text={row.note ?? ''} />
                                </td>
                              )}
                              {hasTestableRows && (
                                <>
                                  <td className="py-1.5 px-3 text-[11px] border-r border-[#E5E5E1]">
                                    {!row.testInputs ? (
                                      <span className="font-sans text-[#747C82]">—</span>
                                    ) : rec ? (
                                      <span
                                        className={`inline-flex items-center gap-1 font-semibold ${
                                          rec.passed ? 'text-[#3C6850]' : 'text-[#BD8B43]'
                                        }`}
                                      >
                                        {rec.passed ? (
                                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                        ) : (
                                          <Check className="w-3.5 h-3.5 shrink-0 opacity-0" />
                                        )}
                                        {rec.observedSummary}
                                      </span>
                                    ) : (
                                      <span className="font-sans text-[#747C82]">—</span>
                                    )}
                                  </td>
                                  <td className="py-1.5 px-3 text-right whitespace-nowrap">
                                    {row.testInputs && (
                                      <div className="inline-flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          disabled={Boolean(runningTableId)}
                                          data-testid={`test-row-${table.id}-${row.id}`}
                                          onClick={() => void sampleSingleRow(table.id, row)}
                                          className="px-2 py-0.5 text-[11px] font-sans font-medium bg-[#303840] text-[#F1F0EB] rounded hover:bg-[#456A83] disabled:opacity-50 cursor-pointer"
                                        >
                                          Test
                                        </button>
                                        <button
                                          type="button"
                                          disabled={Boolean(runningTableId) || loadingPreset}
                                          title="Open this row live on the DT-1004 trainer board"
                                          onClick={() => void handleTryRowOnTrainer(row)}
                                          className="px-2 py-0.5 text-[11px] font-sans font-medium bg-[#F1F0EB] border border-[#C9C9C3] text-[#303840] rounded hover:bg-[#E5EEF5] hover:border-[#456A83] disabled:opacity-50 cursor-pointer"
                                        >
                                          Try
                                        </button>
                                      </div>
                                    )}
                                  </td>
                                </>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Optional Collapsible Pin-by-Pin Wiring Guide (hidden by default to keep page clean) */}
          <div className="bg-white border border-[#C9C9C3] rounded-md overflow-hidden">
            <button
              type="button"
              data-testid="toggle-wiring-btn"
              aria-expanded={showWiring}
              onClick={() => setShowWiring((v) => !v)}
              className="w-full px-4 py-2.5 bg-[#E5E5E1] hover:bg-[#DAD9D3] flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2 text-xs font-semibold text-[#20252B]">
                <Wrench className="w-3.5 h-3.5 text-[#456A83]" />
                Pin-by-Pin Wiring Guide (Optional — if wiring manually)
              </span>
              <span className="flex items-center gap-1 text-[11px] font-mono text-[#555C62]">
                {part.pinConnections.length} wires
                {showWiring ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronRight className="w-4 h-4" />
                )}
              </span>
            </button>

            {showWiring && (
              <div className="p-3 space-y-2 border-t border-[#C9C9C3]">
                <p className="text-[11px] text-[#555C62]">
                  DT-1004 ZIF sockets supply +5V and GND automatically when power is ON — you only
                  need to connect the signal wires below.
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E5E5E1] text-[#747C82] font-mono bg-[#F8F7F4]">
                      <tr>
                        <th className="py-1.5 px-3">From</th>
                        <th className="py-1.5 px-3">To</th>
                        <th className="py-1.5 px-3">What It Does</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E5E1] font-mono text-[11px]">
                      {part.pinConnections.map((pc, i) => (
                        <tr key={i}>
                          <td className="py-1.5 px-3 font-medium text-[#20252B]">
                            <LogicText text={pc.from} />
                          </td>
                          <td className="py-1.5 px-3 font-medium text-[#456A83]">
                            <LogicText text={pc.to} />
                          </td>
                          <td className="py-1.5 px-3 font-sans text-[#555C62]">
                            <LogicText text={pc.signal} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Student Lab Notes */}
          <div className="bg-white border border-[#C9C9C3] rounded-md p-4">
            <label htmlFor="exp-notes" className="block text-xs font-semibold text-[#20252B] mb-1.5">
              My Lab Observations (saved with project)
            </label>
            <textarea
              id="exp-notes"
              rows={2}
              value={savedNote.observedNotes}
              onChange={(e) =>
                updateExperimentNotes(part.id, e.target.value, savedNote.finalResult)
              }
              placeholder="Write down what you observed on the LEDs or 7-segment display..."
              className="w-full px-3 py-2 text-xs bg-[#F1F0EB] border border-[#B8B8B1] rounded focus:outline-none focus:border-[#456A83]"
            />
          </div>
        </div>
      </section>
    </main>
  );
};
