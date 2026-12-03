import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Info,
  Play,
  Zap,
} from 'lucide-react';
import {
  evaluateTruthTableRow,
  findMatchingTruthTableRowId,
  parseSwitchInputs,
  TruthTableRowEvaluation,
} from '../experiments/liveChecker';
import { useLabStore } from '../store/useLabStore';
import {
  ExperimentCircuitPart,
  ExperimentTableRow,
  ExperimentTruthTableSection,
  ManualExperiment,
} from '../types/circuit';
import { LogicText } from './LogicLabel';

interface InspectorExperimentPanelProps {
  experiment: ManualExperiment;
  part: ExperimentCircuitPart;
}

export const InspectorExperimentPanel: React.FC<InspectorExperimentPanelProps> = ({
  experiment,
  part,
}) => {
  const switches = useLabStore((s) => s.project.circuit.switches);
  const simulation = useLabStore((s) => s.simulation);
  const setSwitchesBatch = useLabStore((s) => s.setSwitchesBatch);
  const triggerManualClockPress = useLabStore((s) => s.triggerManualClockPress);
  const setActiveExperimentId = useLabStore((s) => s.setActiveExperimentId);
  const setActiveExperimentPartId = useLabStore((s) => s.setActiveExperimentPartId);
  const setActiveView = useLabStore((s) => s.setActiveView);

  const [recordedRows, setRecordedRows] = useState<Record<string, TruthTableRowEvaluation>>({});
  const [runningTableId, setRunningTableId] = useState<string | null>(null);
  const [showPinKey, setShowPinKey] = useState(true);
  const [showSteps, setShowSteps] = useState(true);

  // Clear stale row test badges when switching to a different prebuilt experiment part
  useEffect(() => {
    setRecordedRows({});
    setRunningTableId(null);
  }, [experiment.id, part.id]);

  const handleOpenFullSheet = () => {
    setActiveExperimentId(experiment.id);
    setActiveExperimentPartId(part.id);
    setActiveView('experiments');
  };

  const handleTryRow = (table: ExperimentTruthTableSection, row: ExperimentTableRow) => {
    if (!row.testInputs) return;
    const swUpdates = parseSwitchInputs(row.testInputs);
    setSwitchesBatch(swUpdates);
    setTimeout(() => {
      const latestSim = useLabStore.getState().simulation;
      const evalRes = evaluateTruthTableRow(row, latestSim, table.outputColumns);
      setRecordedRows((prev) => ({
        ...prev,
        [`${table.id}:${row.id}`]: evalRes,
      }));
    }, 65);
  };

  const handleTestAllRows = async (table: ExperimentTruthTableSection) => {
    const testableRows = table.rows.filter((r) => Boolean(r.testInputs));
    if (testableRows.length === 0 || runningTableId) return;
    setRunningTableId(table.id);
    try {
      for (const row of testableRows) {
        const swUpdates = parseSwitchInputs(row.testInputs);
        setSwitchesBatch(swUpdates);
        await new Promise<void>((resolve) => {
          setTimeout(() => {
            const latestSim = useLabStore.getState().simulation;
            const evalRes = evaluateTruthTableRow(row, latestSim, table.outputColumns);
            setRecordedRows((prev) => ({
              ...prev,
              [`${table.id}:${row.id}`]: evalRes,
            }));
            resolve();
          }, 70);
        });
      }
    } finally {
      setRunningTableId(null);
    }
  };

  const handlePulseClock = () => {
    triggerManualClockPress(true);
    setTimeout(() => {
      triggerManualClockPress(false);
    }, 65);
  };

  return (
    <div className="space-y-2.5" data-testid="inspector-experiment-panel">
      {/* Compact Experiment Identity Card */}
      <div className="bg-canvas text-ink border border-ink/15 rounded-[4px] overflow-hidden">
        <div className="px-3 py-2 flex items-center justify-between gap-2 border-b border-ink/10">
          <div className="text-[10.5px] font-mono text-ink/65 truncate">
            <span className="text-accent font-semibold">{experiment.expLabel}</span>
            <span className="mx-1.5">·</span>
            <span>{experiment.manualPages}</span>
          </div>
          <button
            type="button"
            onClick={handleOpenFullSheet}
            className="inline-flex items-center gap-1 text-[10.5px] font-mono font-semibold text-accent hover:text-ink whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BookOpen className="w-3 h-3" />
            Full Guide
          </button>
        </div>
        <div className="px-3 py-2 space-y-1">
          <div className="text-xs font-display font-bold text-ink leading-snug">
            {part.shortTitle}
          </div>
          <p className="text-[11px] text-ink/75 leading-snug">
            <LogicText text={part.aim} />
          </p>
        </div>
      </div>

      {/* Live Interactive Truth Table(s) */}
      {part.truthTables.map((table) => {
        const hasTestableRows = table.rows.some((r) => Boolean(r.testInputs));
        const activeRowId = hasTestableRows
          ? findMatchingTruthTableRowId(table, switches)
          : null;
        const isRunning = runningTableId === table.id;

        let passedCount = 0;
        let testedCount = 0;
        if (hasTestableRows) {
          for (const r of table.rows) {
            if (!r.testInputs) continue;
            const rec = recordedRows[`${table.id}:${r.id}`];
            if (rec) {
              testedCount += 1;
              if (rec.passed) passedCount += 1;
            }
          }
        }

        return (
          <div
            key={table.id}
            data-testid={`inspector-truth-table-${table.id}`}
            className="bg-canvas border border-ink/15 rounded-[4px] overflow-hidden"
          >
            {/* Table Header */}
            <div className="px-2.5 py-2 bg-surface border-b border-ink/10 flex items-center justify-between gap-1.5">
              <div className="min-w-0">
                <div className="text-[11.5px] font-semibold text-ink truncate" title={table.title}>
                  {table.title}
                </div>
                {hasTestableRows && testedCount > 0 ? (
                  <div
                    data-testid={`inspector-table-score-${table.id}`}
                    className="text-[10px] font-mono font-semibold text-sig-out"
                  >
                    Passed {passedCount}/{testedCount}
                  </div>
                ) : (
                  <div className="text-[10px] text-ink/55">
                    {hasTestableRows
                      ? 'Click any row to apply on board'
                      : 'Pulse clock & match outputs'}
                  </div>
                )}
              </div>

              {hasTestableRows ? (
                <button
                  type="button"
                  disabled={Boolean(runningTableId)}
                  data-testid={`inspector-test-all-${table.id}`}
                  onClick={() => void handleTestAllRows(table)}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-mono font-bold uppercase bg-accent text-white rounded-[2px] hover:bg-accent-hover disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="w-2.5 h-2.5" />
                  {isRunning ? 'Testing...' : 'Test All'}
                </button>
              ) : (
                <button
                  type="button"
                  data-testid={`inspector-pulse-clk-${table.id}`}
                  onClick={handlePulseClock}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-mono font-bold uppercase bg-accent text-white rounded-[2px] hover:bg-accent-hover whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Zap className="w-2.5 h-2.5" />
                  Pulse CLK
                </button>
              )}
            </div>

            {/* Live LED Readout Strip for Sequential Tables */}
            {!hasTestableRows && (
              <div className="px-2.5 py-1.5 bg-canvas border-b border-ink/10 flex items-center justify-between text-[10.5px] font-mono text-ink/80">
                <span>Live Q3..Q0:</span>
                <span className="font-bold tracking-wider text-accent tabular-nums">
                  {[3, 2, 1, 0].map((idx) => simulation.ledStates[idx] ?? 'Z').join(' ')}
                </span>
              </div>
            )}

            {/* Compact Tabular Truth Table */}
            <div
              className={
                table.rows.length > 10
                  ? 'overflow-x-auto max-h-[340px] overflow-y-auto'
                  : 'overflow-x-auto'
              }
            >
              <table className="w-full text-center text-[11px] border-collapse tabular-nums">
                <thead className="sticky top-0 z-10 bg-surface border-b border-ink/10 font-mono text-[10px] text-ink/75">
                  <tr>
                    {table.inputColumns.map((col, idx) => (
                      <th
                        key={col.key}
                        className={`py-1.5 px-1.5 font-semibold whitespace-nowrap ${
                          idx === table.inputColumns.length - 1
                            ? 'border-r border-ink/10'
                            : ''
                        }`}
                      >
                        <LogicText text={col.label} />
                      </th>
                    ))}
                    {table.outputColumns.map((col, idx) => (
                      <th
                        key={col.key}
                        className={`py-1.5 px-1.5 font-semibold text-accent bg-surface-subtle dark:bg-canvas whitespace-nowrap ${
                          idx === table.outputColumns.length - 1 && hasTestableRows
                            ? 'border-r border-ink/10'
                            : ''
                        }`}
                      >
                        <LogicText text={col.label} />
                      </th>
                    ))}
                    {hasTestableRows && (
                      <th className="py-1.5 px-1.5 font-sans font-semibold text-ink/65 text-right whitespace-nowrap">
                        Try
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink/10 font-mono text-[11px]">
                  {table.rows.map((row) => {
                    const isActiveLive = activeRowId === row.id;
                    const liveEval =
                      isActiveLive && row.testInputs
                        ? evaluateTruthTableRow(row, simulation, table.outputColumns)
                        : null;
                    const rec = recordedRows[`${table.id}:${row.id}`];
                    const status = liveEval ?? rec;

                    return (
                      <tr
                        key={row.id}
                        data-testid={`inspector-row-${table.id}-${row.id}`}
                        data-active-row={isActiveLive ? 'true' : 'false'}
                        onClick={() => {
                          if (row.testInputs) handleTryRow(table, row);
                        }}
                        className={`transition-colors ${
                          row.testInputs ? 'cursor-pointer' : ''
                        } ${
                          isActiveLive
                            ? 'bg-accent/15'
                            : 'hover:bg-surface'
                        }`}
                      >
                        {table.inputColumns.map((col, idx) => (
                          <td
                            key={col.key}
                            className={`py-1 px-1.5 text-ink/85 ${
                              idx === table.inputColumns.length - 1
                                ? 'border-r border-ink/10'
                                : ''
                            }`}
                          >
                            <LogicText text={row.values[col.key] ?? ''} />
                          </td>
                        ))}
                        {table.outputColumns.map((col, idx) => (
                          <td
                            key={col.key}
                            className={`py-1 px-1.5 font-semibold text-ink ${
                              isActiveLive ? 'bg-accent/20' : 'bg-surface/60'
                            } ${
                              idx === table.outputColumns.length - 1 && hasTestableRows
                                ? 'border-r border-ink/10'
                                : ''
                            }`}
                          >
                            <LogicText text={row.values[col.key] ?? ''} />
                          </td>
                        ))}
                        {hasTestableRows && (
                          <td className="py-1 px-1.5 text-right whitespace-nowrap">
                            {row.testInputs ? (
                              <div className="inline-flex items-center justify-end gap-1">
                                {status &&
                                  (status.passed ? (
                                    <CheckCircle2
                                      aria-label="Row passed"
                                      className="w-3.5 h-3.5 text-sig-out shrink-0"
                                    />
                                  ) : (
                                    <AlertCircle
                                      aria-label="Row mismatch"
                                      className="w-3.5 h-3.5 text-accent shrink-0"
                                    />
                                  ))}
                                <button
                                  type="button"
                                  data-testid={`inspector-try-${table.id}-${row.id}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleTryRow(table, row);
                                  }}
                                  className={`px-1.5 py-0.5 text-[10px] font-mono font-medium rounded-[2px] border transition-colors cursor-pointer ${
                                    isActiveLive
                                      ? 'bg-accent text-white border-accent'
                                      : 'bg-surface text-ink/85 border-ink/20 hover:border-accent hover:text-accent'
                                  }`}
                                >
                                  Try
                                </button>
                              </div>
                            ) : (
                              <span className="text-ink/40">—</span>
                            )}
                          </td>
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

      {/* Inputs, Clock & Outputs Pin Reference */}
      <div className="bg-canvas border border-ink/15 rounded-[4px] overflow-hidden">
        <button
          type="button"
          onClick={() => setShowPinKey((v) => !v)}
          className="w-full px-2.5 py-1.5 bg-surface hover:bg-surface/80 flex items-center justify-between text-[11px] font-semibold text-ink transition-colors cursor-pointer"
        >
          <span>Inputs, Clock &amp; Outputs</span>
          {showPinKey ? (
            <ChevronDown className="w-3.5 h-3.5 text-ink/60" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-ink/60" />
          )}
        </button>
        {showPinKey && (
          <div className="divide-y divide-ink/10">
            {part.controlKey.map((item, idx) => {
              const roleLabel =
                item.role === 'output'
                  ? 'OUT'
                  : item.role === 'display'
                  ? '7SEG'
                  : item.role === 'clock'
                  ? 'CLK'
                  : 'IN';
              const roleColor =
                item.role === 'output' || item.role === 'display'
                  ? 'text-sig-out'
                  : item.role === 'clock'
                  ? 'text-accent'
                  : 'text-sig-in';

              return (
                <div
                  key={idx}
                  className="px-2.5 py-1.5 flex items-start justify-between gap-2 text-[11px]"
                >
                  <div className="flex items-center gap-1.5 shrink-0 font-mono">
                    <span className={`text-[9.5px] font-bold tracking-wider ${roleColor}`}>
                      {roleLabel}
                    </span>
                    <span className="font-semibold text-ink">
                      <LogicText text={item.control} />
                    </span>
                  </div>
                  <span className="text-ink/65 text-right leading-snug">
                    <LogicText text={item.label} />
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Compact Step-by-Step Procedure & Student Tip */}
      <div className="bg-canvas border border-ink/15 rounded-[4px] overflow-hidden">
        <button
          type="button"
          onClick={() => setShowSteps((v) => !v)}
          className="w-full px-2.5 py-1.5 bg-surface hover:bg-surface/80 flex items-center justify-between text-[11px] font-semibold text-ink transition-colors cursor-pointer"
        >
          <span>Step-by-Step Procedure</span>
          {showSteps ? (
            <ChevronDown className="w-3.5 h-3.5 text-ink/60" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-ink/60" />
          )}
        </button>
        {showSteps && (
          <div className="p-2.5 space-y-2">
            <ol className="space-y-1.5 text-[11px] text-ink/85 leading-snug">
              {part.steps.map((step, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="w-4 h-4 rounded-[2px] bg-surface border border-ink/15 text-accent font-mono text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <span className="flex-1">
                    <LogicText text={step} />
                  </span>
                </li>
              ))}
            </ol>
            {part.tip && (
              <div className="pt-2 border-t border-ink/10 flex items-start gap-1.5 text-[10.5px] text-ink/65 leading-snug">
                <Info className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5" />
                <span>
                  <LogicText text={part.tip} />
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
