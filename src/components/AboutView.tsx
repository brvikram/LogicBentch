import React from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Cpu,
  FlaskConical,
  HeartHandshake,
  Layers,
  Mail,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { MANUAL_EXPERIMENTS } from '../experiments/templates';
import { getAllICDefinitions } from '../ic-library';
import { useLabStore } from '../store/useLabStore';
import { LogicText } from './LogicLabel';

export const AboutView: React.FC = () => {
  const setActiveView = useLabStore((s) => s.setActiveView);
  const allICs = getAllICDefinitions();
  const totalParts = MANUAL_EXPERIMENTS.reduce((acc, exp) => acc + exp.parts.length, 0);

  const pillars = [
    {
      icon: Cpu,
      tag: 'Core Module 01 · Virtual Bench',
      title: 'Virtual Digital Trainer Kit (DKT)',
      subtitle: '5 Universal IC Sockets · Explicit +5V & GND Rails',
      description:
        'An interactive digital hardware bench with four 16-pin sockets (Soc-1 to Soc-4) and one 24-pin static RAM socket (Soc-5). Every IC requires explicit +5V (VCC) and GND wiring just like a physical laboratory trainer, paired with 16 toggle switches (SW0–SW15), 16 logic LEDs (L0–L15), manual/step/auto clock & pulse generators, and an onboard common-anode 7-segment display (LTS542).',
      footerLeft: 'Sockets: Soc-1..4 (16P) · Soc-5 (24P)',
      footerRight: '16 Switches · 16 LEDs · LTS542',
    },
    {
      icon: BookOpen,
      tag: 'Core Module 02 · Reference Studio',
      title: '25-IC Semiconductor Reference Studio',
      subtitle: 'TTL 74xx · CMOS 4077 · 6116 Static RAM',
      description:
        'Complete datasheet-grade documentation for all 25 laboratory ICs. Each chip includes a physical DIP package pinout with internal gate wiring, a pin-by-pin function reference table, a structured multi-column truth table, and an interactive IEEE/ANSI internal logic schematic with a one-click DIP Pinout toggle.',
      footerLeft: 'Packages: DIP-14 · DIP-16 · DIP-24',
      footerRight: 'IEEE/ANSI Logic + DIP Pinout',
    },
    {
      icon: FlaskConical,
      tag: 'Core Module 03 · Lab Curriculum',
      title: '12 Curriculum Lab Experiments (29 Prebuilt Circuits)',
      subtitle: 'Live Truth-Table Verification in the Trainer Inspector',
      description:
        'Every experiment from basic logic gates and Karnaugh maps to 4-bit adders, magnitude comparators, multiplexers, encoders/decoders, 7-segment drivers, flip-flops, counters, shift registers, and 6116 RAM is pre-wired with grouped input spacing and a live Truth Table Companion right inside the Trainer Lab Inspector.',
      footerLeft: '12 Structured Lab Experiments',
      footerRight: '29 Interactive Prebuilt Circuits',
    },
    {
      icon: ShieldCheck,
      tag: 'Core Module 04 · Academic Precision',
      title: 'Exam-Accurate Notation & Independent Local Workflow',
      subtitle: 'True Overline Bars · Offline JSON Project Files',
      description:
        'Built specifically for students and educators: all active-low signals use proper overline bar notation instead of confusing tilde (~) prefixes, procedures refer directly to IC pin names rather than switch numbers, and projects save directly to your computer as .logicbench.json files with zero sign-in or cloud dependency.',
      footerLeft: 'Standard Overline Active-Low Notation',
      footerRight: 'Local .logicbench.json Storage',
    },
  ];

  return (
    <main
      data-testid="about-us-view"
      className="flex-1 min-h-0 overflow-y-auto bg-[#F1F0EB] text-[#20252B]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 sm:py-4 space-y-3.5">
        {/* 1. Executive Dark-Slate Hero Banner */}
        <section
          data-testid="about-hero-banner"
          className="bg-[#28313A] border border-[#1E252C] rounded-md px-5 py-4 sm:px-6 sm:py-5 text-[#F1F0EB] shadow-sm"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-6 space-y-2">
              <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#8CE0AC]">
                ABOUT LOGICBENCH · UNIVERSAL DIGITAL ELECTRONICS VIRTUAL TRAINER
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight leading-tight">
                A Complete Virtual Digital Electronics Laboratory Built for Students
              </h1>
              <p className="text-xs sm:text-[13px] text-[#C5CCD4] leading-relaxed">
                <strong className="text-white font-semibold">LogicBench</strong> was designed and
                developed by <strong className="text-white font-semibold">B R Vikram</strong> to
                give engineering students, educators, and hobbyists a reliable, distraction-free
                digital circuit trainer. Wire authentic TTL, CMOS, and Static RAM chips, verify
                truth tables live on the bench, and master digital logic with complete confidence.
              </p>
              <div className="pt-1 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveView('workspace')}
                  className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded bg-[#4A708B] hover:bg-[#57809D] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <span>Open Digital Trainer Lab</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('experiments')}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded bg-[#20272F] hover:bg-[#1A2027] border border-[#3E4956] text-[#F1F0EB] text-xs font-semibold transition-colors cursor-pointer"
                >
                  <FlaskConical className="w-3.5 h-3.5 text-[#8CE0AC]" />
                  <span>Explore 12 Lab Experiments</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveView('library')}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded bg-[#20272F] hover:bg-[#1A2027] border border-[#3E4956] text-[#F1F0EB] text-xs font-semibold transition-colors cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#C5CCD4]" />
                  <span>Browse 25-IC Library</span>
                </button>
              </div>
            </div>

            {/* Right: 2×2 Platform & Creator At-a-Glance Metrics (6-col aligned) */}
            <div className="lg:col-span-6 lg:border-l lg:border-[#3A4551] lg:pl-5">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="bg-[#20272F] border border-[#36404B] rounded-md px-3.5 py-2.5">
                  <div className="text-[10.5px] text-[#A3ADB8]">Created &amp; Engineered By</div>
                  <div className="text-base font-mono font-bold text-[#8CE0AC] tracking-tight mt-0.5">
                    B R Vikram
                  </div>
                  <a
                    href="mailto:brvikram07@gmail.com"
                    className="inline-flex items-center gap-1 text-[11px] font-mono text-[#C5CCD4] hover:text-white underline underline-offset-2 mt-0.5"
                  >
                    <Mail className="w-3 h-3 text-[#8CE0AC]" />
                    <span>brvikram07@gmail.com</span>
                  </a>
                </div>

                <div className="bg-[#20272F] border border-[#36404B] rounded-md px-3.5 py-2.5">
                  <div className="text-[10.5px] text-[#A3ADB8]">Semiconductor Library</div>
                  <div className="text-base font-mono font-bold text-white tracking-tight mt-0.5">
                    {allICs.length} Verified ICs
                  </div>
                  <div className="text-[11px] font-mono text-[#8D97A3] mt-0.5">
                    TTL 74xx · CMOS 4077 · 6116
                  </div>
                </div>

                <div className="bg-[#20272F] border border-[#36404B] rounded-md px-3.5 py-2.5">
                  <div className="text-[10.5px] text-[#A3ADB8]">Lab Curriculum</div>
                  <div className="text-base font-mono font-bold text-white tracking-tight mt-0.5">
                    12 Exps · {totalParts} Circuits
                  </div>
                  <div className="text-[11px] font-mono text-[#8D97A3] mt-0.5">
                    Pre-wired &amp; Live-Testable
                  </div>
                </div>

                <div className="bg-[#20272F] border border-[#36404B] rounded-md px-3.5 py-2.5">
                  <div className="text-[10.5px] text-[#A3ADB8]">Trainer Bench</div>
                  <div className="text-base font-mono font-bold text-white tracking-tight mt-0.5">
                    5 Sockets · 32 I/O
                  </div>
                  <div className="text-[11px] font-mono text-[#8D97A3] mt-0.5">
                    Soc-1..5 · 16 SW · 16 LED
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Symmetric 6:6 Row — Creator Story & Contact + Core Engineering Standards */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
          {/* Left (6 cols): Creator Spotlight & Direct Contact Card */}
          <section className="lg:col-span-6 bg-white border border-[#C9C9C3] rounded-md overflow-hidden flex flex-col justify-between">
            <div>
              <div className="px-4 py-2.5 bg-[#E8E7E2] border-b border-[#C9C9C3] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <HeartHandshake className="w-4 h-4 text-[#456A83]" />
                  <h2 className="text-sm font-semibold text-[#20252B]">
                    Why LogicBench Was Built — Creator &amp; Contact
                  </h2>
                </div>
                <span className="text-[11px] font-mono text-[#555C62]">Mission &amp; Author</span>
              </div>

              <div className="p-4 space-y-3 text-xs text-[#2B323A] leading-relaxed">
                {/* Creator Profile + Email Contact Strip */}
                <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded bg-[#F7F6F2] border border-[#DFDED8]">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-md bg-[#28313A] text-white flex items-center justify-center font-mono text-xs font-bold tracking-wider shrink-0">
                      BV
                    </div>
                    <div>
                      <div className="text-[10.5px] font-mono uppercase tracking-wider text-[#456A83] font-semibold">
                        Creator &amp; Lead Developer
                      </div>
                      <div className="text-sm font-bold text-[#20252B]">B R Vikram</div>
                      <div className="text-[11px] text-[#555C62]">
                        Digital Electronics Virtual Lab Architect
                      </div>
                    </div>
                  </div>

                  <a
                    href="mailto:brvikram07@gmail.com"
                    data-testid="creator-email-link"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#28313A] hover:bg-[#34404C] text-[#F1F0EB] font-mono text-[11.5px] font-medium transition-colors"
                  >
                    <Mail className="w-3.5 h-3.5 text-[#8CE0AC]" />
                    <span>brvikram07@gmail.com</span>
                  </a>
                </div>

                <p>
                  In physical electronics laboratories, students often spend more time debugging
                  loose breadboard contacts, bent IC pins, or faulty patch cords than actually
                  understanding how digital circuits work. At the same time, many software
                  simulators hide real IC pinouts behind abstract gate symbols that do not match the
                  physical DIP packages used on university lab benches.
                </p>

                <p>
                  <strong className="font-semibold text-[#20252B]">LogicBench</strong> bridges both
                  worlds: you work directly with authentic 14-pin, 16-pin, and 24-pin DIP packages
                  inside sockets <strong className="font-mono">Soc-1</strong> through{' '}
                  <strong className="font-mono">Soc-5</strong>, connect real{' '}
                  <strong className="font-mono">+5V (VCC)</strong> and{' '}
                  <strong className="font-mono">GND</strong> rails, and verify live pin-level
                  states, timing waveforms, and truth tables without hardware frustration.
                </p>

                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <div className="px-3 py-2 rounded border border-[#E2E1DC] bg-[#FAF9F6]">
                    <div className="text-[10.5px] font-mono uppercase text-[#555C62]">
                      Direct Email Contact
                    </div>
                    <div className="font-mono text-xs font-semibold text-[#20252B] mt-0.5">
                      brvikram07@gmail.com
                    </div>
                  </div>
                  <div className="px-3 py-2 rounded border border-[#E2E1DC] bg-[#FAF9F6]">
                    <div className="text-[10.5px] font-mono uppercase text-[#555C62]">
                      Educational Focus
                    </div>
                    <div className="font-mono text-xs font-semibold text-[#2E523D] mt-0.5">
                      Practical Lab &amp; Exam Mastery
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-4 py-2 bg-[#F4F3EF] border-t border-[#D5D4CE] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#303840]">
              <span>Questions or academic feedback: brvikram07@gmail.com</span>
              <span className="font-semibold text-[#20252B]">— B R Vikram</span>
            </div>
          </section>

          {/* Right (6 cols): Student-First Laboratory Principles Checklist */}
          <section className="lg:col-span-6 bg-white border border-[#C9C9C3] rounded-md overflow-hidden flex flex-col justify-between">
            <div>
              <div className="px-4 py-2.5 bg-[#E8E7E2] border-b border-[#C9C9C3] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-[#456A83]" />
                  <h2 className="text-sm font-semibold text-[#20252B]">
                    What Makes LogicBench Different
                  </h2>
                </div>
                <span className="text-[11px] font-mono text-[#555C62]">Lab Standards</span>
              </div>

              <div className="p-4 space-y-2.5 text-xs text-[#2B323A]">
                <div className="flex items-start gap-2.5 p-2 rounded bg-[#FAF9F6] border border-[#E6E5E0]">
                  <CheckCircle2 className="w-4 h-4 text-[#2E523D] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-[#20252B]">
                      Mandatory +5V (VCC) &amp; GND Power Wiring
                    </div>
                    <p className="text-[11.5px] text-[#555C62] leading-snug mt-0.5">
                      Every socket features dedicated top +5V and bottom GND terminals. ICs operate
                      only when their VCC and GND pins are properly wired — teaching authentic bench
                      discipline.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2 rounded bg-[#FAF9F6] border border-[#E6E5E0]">
                  <CheckCircle2 className="w-4 h-4 text-[#2E523D] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-[#20252B]">
                      Exam-Standard Overline Bar Notation (<LogicText text="~CLR, ~PRE, ~RD, ~WR" />)
                    </div>
                    <p className="text-[11.5px] text-[#555C62] leading-snug mt-0.5">
                      Active-low pins and Boolean complement expressions render with crisp top bars
                      everywhere across sockets, truth tables, and gate-level schematics.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2 rounded bg-[#FAF9F6] border border-[#E6E5E0]">
                  <CheckCircle2 className="w-4 h-4 text-[#2E523D] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-[#20252B]">
                      Grouped Input Switch Spacing &amp; Real Pin Labels
                    </div>
                    <p className="text-[11.5px] text-[#555C62] leading-snug mt-0.5">
                      Multi-input circuits leave a blank separator switch between input buses (such
                      as A3..A0 and B3..B0) and display live IC pin names directly on each switch
                      and LED.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2 rounded bg-[#FAF9F6] border border-[#E6E5E0]">
                  <CheckCircle2 className="w-4 h-4 text-[#2E523D] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-[#20252B]">
                      Live Inspector Truth-Table Companion
                    </div>
                    <p className="text-[11.5px] text-[#555C62] leading-snug mt-0.5">
                      When any prebuilt experiment is loaded, the Trainer Lab Inspector displays its
                      interactive truth table so students can click Try or Test All directly on the
                      bench.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-4 py-2 bg-[#F4F3EF] border-t border-[#D5D4CE] text-[11px] font-mono text-[#303840] flex items-center justify-between">
              <span>100% Client-Side Digital Simulation Engine</span>
              <span className="text-[#2E523D] font-semibold">Zero Cloud Lock-In</span>
            </div>
          </section>
        </div>

        {/* 3. Symmetric 6:6 Row — Four Core Platform Architecture Pillars */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
          {pillars.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.title}
                className="lg:col-span-6 bg-white border border-[#C9C9C3] rounded-md overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="px-4 py-2 bg-[#E8E7E2] border-b border-[#C9C9C3] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Icon className="w-4 h-4 text-[#456A83]" />
                      <h3 className="text-xs sm:text-sm font-semibold text-[#20252B]">
                        {pillar.title}
                      </h3>
                    </div>
                    <span className="text-[10.5px] font-mono text-[#555C62] shrink-0">
                      {pillar.tag}
                    </span>
                  </div>
                  <div className="p-4 space-y-1.5">
                    <div className="text-[11px] font-mono font-semibold text-[#456A83]">
                      {pillar.subtitle}
                    </div>
                    <p className="text-xs text-[#3F464D] leading-relaxed">{pillar.description}</p>
                  </div>
                </div>
                <div className="px-4 py-2 bg-[#F4F3EF] border-t border-[#D5D4CE] text-[11px] font-mono text-[#4D545C] flex items-center justify-between gap-2">
                  <span>{pillar.footerLeft}</span>
                  <span className="font-semibold text-[#20252B]">{pillar.footerRight}</span>
                </div>
              </div>
            );
          })}
        </section>

        {/* 4. Symmetric 6:6 Row — All 12 Curriculum Experiments & All 25 Supported ICs */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
          {/* Left (6 cols): All 12 Lab Manual Experiments */}
          <section className="lg:col-span-6 bg-white border border-[#C9C9C3] rounded-md overflow-hidden flex flex-col justify-between">
            <div className="px-4 py-2.5 bg-[#E8E7E2] border-b border-[#C9C9C3] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#456A83]" />
                <h2 className="text-sm font-semibold text-[#20252B]">
                  Complete Lab Curriculum (12 Experiments · {totalParts} Circuits)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveView('experiments')}
                className="text-[11px] font-mono font-semibold text-[#456A83] hover:underline cursor-pointer"
              >
                Open Experiments →
              </button>
            </div>

            <div className="divide-y divide-[#ECEBE6] text-xs flex-1 flex flex-col justify-between">
              {MANUAL_EXPERIMENTS.map((exp) => {
                const expICs = Array.from(new Set(exp.parts.flatMap((p) => p.requiredICs))).join(', ');
                return (
                  <div
                    key={exp.id}
                    className="px-4 py-2 flex-1 flex items-center justify-between gap-3 hover:bg-[#FAF9F6]"
                  >
                    <div className="min-w-0 flex items-baseline gap-2.5">
                      <span className="font-mono font-bold text-[#456A83] whitespace-nowrap">
                        {exp.expLabel}
                      </span>
                      <span className="font-medium text-[#20252B] truncate">{exp.title}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]">
                      <span className="px-1.5 py-0.5 rounded bg-[#F1F0EB] border border-[#DFDED8] text-[#4D545C] whitespace-nowrap">
                        IC {expICs}
                      </span>
                      <span className="text-[#555C62] whitespace-nowrap min-w-[68px] text-right">
                        {exp.parts.length} {exp.parts.length === 1 ? 'Circuit' : 'Circuits'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="px-4 py-2 bg-[#F4F3EF] border-t border-[#D5D4CE] text-[11px] font-mono text-[#4D545C] flex items-center justify-between">
              <span>All 29 prebuilt circuits include explicit +5V &amp; GND wiring</span>
              <span className="font-semibold text-[#2E523D]">100% Live Verified</span>
            </div>
          </section>

          {/* Right (6 cols): All 25 Supported IC Models */}
          <section className="lg:col-span-6 bg-white border border-[#C9C9C3] rounded-md overflow-hidden flex flex-col justify-between">
            <div className="px-4 py-2.5 bg-[#E8E7E2] border-b border-[#C9C9C3] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-[#456A83]" />
                <h2 className="text-sm font-semibold text-[#20252B]">
                  25 Built-In Semiconductor ICs (TTL · CMOS · Static RAM)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveView('library')}
                className="text-[11px] font-mono font-semibold text-[#456A83] hover:underline cursor-pointer"
              >
                Open IC Library →
              </button>
            </div>

            <div className="p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5 flex-1 content-between">
              {allICs.map((ic) => (
                <div
                  key={ic.partNumber}
                  className="px-2.5 py-1.5 rounded border border-[#E0DFD9] bg-[#FAF9F6] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex items-baseline gap-2">
                    <span className="font-mono text-xs font-bold text-[#20252B] shrink-0">
                      {ic.partNumber}
                    </span>
                    <span className="text-[11px] text-[#4D545C] truncate" title={ic.name}>
                      {ic.name}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#EAE9E4] text-[#555C62] shrink-0">
                    {ic.pinCount}P
                  </span>
                </div>
              ))}
              <div className="px-2.5 py-1.5 rounded border border-[#C8D9CE] bg-[#F2F7F4] flex items-center justify-between gap-2">
                <div className="min-w-0 flex items-baseline gap-2">
                  <span className="font-mono text-xs font-bold text-[#2E523D] shrink-0">
                    +5V / GND
                  </span>
                  <span className="text-[11px] text-[#2E523D] truncate">
                    Explicit Socket Power Rails
                  </span>
                </div>
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#DCECE2] text-[#2E523D] font-semibold shrink-0">
                  REQ
                </span>
              </div>
            </div>

            <div className="px-4 py-2 bg-[#F4F3EF] border-t border-[#D5D4CE] text-[11px] font-mono text-[#4D545C] flex items-center justify-between">
              <span>Includes 14-pin, 16-pin &amp; 24-pin DIP packages</span>
              <span className="font-semibold text-[#20252B]">Contact: brvikram07@gmail.com</span>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
};
