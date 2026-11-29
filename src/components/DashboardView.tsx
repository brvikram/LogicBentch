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
import { parseAndValidateProject } from '../storage/projectStorage';
import { useLabStore } from '../store/useLabStore';

export const DashboardView: React.FC = () => {
  const newProject = useLabStore((s) => s.newProject);
  const setActiveView = useLabStore((s) => s.setActiveView);
  const importProjectDocument = useLabStore((s) => s.importProjectDocument);

  const [newTitle, setNewTitle] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const icCount = getAllICDefinitions().length;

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
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7 space-y-6">
      {/* OG Dark Slate Hero Banner with 2×2 Hardware Spec Cards */}
      <section
        data-testid="dashboard-og-hero"
        className="bg-[#28313A] border border-[#1E252C] rounded-md px-6 py-7 sm:px-8 sm:py-8 text-[#F1F0EB] shadow-sm"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
          {/* Left: Title, Description & Primary Actions */}
          <div className="lg:col-span-7 space-y-4 lg:pr-6">
            <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#9AA5B1]">
              DT-1004 UNIVERSAL DIGITAL CIRCUIT TRAINER
            </div>
            <h1 className="text-3xl sm:text-[34px] font-bold text-white tracking-tight leading-tight">
              LogicBench Virtual Laboratory
            </h1>
            <p className="text-sm sm:text-[15px] text-[#C5CCD4] leading-relaxed max-w-xl">
              Build and verify real digital electronics circuits manually. Insert TTL, CMOS, and
              static RAM packages into the five ZIF sockets, route physical patch cords, apply
              clock transitions, and observe authentic IC-level behavior.
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setActiveView('workspace')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-[#4A708B] hover:bg-[#57809D] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <span>Open Virtual Laboratory</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-[#20272F] hover:bg-[#1A2027] border border-[#3E4956] text-[#F1F0EB] text-sm font-semibold transition-colors cursor-pointer"
              >
                <FolderOpen className="w-4 h-4 text-[#C5CCD4]" />
                <span>Open Project File</span>
              </button>
            </div>
          </div>

          {/* Right: Vertical Divider + 2×2 Dark Hardware Stat Cards */}
          <div className="lg:col-span-5 lg:border-l lg:border-[#3A4551] lg:pl-7">
            <div className="grid grid-cols-2 gap-3.5">
              <div className="bg-[#20272F] border border-[#36404B] rounded-md p-4">
                <div className="text-xs text-[#A3ADB8]">IC Library</div>
                <div className="mt-1.5 text-2xl font-mono font-bold text-white tracking-tight">
                  {icCount} ICs
                </div>
                <div className="mt-1.5 text-xs text-[#8D97A3]">74xx · 4077 · 6116</div>
              </div>

              <div className="bg-[#20272F] border border-[#36404B] rounded-md p-4">
                <div className="text-xs text-[#A3ADB8]">Digital I/O</div>
                <div className="mt-1.5 text-2xl font-mono font-bold text-white tracking-tight">
                  16 / 16
                </div>
                <div className="mt-1.5 text-xs text-[#8D97A3]">Switches · LEDs</div>
              </div>

              <div className="bg-[#20272F] border border-[#36404B] rounded-md p-4">
                <div className="text-xs text-[#A3ADB8]">Display Hardware</div>
                <div className="mt-1.5 text-2xl font-mono font-bold text-white tracking-tight">
                  1 × CA
                </div>
                <div className="mt-1.5 text-xs text-[#8D97A3]">Onboard LTS542</div>
              </div>

              <div className="bg-[#20272F] border border-[#36404B] rounded-md p-4">
                <div className="text-xs text-[#A3ADB8]">ZIF IC Sockets</div>
                <div className="mt-1.5 text-2xl font-mono font-bold text-white tracking-tight">
                  5 ZIF
                </div>
                <div className="mt-1.5 text-xs text-[#8D97A3]">4×16-pin + 1×24-pin RAM</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Grid: New Project / Import + Personal Welcome & Creator Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Start / Import */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-[#D5D4CE] rounded-md p-5 space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[#1A1E24] font-mono">
              New Circuit Project
            </h2>
            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <label className="block text-xs text-[#6B727A] mb-1">Project Name</label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Lab 04 — 4-Bit Adder"
                  className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-[#D5D4CE] rounded focus:outline-none focus:border-[#4A708B]"
                />
              </div>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded bg-[#4A708B] text-white text-sm font-medium hover:bg-[#3D5E76] transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Create Blank Bench
              </button>
            </form>

            <div className="border-t border-[#E6E5E0] pt-4 space-y-2">
              <div className="text-xs text-[#6B727A]">Or load a saved project file (.json) from your computer:</div>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileImport}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded bg-[#F4F3EF] border border-[#D5D4CE] text-[#1A1E24] text-xs font-medium hover:bg-[#EAE8E1] transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Import Project JSON
              </button>
              {importError && <div className="text-xs text-[#B83A32]">{importError}</div>}
            </div>
          </div>

          <div className="bg-white border border-[#D5D4CE] rounded-md p-5 space-y-2">
            <div className="text-xs font-mono font-semibold uppercase tracking-wider text-[#1A1E24]">
              Active Session Tip
            </div>
            <p className="text-xs text-[#555C64] leading-relaxed">
              Click any empty ZIF socket directly on the DT-1004 trainer board to browse and drop in an
              IC. Use <span className="font-mono font-semibold text-[#1A1E24]">Save Project</span> in the
              top bar anytime to download your circuit locally as a JSON file.
            </p>
          </div>
        </div>

        {/* Right: Warm Welcome & Creator Note by B R Vikram */}
        <div
          data-testid="creator-welcome-panel"
          className="lg:col-span-8 bg-white border border-[#D5D4CE] rounded-md overflow-hidden flex flex-col justify-between"
        >
          <div className="p-6 space-y-5">
            {/* Creator Attribution Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E6E5E0]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-md bg-[#242B33] text-[#F1F0EB] flex items-center justify-center font-mono text-sm font-bold tracking-wider">
                  BV
                </div>
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-widest text-[#4A708B] font-semibold">
                    Welcome to Your Personal Digital Lab
                  </div>
                  <h2 className="text-lg font-semibold text-[#1A1E24]">
                    Built with Care by B R Vikram
                  </h2>
                </div>
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded border border-[#D5D4CE] bg-[#F8F7F4] text-xs font-mono text-[#38414B]">
                <HeartHandshake className="w-3.5 h-3.5 text-[#587965]" />
                <span>Made for Stress-Free Learning</span>
              </div>
            </div>

            {/* Feel-Good Encouraging Message */}
            <div className="space-y-3">
              <p className="text-sm text-[#2B323A] leading-relaxed">
                Learning digital electronics should feel exciting — never intimidating. Whether you are
                testing your very first NAND gate or storing bytes inside a 6116 Static RAM chip,{' '}
                <strong className="font-semibold text-[#1A1E24]">LogicBench</strong> gives you a calm,
                reliable trainer kit where you can experiment freely, make mistakes safely, and watch
                every bit come alive in real time.
              </p>
              <p className="text-sm text-[#4D545C] leading-relaxed">
                No loose breadboard wires, no bent IC pins, and no sign-in required — just clean
                circuits, clear pin names that match your lab manual, and instant feedback so you walk
                into every lab session feeling confident and prepared.
              </p>
            </div>

            {/* Quick Launch Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <button
                type="button"
                onClick={() => setActiveView('experiments')}
                className="text-left p-4 rounded-md border border-[#D5D4CE] bg-[#FAF9F6] hover:bg-[#F1F0EB] hover:border-[#4A708B] transition-colors group cursor-pointer"
              >
                <div className="flex items-center justify-between mb-2">
                  <FlaskConical className="w-4 h-4 text-[#4A708B]" />
                  <ArrowRight className="w-3.5 h-3.5 text-[#8A9199] group-hover:text-[#1A1E24] transition-colors" />
                </div>
                <div className="text-sm font-semibold text-[#1A1E24]">Guided Experiments</div>
                <div className="text-xs text-[#5B636B] mt-1 leading-relaxed">
                  Step-by-step lab procedures with one-click prebuilt circuits &amp; truth tables.
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveView('library')}
                className="text-left p-4 rounded-md border border-[#D5D4CE] bg-[#FAF9F6] hover:bg-[#F1F0EB] hover:border-[#4A708B] transition-colors group cursor-pointer"
              >
                <div className="flex items-center justify-between mb-2">
                  <BookOpen className="w-4 h-4 text-[#587965]" />
                  <ArrowRight className="w-3.5 h-3.5 text-[#8A9199] group-hover:text-[#1A1E24] transition-colors" />
                </div>
                <div className="text-sm font-semibold text-[#1A1E24]">IC Pinouts &amp; Logic</div>
                <div className="text-xs text-[#5B636B] mt-1 leading-relaxed">
                  Clear DIP pin diagrams and internal structures for all {getAllICDefinitions().length} lab ICs.
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveView('workspace')}
                className="text-left p-4 rounded-md border border-[#D5D4CE] bg-[#FAF9F6] hover:bg-[#F1F0EB] hover:border-[#4A708B] transition-colors group cursor-pointer"
              >
                <div className="flex items-center justify-between mb-2">
                  <Cpu className="w-4 h-4 text-[#242B33]" />
                  <ArrowRight className="w-3.5 h-3.5 text-[#8A9199] group-hover:text-[#1A1E24] transition-colors" />
                </div>
                <div className="text-sm font-semibold text-[#1A1E24]">DT-1004 Bench</div>
                <div className="text-xs text-[#5B636B] mt-1 leading-relaxed">
                  Wire your own custom designs with live switch &amp; LED pin labeling.
                </div>
              </button>
            </div>
          </div>

          {/* Warm Sign-Off Footer */}
          <div className="px-6 py-3.5 bg-[#F8F7F4] border-t border-[#E6E5E0] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-[#4D545C]">
              <Sparkles className="w-3.5 h-3.5 text-[#587965]" />
              <span>Keep building, stay curious, and enjoy every moment of engineering.</span>
            </div>
            <div className="font-mono font-semibold text-[#242B33]">— B R Vikram</div>
          </div>
        </div>
      </div>
    </div>
  );
};
