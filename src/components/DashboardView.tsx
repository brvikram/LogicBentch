import React, { useEffect, useRef, useState } from 'react';
import { Clock, FolderOpen, History, RotateCcw, Trash2 } from 'lucide-react';
import { getAllICDefinitions } from '../ic-library';
import { getPathForView } from '../seo/router';
import {
  MAX_PROJECT_FILE_BYTES,
  readAndValidateProjectFile,
  validateImportFileMeta,
} from '../storage/projectStorage';
import { AppView, useLabStore } from '../store/useLabStore';
import { LiveICVisualizer } from './LiveICVisualizer';

export const DashboardView: React.FC = () => {
  const currentProject = useLabStore((s) => s.project);
  const recentProjects = useLabStore((s) => s.recentProjects);
  const projectRevisions = useLabStore((s) => s.projectRevisions);
  const lastSaveResult = useLabStore((s) => s.lastSaveResult);
  const newProject = useLabStore((s) => s.newProject);
  const setActiveView = useLabStore((s) => s.setActiveView);
  const openProjectById = useLabStore((s) => s.openProjectById);
  const restoreRevisionById = useLabStore((s) => s.restoreRevisionById);
  const deleteStoredProject = useLabStore((s) => s.deleteStoredProject);
  const refreshRecentProjects = useLabStore((s) => s.refreshRecentProjects);
  const importProjectDocument = useLabStore((s) => s.importProjectDocument);

  const [newTitle, setNewTitle] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [showRevisions, setShowRevisions] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const icCount = getAllICDefinitions().length;

  useEffect(() => {
    void refreshRecentProjects();
  }, [refreshRecentProjects]);

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, view: AppView) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setActiveView(view);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    newProject(newTitle.trim() || 'Untitled Lab Circuit');
    setNewTitle('');
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    // Validate file size BEFORE reading file bytes into memory
    const metaCheck = validateImportFileMeta(file);
    if (!metaCheck.ok) {
      setImportNotice(null);
      setImportError(metaCheck.error ?? 'Project file exceeds maximum size.');
      return;
    }

    const res = await readAndValidateProjectFile(file);
    if (!res.ok || !res.project) {
      setImportNotice(null);
      setImportError(res.error ?? 'Failed to import circuit file.');
      return;
    }

    setImportError(null);
    const saveRes = await importProjectDocument(res.project, { mode: 'copy' });
    if (!saveRes.ok) {
      setImportError(saveRes.error ?? 'Imported as copy in memory, but browser storage save failed.');
    } else {
      setImportNotice(`Imported as copy "${saveRes.project.name}" (${saveRes.backend})`);
    }
  };

  return (
    <main
      aria-label="LogicBench Dashboard"
      className="flex-1 min-h-0 overflow-y-auto bg-canvas text-ink p-6 sm:p-8 lg:p-10 grid grid-rows-[auto_1fr_auto] gap-7 transition-colors duration-200"
    >
      {/* Top Editorial Header with Looping Specular Sheen on "IC" */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-ink pb-5">
        <div>
          <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-accent mb-1.5">
            Virtual Digital Electronics Lab
          </div>
          <h1
            id="dashboard-hero-heading"
            className="font-display font-extrabold text-4xl sm:text-6xl lg:text-[4.5rem] leading-[0.88] tracking-[-0.05em] uppercase text-ink"
          >
            LOG<span className="ic-logo-shimmer">IC</span>BENCH
          </h1>
        </div>

        <div className="text-left sm:text-right">
          <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink/60 mb-1">
            Created By
          </div>
          <div className="font-display font-extrabold text-lg sm:text-xl tracking-tight text-ink">
            B R VIKRAM
          </div>
        </div>
      </header>

      {/* Main Two-Column Dashboard Grid (1fr + 360px sidebar) */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-7 items-start">
        {/* Main Left Column */}
        <div className="flex flex-col gap-6">
          {/* Hero Card with Live Automatic IC Bus Visualizer */}
          <section
            data-testid="dashboard-og-hero"
            aria-labelledby="dashboard-hero-heading"
            className="relative overflow-hidden bg-surface border border-ink/10 rounded-[6px] p-6 sm:p-8 lg:p-9 shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none transition-all duration-200 ease-out hover:border-ink/20"
          >
            {/* Subtle radial accent glow */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 right-0 w-[300px] h-[300px] rounded-full opacity-[0.06] dark:opacity-[0.09] blur-[64px]"
              style={{
                background: 'radial-gradient(circle, var(--accent) 0%, transparent 70%)',
              }}
            />

            <div className="relative z-10">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-7">
                  <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-accent mb-3.5">
                    01. System Overview
                  </h2>

                  <p className="text-base sm:text-[17px] leading-[1.55] text-ink/75 max-w-[540px] mb-7">
                    Build and verify real digital electronics circuits manually. Insert TTL, CMOS,
                    and static RAM packages into five IC sockets, wire explicit +5V and GND power
                    rails, route physical patch cords, and observe authentic IC-level behavior.
                  </p>

                  <div className="flex flex-wrap items-center gap-3">
                    <a
                      href={getPathForView('workspace')}
                      onClick={(e) => handleNavClick(e, 'workspace')}
                      className="inline-flex items-center justify-center px-5 py-3 rounded-[4px] bg-accent hover:bg-accent-hover text-white font-mono font-bold text-xs uppercase tracking-wider transition-all duration-200 ease-out hover:-translate-y-[1px] active:translate-y-0 hover:shadow-[0_6px_16px_-4px_rgba(255,77,0,0.45)] whitespace-nowrap cursor-pointer"
                    >
                      Open Virtual Laboratory
                    </a>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center justify-center px-5 py-3 rounded-[4px] bg-transparent hover:bg-ink/8 border border-ink/35 hover:border-ink text-ink font-mono font-bold text-xs uppercase tracking-wider transition-all duration-200 ease-out hover:-translate-y-[1px] active:translate-y-0 whitespace-nowrap cursor-pointer"
                    >
                      Import Project as Copy
                    </button>
                  </div>
                </div>

                {/* Right: Purely Automatic Live 7400 IC Bus & Timing Scope */}
                <div className="lg:col-span-5">
                  <LiveICVisualizer />
                </div>
              </div>

              {/* Spacious 2×2 Hardware Spec Tiles — Zero Wrapping, Tactile Hover Shift */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mt-8 tabular-nums">
                <a
                  href={getPathForView('library')}
                  onClick={(e) => handleNavClick(e, 'library')}
                  className="group bg-canvas border border-ink/10 rounded-[5px] px-6 py-5 flex items-center justify-between gap-4 transition-all duration-200 ease-out hover:-translate-y-[2px] hover:border-accent/40 hover:shadow-[0_6px_18px_-8px_rgba(22,22,24,0.12)] dark:hover:shadow-[0_8px_20px_-8px_rgba(0,0,0,0.5)] cursor-pointer"
                >
                  <div>
                    <div className="font-display font-extrabold text-2xl sm:text-[1.85rem] leading-none text-ink whitespace-nowrap">
                      {icCount} ICs
                    </div>
                    <div className="font-mono text-[10.5px] uppercase tracking-wider text-ink/60 mt-2">
                      74xx · 4077 · 6116 Library
                    </div>
                  </div>
                  <span className="font-mono text-xs text-ink/30 group-hover:text-accent group-hover:translate-x-0.5 transition-all duration-200">
                    →
                  </span>
                </a>

                <a
                  href={getPathForView('workspace')}
                  onClick={(e) => handleNavClick(e, 'workspace')}
                  className="group bg-canvas border border-ink/10 rounded-[5px] px-6 py-5 flex items-center justify-between gap-4 transition-all duration-200 ease-out hover:-translate-y-[2px] hover:border-accent/40 hover:shadow-[0_6px_18px_-8px_rgba(22,22,24,0.12)] dark:hover:shadow-[0_8px_20px_-8px_rgba(0,0,0,0.5)] cursor-pointer"
                >
                  <div>
                    <div className="font-display font-extrabold text-2xl sm:text-[1.85rem] leading-none text-ink whitespace-nowrap">
                      16 / 16
                    </div>
                    <div className="font-mono text-[10.5px] uppercase tracking-wider text-ink/60 mt-2">
                      Input Switches · Output LEDs
                    </div>
                  </div>
                  <span className="font-mono text-xs text-ink/30 group-hover:text-accent group-hover:translate-x-0.5 transition-all duration-200">
                    →
                  </span>
                </a>

                <a
                  href={getPathForView('workspace')}
                  onClick={(e) => handleNavClick(e, 'workspace')}
                  className="group bg-canvas border border-ink/10 rounded-[5px] px-6 py-5 flex items-center justify-between gap-4 transition-all duration-200 ease-out hover:-translate-y-[2px] hover:border-accent/40 hover:shadow-[0_6px_18px_-8px_rgba(22,22,24,0.12)] dark:hover:shadow-[0_8px_20px_-8px_rgba(0,0,0,0.5)] cursor-pointer"
                >
                  <div>
                    <div className="font-display font-extrabold text-2xl sm:text-[1.85rem] leading-none text-ink whitespace-nowrap">
                      1 × CA
                    </div>
                    <div className="font-mono text-[10.5px] uppercase tracking-wider text-ink/60 mt-2">
                      7-Segment Display · LTS542
                    </div>
                  </div>
                  <span className="font-mono text-xs text-ink/30 group-hover:text-accent group-hover:translate-x-0.5 transition-all duration-200">
                    →
                  </span>
                </a>

                <a
                  href={getPathForView('workspace')}
                  onClick={(e) => handleNavClick(e, 'workspace')}
                  className="group bg-canvas border border-ink/10 rounded-[5px] px-6 py-5 flex items-center justify-between gap-4 transition-all duration-200 ease-out hover:-translate-y-[2px] hover:border-accent/40 hover:shadow-[0_6px_18px_-8px_rgba(22,22,24,0.12)] dark:hover:shadow-[0_8px_20px_-8px_rgba(0,0,0,0.5)] cursor-pointer"
                >
                  <div>
                    <div className="font-display font-extrabold text-2xl sm:text-[1.85rem] leading-none text-ink whitespace-nowrap">
                      5 Soc
                    </div>
                    <div className="font-mono text-[10.5px] uppercase tracking-wider text-ink/60 mt-2">
                      16-Pin &amp; 24-Pin ZIF Sockets
                    </div>
                  </div>
                  <span className="font-mono text-xs text-ink/30 group-hover:text-accent group-hover:translate-x-0.5 transition-all duration-200">
                    →
                  </span>
                </a>
              </div>
            </div>
          </section>

          {/* Recent Benches & Recoverable Revisions Panel */}
          <section
            data-testid="recent-benches-section"
            aria-labelledby="recent-benches-heading"
            className="border border-ink/10 bg-surface dark:bg-canvas p-6 sm:p-7 space-y-4 rounded-[6px] shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:shadow-none"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2
                  id="recent-benches-heading"
                  className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-accent"
                >
                  Recent benches
                </h2>
                <p className="text-xs text-ink/60 mt-0.5">
                  Reopen saved trainer projects or restore recoverable revision snapshots
                </p>
              </div>
              <div className="flex items-center gap-2">
                {projectRevisions.length > 0 && (
                  <button
                    type="button"
                    data-testid="toggle-revisions-btn"
                    onClick={() => setShowRevisions((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] border font-mono text-[10.5px] uppercase tracking-wider transition-colors cursor-pointer ${
                      showRevisions
                        ? 'bg-accent text-white border-accent'
                        : 'bg-canvas border-ink/15 text-ink/75 hover:border-accent'
                    }`}
                  >
                    <History className="w-3 h-3" />
                    Revisions ({projectRevisions.length})
                  </button>
                )}
              </div>
            </div>

            {recentProjects.length === 0 ? (
              <div
                data-testid="recent-benches-empty"
                className="bg-canvas border border-ink/10 rounded-[5px] p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-ink/65"
              >
                <span>
                  Active bench: <strong className="text-ink font-mono">{currentProject.name}</strong>{' '}
                  ({currentProject.circuit.placedICs.length} ICs · {currentProject.circuit.wires.length} wires).
                  Save or edit a circuit in the Trainer Lab to list it here.
                </span>
                <button
                  type="button"
                  onClick={() => setActiveView('workspace')}
                  className="px-3 py-1.5 rounded-[4px] bg-surface border border-ink/15 hover:border-accent font-mono text-[11px] font-semibold text-ink cursor-pointer"
                >
                  Open Active Bench →
                </button>
              </div>
            ) : (
              <div className="divide-y divide-ink/10 border border-ink/10 rounded-[5px] bg-canvas overflow-hidden">
                {recentProjects.slice(0, 8).map((proj) => {
                  const isCurrent = proj.id === currentProject.id;
                  const isPreset = proj.id.startsWith('proj_preset_');
                  return (
                    <div
                      key={proj.id}
                      data-testid={`recent-bench-item-${proj.id}`}
                      className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-surface/60 transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-bold text-ink truncate">
                            {proj.name}
                          </span>
                          {isCurrent && (
                            <span className="px-1.5 py-0.5 rounded-[3px] bg-accent/15 border border-accent/35 text-accent font-mono text-[9.5px] font-semibold uppercase">
                              Active
                            </span>
                          )}
                          {isPreset && (
                            <span className="px-1.5 py-0.5 rounded-[3px] bg-surface border border-ink/15 text-ink/60 font-mono text-[9.5px] uppercase">
                              Reference Preset
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-mono text-ink/55 mt-1">
                          <span>{proj.circuit.placedICs.length} ICs</span>
                          <span>·</span>
                          <span>{proj.circuit.wires.length} cords</span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {new Date(proj.updatedAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          data-testid={`reopen-bench-${proj.id}`}
                          onClick={() => void openProjectById(proj.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[4px] bg-surface border border-ink/20 hover:border-accent text-ink font-mono text-[11px] font-semibold cursor-pointer transition-colors"
                        >
                          <FolderOpen className="w-3 h-3 text-accent" />
                          {isCurrent ? 'Open' : 'Reopen'}
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete saved bench ${proj.name}`}
                          title={`Delete saved bench ${proj.name}`}
                          onClick={() => void deleteStoredProject(proj.id)}
                          className="p-1.5 rounded-[4px] bg-surface border border-ink/15 hover:border-accent text-ink/55 hover:text-accent cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {showRevisions && projectRevisions.length > 0 && (
              <div
                data-testid="recoverable-revisions-list"
                className="pt-2 space-y-2 border-t border-ink/10"
              >
                <div className="flex items-center justify-between text-[11px] font-mono text-ink/65">
                  <span className="uppercase tracking-wider font-semibold text-accent">
                    Recoverable Revisions (Restores as Copy)
                  </span>
                  <span>Latest {Math.min(6, projectRevisions.length)} snapshots</span>
                </div>
                <div className="divide-y divide-ink/10 border border-ink/10 rounded-[5px] bg-canvas overflow-hidden">
                  {projectRevisions.slice(0, 6).map((rev) => (
                    <div
                      key={rev.revisionId}
                      className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-mono font-semibold text-ink truncate">
                          {rev.projectName}{' '}
                          <span className="text-[10px] font-normal text-ink/55">
                            ({rev.reason})
                          </span>
                        </div>
                        <div className="font-mono text-[10.5px] text-ink/55">
                          {rev.project.circuit.placedICs.length} ICs ·{' '}
                          {rev.project.circuit.wires.length} cords ·{' '}
                          {new Date(rev.savedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}
                        </div>
                      </div>
                      <button
                        type="button"
                        data-testid={`restore-revision-${rev.revisionId}`}
                        onClick={() => void restoreRevisionById(rev.revisionId)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] bg-surface border border-ink/20 hover:border-accent text-ink font-mono text-[10.5px] font-semibold cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3 text-accent" />
                        Restore Copy
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Project Foundation Panel */}
          <section
            data-testid="creator-welcome-panel"
            aria-labelledby="creator-welcome-heading"
            className="border border-ink/10 bg-surface dark:bg-canvas p-6 sm:p-7 space-y-3 rounded-[6px] shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:shadow-none transition-all duration-200 ease-out hover:-translate-y-[2px] hover:border-accent/30 hover:shadow-[0_8px_22px_-10px_rgba(22,22,24,0.1)] dark:hover:shadow-[0_8px_24px_-10px_rgba(0,0,0,0.45)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                id="creator-welcome-heading"
                className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-accent"
              >
                Project Foundation
              </h2>
              <a
                href={getPathForView('about')}
                onClick={(e) => handleNavClick(e, 'about')}
                className="group inline-flex items-center gap-1 font-mono text-[11px] uppercase tracking-wider text-ink/70 hover:text-accent transition-colors cursor-pointer"
              >
                <span>About Us &amp; Platform Guide</span>
                <span className="inline-block transition-transform duration-200 group-hover:translate-x-0.5">
                  →
                </span>
              </a>
            </div>
            <p className="text-sm leading-relaxed text-ink/70">
              Learning digital electronics should feel exciting — never intimidating. Whether you are
              testing your first NAND gate or storing data in a 6116 Static RAM chip,{' '}
              <strong className="text-ink font-semibold">LogicBench</strong> gives you a calm,
              reliable trainer kit where you can experiment freely and watch every bit come alive.
              No loose breadboard wires, no bent pins, and no sign-in required.
            </p>
          </section>
        </div>

        {/* Right Sidebar (360px) */}
        <div className="flex flex-col gap-5">
          {/* New Circuit Project Panel */}
          <section
            aria-labelledby="new-circuit-heading"
            className="border border-ink/10 bg-surface dark:bg-canvas p-6 rounded-[6px] shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none transition-all duration-200 ease-out hover:-translate-y-[2px] hover:border-ink/25 hover:shadow-[0_8px_22px_-10px_rgba(22,22,24,0.1)] dark:hover:shadow-[0_8px_24px_-10px_rgba(0,0,0,0.45)]"
          >
            <h2
              id="new-circuit-heading"
              className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-accent mb-4"
            >
              New Circuit Project
            </h2>

            <form onSubmit={handleCreate}>
              <label htmlFor="new-project-name-input" className="sr-only">
                Project Name
              </label>
              <input
                id="new-project-name-input"
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Project Name (e.g. 4-Bit Adder)"
                className="w-full bg-surface-canvas dark:bg-surface border border-ink/15 rounded-[4px] text-ink placeholder-ink/40 px-3.5 py-3 text-xs font-mono mb-3.5 focus:outline-none focus:border-accent transition-colors"
              />
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center px-5 py-3 rounded-[4px] bg-contrast-bg hover:opacity-90 text-contrast-ink font-mono font-bold text-xs uppercase tracking-wider transition-all duration-200 ease-out hover:-translate-y-[1px] active:translate-y-0 cursor-pointer"
              >
                Create Blank Bench
              </button>
            </form>

            <div className="mt-5 pt-5 border-t border-ink/10">
              <div className="flex items-center justify-between mb-3">
                <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-ink/55">
                  Import as Safe Copy
                </span>
                <span className="font-mono text-[10px] text-ink/45">
                  Max {Math.round(MAX_PROJECT_FILE_BYTES / 1024)} KB
                </span>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                aria-label="Import LogicBench project JSON file"
                onChange={(e) => void handleFileImport(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full inline-flex items-center justify-center px-5 py-3 rounded-[4px] bg-transparent hover:bg-ink/8 border border-ink/35 hover:border-ink text-ink font-mono font-bold text-xs uppercase tracking-wider transition-all duration-200 ease-out hover:-translate-y-[1px] active:translate-y-0 cursor-pointer"
              >
                Import Project JSON (Copy)
              </button>
              {importError && (
                <div
                  role="alert"
                  data-testid="import-error-alert"
                  className="mt-2.5 p-2.5 rounded-[4px] bg-accent/15 border border-accent/40 font-mono text-xs text-accent"
                >
                  {importError}
                </div>
              )}
              {importNotice && (
                <div
                  role="status"
                  data-testid="import-success-notice"
                  className="mt-2.5 p-2.5 rounded-[4px] bg-sig-out/15 border border-sig-out/40 font-mono text-xs text-sig-out"
                >
                  {importNotice}
                </div>
              )}
              {lastSaveResult && !lastSaveResult.ok && (
                <div
                  role="alert"
                  className="mt-2.5 p-2.5 rounded-[4px] bg-accent/15 border border-accent/40 font-mono text-xs text-accent"
                >
                  {lastSaveResult.error}
                </div>
              )}
            </div>
          </section>

          {/* Session Tip Panel */}
          <section
            data-testid="active-session-tip"
            aria-labelledby="active-session-tip-heading"
            className="bg-accent text-white dark:text-[#111113] p-6 rounded-[6px] transition-all duration-200 ease-out hover:-translate-y-[2px] hover:shadow-[0_10px_24px_-8px_rgba(255,77,0,0.4)]"
          >
            <h2
              id="active-session-tip-heading"
              className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-white dark:text-[#111113] mb-2.5"
            >
              Session Tip
            </h2>
            <p className="text-[13px] leading-relaxed text-white/95 dark:text-[#111113] font-medium">
              Click any empty socket on the Digital Trainer Board to browse and insert an IC. Use{' '}
              <strong className="font-bold">Save Project</strong> in the trainer toolbar anytime.
            </p>
          </section>

          {/* Quick Feature Navigation Links with Smooth Hover Shift */}
          <nav aria-label="Laboratory sections" className="grid gap-1">
            <a
              href={getPathForView('experiments')}
              onClick={(e) => handleNavClick(e, 'experiments')}
              className="flex items-center justify-between py-3.5 px-3.5 rounded-[4px] border-b border-ink/10 hover:border-accent hover:bg-surface hover:pl-5 text-ink transition-all duration-200 ease-out group cursor-pointer"
            >
              <span className="text-xs font-semibold tracking-wide uppercase">
                Guided Experiments
              </span>
              <span className="font-mono text-[10px] text-accent group-hover:translate-x-1 transition-transform duration-200">
                VIEW →
              </span>
            </a>

            <a
              href={getPathForView('library')}
              onClick={(e) => handleNavClick(e, 'library')}
              className="flex items-center justify-between py-3.5 px-3.5 rounded-[4px] border-b border-ink/10 hover:border-accent hover:bg-surface hover:pl-5 text-ink transition-all duration-200 ease-out group cursor-pointer"
            >
              <span className="text-xs font-semibold tracking-wide uppercase">
                IC Pinouts &amp; Logic
              </span>
              <span className="font-mono text-[10px] text-accent group-hover:translate-x-1 transition-transform duration-200">
                VIEW →
              </span>
            </a>

            <a
              href={getPathForView('workspace')}
              onClick={(e) => handleNavClick(e, 'workspace')}
              className="flex items-center justify-between py-3.5 px-3.5 rounded-[4px] border-b border-ink/10 hover:border-accent hover:bg-surface hover:pl-5 text-ink transition-all duration-200 ease-out group cursor-pointer"
            >
              <span className="text-xs font-semibold tracking-wide uppercase">
                Digital Trainer Bench
              </span>
              <span className="font-mono text-[10px] text-accent group-hover:translate-x-1 transition-transform duration-200">
                VIEW →
              </span>
            </a>
          </nav>
        </div>
      </div>

      {/* Footer */}
      <footer className="border-t border-ink/10 pt-5 flex flex-wrap items-center justify-between gap-4 font-mono text-[11px] uppercase tracking-wider text-ink/60">
        <div>&copy; {new Date().getFullYear()} LOGICBENCH VIRTUAL LABORATORY</div>
        <div className="flex items-center gap-6">
          <span>CREATED BY: B R VIKRAM</span>
        </div>
      </footer>
    </main>
  );
};
