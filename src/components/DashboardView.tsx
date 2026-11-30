import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Cpu,
  FlaskConical,
  FolderOpen,
  HeartHandshake,
  Plus,
  Sparkles,
  Upload,
} from 'lucide-react';
import { getAllICDefinitions } from '../ic-library';
import { getPathForView } from '../seo/router';
import { parseAndValidateProject } from '../storage/projectStorage';
import { AppView, useLabStore } from '../store/useLabStore';

export const DashboardView: React.FC = () => {
  const newProject = useLabStore((s) => s.newProject);
  const setActiveView = useLabStore((s) => s.setActiveView);
  const importProjectDocument = useLabStore((s) => s.importProjectDocument);

  const [newTitle, setNewTitle] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const icCount = getAllICDefinitions().length;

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

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const res = parseAndValidateProject(String(reader.result ?? ''));
      if (!res.ok || !res.project) {
        setImportError(res.error ?? 'Failed to import circuit file.');
      } else {
        setImportError(null);
        await importProjectDocument(res.project);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <main aria-label="LogicBench Dashboard" className="flex-1 min-h-0 overflow-y-auto">
      <div className="w-full max-w-[1304px] mx-auto min-h-full px-4 sm:px-5 py-2.5 sm:py-3 flex flex-col justify-center gap-3">
        {/* OG Dark Slate Hero Banner with 2×2 Hardware Spec Cards — kept as requested */}
        <section
          data-testid="dashboard-og-hero"
          aria-labelledby="dashboard-hero-heading"
          className="bg-[#28313A] border border-[#1E252C] rounded-md px-6 py-5 sm:px-7 sm:py-5.5 text-[#F1F0EB] shadow-sm"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            {/* Left: Title, Description & Primary Actions */}
            <div className="lg:col-span-7 space-y-2 lg:pr-4">
              <div className="text-[10.5px] font-mono uppercase tracking-[0.14em] text-[#9AA5B1]">
                UNIVERSAL DIGITAL ELECTRONICS VIRTUAL TRAINER
              </div>
              <h1
                id="dashboard-hero-heading"
                className="text-xl sm:text-[25px] font-bold text-white tracking-tight leading-tight"
              >
                LogicBench Virtual Laboratory
              </h1>
              <p className="text-xs sm:text-[13px] text-[#C5CCD4] leading-relaxed max-w-xl">
                Build and verify real digital electronics circuits manually. Insert TTL, CMOS, and
                static RAM packages into the five IC sockets, wire explicit +5V and GND power
                rails, route physical patch cords, and observe authentic IC-level behavior.
              </p>
              <div className="pt-1.5 flex flex-wrap items-center gap-2.5">
                <a
                  href={getPathForView('workspace')}
                  onClick={(e) => handleNavClick(e, 'workspace')}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded bg-[#4A708B] hover:bg-[#57809D] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <span>Open Virtual Laboratory</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded bg-[#20272F] hover:bg-[#1A2027] border border-[#3E4956] text-[#F1F0EB] text-xs font-semibold transition-colors cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-[#C5CCD4]" aria-hidden="true" />
                  <span>Open Project File</span>
                </button>
              </div>
            </div>

            {/* Right: Vertical Divider + 2×2 Dark Hardware Stat Cards */}
            <div className="lg:col-span-5 lg:border-l lg:border-[#3A4551] lg:pl-6">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="bg-[#20272F] border border-[#36404B] rounded-md px-3.5 py-2.5">
                  <div className="text-[10.5px] text-[#A3ADB8]">IC Library</div>
                  <div className="text-lg font-mono font-bold text-white tracking-tight leading-snug mt-0.5">
                    {icCount} ICs
                  </div>
                  <div className="text-[10.5px] text-[#8D97A3] mt-0.5">74xx · 4077 · 6116</div>
                </div>

                <div className="bg-[#20272F] border border-[#36404B] rounded-md px-3.5 py-2.5">
                  <div className="text-[10.5px] text-[#A3ADB8]">Digital I/O</div>
                  <div className="text-lg font-mono font-bold text-white tracking-tight leading-snug mt-0.5">
                    16 / 16
                  </div>
                  <div className="text-[10.5px] text-[#8D97A3] mt-0.5">Switches · LEDs</div>
                </div>

                <div className="bg-[#20272F] border border-[#36404B] rounded-md px-3.5 py-2.5">
                  <div className="text-[10.5px] text-[#A3ADB8]">Display Hardware</div>
                  <div className="text-lg font-mono font-bold text-white tracking-tight leading-snug mt-0.5">
                    1 × CA
                  </div>
                  <div className="text-[10.5px] text-[#8D97A3] mt-0.5">Onboard LTS542</div>
                </div>

                <div className="bg-[#20272F] border border-[#36404B] rounded-md px-3.5 py-2.5">
                  <div className="text-[10.5px] text-[#A3ADB8]">IC Sockets</div>
                  <div className="text-lg font-mono font-bold text-white tracking-tight leading-snug mt-0.5">
                    5 Soc
                  </div>
                  <div className="text-[10.5px] text-[#8D97A3] mt-0.5">4×16-pin + 1×24-pin RAM</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Main Grid: Compact Lower Elements (Restored to Before so Zero Scrolling is Needed) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
          {/* Left: Start / Import + Tip */}
          <div className="lg:col-span-4 flex flex-col gap-2.5">
            <section
              aria-labelledby="new-circuit-heading"
              className="bg-white border border-[#D5D4CE] rounded-md p-3.5 space-y-2.5"
            >
              <h2
                id="new-circuit-heading"
                className="text-[11px] font-semibold uppercase tracking-wider text-[#1A1E24] font-mono"
              >
                New Circuit Project
              </h2>
              <form onSubmit={handleCreate} className="space-y-2">
                <div>
                  <label
                    htmlFor="new-project-name-input"
                    className="block text-[11px] text-[#6B727A] mb-1"
                  >
                    Project Name
                  </label>
                  <input
                    id="new-project-name-input"
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="e.g. Lab 04 — 4-Bit Adder"
                    className="w-full px-2.5 py-1.5 text-xs bg-[#F8F7F4] border border-[#D5D4CE] rounded focus:outline-none focus:border-[#4A708B]"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-[#4A708B] text-white text-xs font-semibold hover:bg-[#3D5E76] transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Create Blank Bench
                </button>
              </form>

              <div className="border-t border-[#E6E5E0] pt-2.5 space-y-1.5">
                <div className="text-[11px] text-[#6B727A]">Or load a saved project file (.json):</div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  aria-label="Import LogicBench project JSON file"
                  onChange={handleFileImport}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-[#F4F3EF] border border-[#D5D4CE] text-[#1A1E24] text-xs font-medium hover:bg-[#EAE8E1] transition-colors cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  Import Project JSON
                </button>
                {importError && <div className="text-[11px] text-[#B83A32]">{importError}</div>}
              </div>
            </section>

            <section
              data-testid="active-session-tip"
              aria-labelledby="active-session-tip-heading"
              className="bg-white border border-[#D5D4CE] rounded-md p-3.5 space-y-1 flex-1 flex flex-col justify-center"
            >
              <h2
                id="active-session-tip-heading"
                className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#1A1E24]"
              >
                Active Session Tip
              </h2>
              <p className="text-[11.5px] text-[#555C64] leading-snug">
                Click any empty socket on the Digital Trainer Board to browse and insert an IC. Use{' '}
                <span className="font-mono font-semibold text-[#1A1E24]">Save Project</span> in the
                trainer toolbar anytime to save your circuit locally as JSON.
              </p>
            </section>
          </div>

          {/* Right: Warm Welcome & Creator Note by B R Vikram */}
          <section
            data-testid="creator-welcome-panel"
            aria-labelledby="creator-welcome-heading"
            className="lg:col-span-8 bg-white border border-[#D5D4CE] rounded-md overflow-hidden flex flex-col justify-between"
          >
            <div className="p-3.5 sm:p-4 space-y-2.5">
              {/* Creator Attribution Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E6E5E0]">
                <div className="flex items-center gap-2.5">
                  <div
                    aria-hidden="true"
                    className="w-8 h-8 rounded-md bg-[#242B33] text-[#F1F0EB] flex items-center justify-center font-mono text-xs font-bold tracking-wider shrink-0"
                  >
                    BV
                  </div>
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-widest text-[#4A708B] font-semibold">
                      Welcome to Your Personal Digital Lab
                    </div>
                    <h2
                      id="creator-welcome-heading"
                      className="text-[15px] font-semibold text-[#1A1E24] leading-snug"
                    >
                      Built with Care by B R Vikram
                    </h2>
                  </div>
                </div>
                <a
                  href={getPathForView('about')}
                  onClick={(e) => handleNavClick(e, 'about')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#D5D4CE] bg-[#F8F7F4] hover:border-[#4A708B] text-[11px] font-mono text-[#38414B] transition-colors cursor-pointer"
                >
                  <HeartHandshake className="w-3.5 h-3.5 text-[#587965]" aria-hidden="true" />
                  <span>About Us &amp; Platform Guide →</span>
                </a>
              </div>

              {/* Feel-Good Encouraging Message */}
              <div className="space-y-1.5">
                <p className="text-[12.5px] text-[#2B323A] leading-snug">
                  Learning digital electronics should feel exciting — never intimidating. Whether you
                  are testing your first NAND gate or storing data in a 6116 Static RAM chip,{' '}
                  <strong className="font-semibold text-[#1A1E24]">LogicBench</strong> gives you a
                  calm, reliable trainer kit where you can experiment freely and watch every bit come
                  alive.
                </p>
                <p className="text-[12.5px] text-[#4D545C] leading-snug">
                  No loose breadboard wires, no bent pins, and no sign-in required — just clean
                  circuits, clear pin names matching your lab manual, and instant feedback for every
                  lab session.
                </p>
              </div>

              {/* Quick Launch Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-0.5">
                <a
                  href={getPathForView('experiments')}
                  onClick={(e) => handleNavClick(e, 'experiments')}
                  className="text-left p-2.5 rounded-md border border-[#D5D4CE] bg-[#FAF9F6] hover:bg-[#F1F0EB] hover:border-[#4A708B] transition-colors group cursor-pointer block"
                >
                  <div className="flex items-center justify-between mb-1">
                    <FlaskConical className="w-4 h-4 text-[#4A708B]" aria-hidden="true" />
                    <ArrowRight
                      className="w-3.5 h-3.5 text-[#8A9199] group-hover:text-[#1A1E24] transition-colors"
                      aria-hidden="true"
                    />
                  </div>
                  <h3 className="text-xs font-semibold text-[#1A1E24]">Guided Experiments</h3>
                  <div className="text-[11px] text-[#5B636B] mt-0.5 leading-snug">
                    Step-by-step lab procedures with one-click prebuilt circuits &amp; truth tables.
                  </div>
                </a>

                <a
                  href={getPathForView('library')}
                  onClick={(e) => handleNavClick(e, 'library')}
                  className="text-left p-2.5 rounded-md border border-[#D5D4CE] bg-[#FAF9F6] hover:bg-[#F1F0EB] hover:border-[#4A708B] transition-colors group cursor-pointer block"
                >
                  <div className="flex items-center justify-between mb-1">
                    <BookOpen className="w-4 h-4 text-[#587965]" aria-hidden="true" />
                    <ArrowRight
                      className="w-3.5 h-3.5 text-[#8A9199] group-hover:text-[#1A1E24] transition-colors"
                      aria-hidden="true"
                    />
                  </div>
                  <h3 className="text-xs font-semibold text-[#1A1E24]">IC Pinouts &amp; Logic</h3>
                  <div className="text-[11px] text-[#5B636B] mt-0.5 leading-snug">
                    Clear DIP pin diagrams and internal structures for all {icCount} lab ICs.
                  </div>
                </a>

                <a
                  href={getPathForView('workspace')}
                  onClick={(e) => handleNavClick(e, 'workspace')}
                  className="text-left p-2.5 rounded-md border border-[#D5D4CE] bg-[#FAF9F6] hover:bg-[#F1F0EB] hover:border-[#4A708B] transition-colors group cursor-pointer block"
                >
                  <div className="flex items-center justify-between mb-1">
                    <Cpu className="w-4 h-4 text-[#242B33]" aria-hidden="true" />
                    <ArrowRight
                      className="w-3.5 h-3.5 text-[#8A9199] group-hover:text-[#1A1E24] transition-colors"
                      aria-hidden="true"
                    />
                  </div>
                  <h3 className="text-xs font-semibold text-[#1A1E24]">Digital Trainer Bench</h3>
                  <div className="text-[11px] text-[#5B636B] mt-0.5 leading-snug">
                    Wire custom designs freely with live input &amp; output pin labeling.
                  </div>
                </a>
              </div>
            </div>

            {/* Warm Sign-Off Footer */}
            <div className="px-4 py-2 bg-[#F8F7F4] border-t border-[#E6E5E0] flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
              <div className="flex items-center gap-2 text-[#4D545C]">
                <Sparkles className="w-3.5 h-3.5 text-[#587965]" aria-hidden="true" />
                <span>Keep building, stay curious, and enjoy every moment of engineering.</span>
              </div>
              <div className="font-mono font-semibold text-[#242B33]">— B R Vikram</div>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
};
