import React from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Cpu,
  FlaskConical,
  HeartHandshake,
  Mail,
  Sliders,
  Zap,
} from 'lucide-react';
import { useLabStore } from '../store/useLabStore';
import { LogicText } from './LogicLabel';

export const AboutView: React.FC = () => {
  const setActiveView = useLabStore((s) => s.setActiveView);

  const handleNavClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    view: 'workspace' | 'experiments' | 'library'
  ) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setActiveView(view);
  };

  return (
    <main
      data-testid="about-us-view"
      className="flex-1 min-h-0 overflow-y-auto bg-[#F1F0EB] text-[#20252B]"
    >
      <div className="max-w-7xl mx-auto min-h-full px-4 sm:px-6 py-2.5 flex flex-col justify-center gap-2.5">
        {/* 1. Purpose-Driven Dark-Slate Hero Banner */}
        <section
          data-testid="about-hero-banner"
          className="bg-[#28313A] border border-[#1E252C] rounded-md px-5 py-3.5 sm:px-6 text-[#F1F0EB] shadow-sm"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            <div className="lg:col-span-6 space-y-1.5">
              <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#8CE0AC]">
                REALISTIC LAB-GRADE DIGITAL TRAINER KIT (DKT) SIMULATOR
              </div>
              <h1 className="text-lg sm:text-[22px] font-bold text-white tracking-tight leading-snug">
                Simulate Real DKT Lab Experiments &amp; Master Digital Concepts Faster
              </h1>
              <p className="text-xs text-[#C5CCD4] leading-snug">
                The purpose of <strong className="text-white font-semibold">LogicBench</strong> is
                to simulate a realistic, lab-grade Digital Trainer Kit (DKT) right in your browser.
                Students can wire authentic DKT experiments, test live truth tables, and learn
                digital electronics concepts much faster without struggling with loose wires or
                faulty lab hardware.
              </p>
              <div className="pt-1 flex flex-wrap items-center gap-2">
                <a
                  href="/trainer"
                  onClick={(e) => handleNavClick(e, 'workspace')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#4A708B] hover:bg-[#57809D] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <span>Open Virtual DKT Lab</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
                <a
                  href="/experiments"
                  onClick={(e) => handleNavClick(e, 'experiments')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#20272F] hover:bg-[#1A2027] border border-[#3E4956] text-[#F1F0EB] text-xs font-semibold transition-colors cursor-pointer"
                >
                  <FlaskConical className="w-3.5 h-3.5 text-[#8CE0AC]" aria-hidden="true" />
                  <span>Try DKT Experiments</span>
                </a>
                <a
                  href="/ic-library"
                  onClick={(e) => handleNavClick(e, 'library')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#20272F] hover:bg-[#1A2027] border border-[#3E4956] text-[#F1F0EB] text-xs font-semibold transition-colors cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#C5CCD4]" aria-hidden="true" />
                  <span>Explore IC Pinouts</span>
                </a>
              </div>
            </div>

            {/* Right: 2×2 Student Value Highlights (6-col aligned) */}
            <div className="lg:col-span-6 lg:border-l lg:border-[#3A4551] lg:pl-5">
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-[#20272F] border border-[#36404B] rounded-md px-3 py-2">
                  <div className="text-[10px] text-[#A3ADB8]">Core Purpose</div>
                  <div className="text-sm sm:text-base font-mono font-bold text-white tracking-tight">
                    Lab-Grade DKT
                  </div>
                  <div className="text-[10.5px] font-mono text-[#8D97A3]">
                    Real Sockets · +5V/GND · Switches
                  </div>
                </div>

                <div className="bg-[#20272F] border border-[#36404B] rounded-md px-3 py-2">
                  <div className="text-[10px] text-[#A3ADB8]">Learning Speed</div>
                  <div className="text-sm sm:text-base font-mono font-bold text-[#8CE0AC] tracking-tight">
                    Build &amp; Test Faster
                  </div>
                  <div className="text-[10.5px] font-mono text-[#8D97A3]">
                    Zero Loose Wires · Instant Feedback
                  </div>
                </div>

                <div className="bg-[#20272F] border border-[#36404B] rounded-md px-3 py-2">
                  <div className="text-[10px] text-[#A3ADB8]">Concept Clarity</div>
                  <div className="text-sm sm:text-base font-mono font-bold text-white tracking-tight">
                    Live Truth Tables
                  </div>
                  <div className="text-[10.5px] font-mono text-[#8D97A3]">
                    One-Click Verification on Bench
                  </div>
                </div>

                <div className="bg-[#20272F] border border-[#36404B] rounded-md px-3 py-2">
                  <div className="text-[10px] text-[#A3ADB8]">Created By</div>
                  <div className="text-sm sm:text-base font-mono font-bold text-[#8CE0AC] tracking-tight">
                    B R Vikram
                  </div>
                  <a
                    href="mailto:brvikram07@gmail.com"
                    className="inline-flex items-center gap-1 text-[10.5px] font-mono text-[#C5CCD4] hover:text-white underline underline-offset-2"
                  >
                    <Mail className="w-3 h-3 text-[#8CE0AC]" />
                    <span>brvikram07@gmail.com</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Symmetric 6:6 Row — Purpose of the Simulator + 3-Step Student Workflow */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
          {/* Left (6 cols): Why LogicBench Exists & How It Helps Students */}
          <section className="lg:col-span-6 bg-white border border-[#C9C9C3] rounded-md overflow-hidden flex flex-col justify-between">
            <div>
              <div className="px-3.5 py-2 bg-[#E8E7E2] border-b border-[#C9C9C3] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-[#456A83]" />
                  <h2 className="text-xs sm:text-[13px] font-semibold text-[#20252B]">
                    Purpose of LogicBench — Realistic Lab-Grade DKT Simulation
                  </h2>
                </div>
                <span className="text-[10.5px] font-mono text-[#555C62]">Why It Matters</span>
              </div>

              <div className="p-3 space-y-2 text-xs text-[#2B323A]">
                <div className="flex items-start gap-2.5 p-2 rounded bg-[#FAF9F6] border border-[#E6E5E0]">
                  <CheckCircle2 className="w-4 h-4 text-[#2E523D] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-[#20252B]">
                      Authentic College Digital Trainer Kit (DKT) Experience
                    </div>
                    <p className="text-[11px] text-[#555C62] leading-snug mt-0.5">
                      Simulates the real DKT hardware bench used in university labs — complete with
                      DIP sockets, mandatory <strong className="font-mono">+5V (VCC)</strong> and{' '}
                      <strong className="font-mono">GND</strong> wiring, toggle switches, LEDs,
                      clock pulses, and a 7-segment display.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2 rounded bg-[#FAF9F6] border border-[#E6E5E0]">
                  <CheckCircle2 className="w-4 h-4 text-[#2E523D] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-[#20252B]">
                      Understand Concepts &amp; Build Circuits Faster
                    </div>
                    <p className="text-[11px] text-[#555C62] leading-snug mt-0.5">
                      In physical labs, a single loose patch cord or damaged IC can waste an entire
                      hour. LogicBench removes hardware headaches so you can focus 100% on learning
                      how digital circuits actually behave.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2 rounded bg-[#FAF9F6] border border-[#E6E5E0]">
                  <CheckCircle2 className="w-4 h-4 text-[#2E523D] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-[#20252B]">
                      Exam-Ready Notation &amp; Live Truth-Table Testing
                    </div>
                    <p className="text-[11px] text-[#555C62] leading-snug mt-0.5">
                      Uses proper active-low overline notation (<LogicText text="~CLR, ~PRE, ~RD, ~WR" />)
                      and places an interactive Truth Table right inside the Trainer Lab Inspector
                      so you can test every input state with one click.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-3.5 py-1.5 bg-[#F4F3EF] border-t border-[#D5D4CE] text-[10.5px] font-mono text-[#303840] flex items-center justify-between">
              <span>Built for Practical Lab Prep &amp; Concept Mastery</span>
              <span className="text-[#2E523D] font-semibold">100% Interactive DKT</span>
            </div>
          </section>

          {/* Right (6 cols): Simple 3-Step Student Guide */}
          <section className="lg:col-span-6 bg-white border border-[#C9C9C3] rounded-md overflow-hidden flex flex-col justify-between">
            <div>
              <div className="px-3.5 py-2 bg-[#E8E7E2] border-b border-[#C9C9C3] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-[#456A83]" />
                  <h2 className="text-xs sm:text-[13px] font-semibold text-[#20252B]">
                    How to Practice DKT Experiments in 3 Simple Steps
                  </h2>
                </div>
                <span className="text-[10.5px] font-mono text-[#555C62]">Quick-Start Guide</span>
              </div>

              <div className="p-3 space-y-2 text-xs text-[#2B323A]">
                <div className="flex items-start gap-2.5 p-2 rounded bg-[#FAF9F6] border border-[#E6E5E0]">
                  <span className="w-5 h-5 rounded bg-[#28313A] text-white font-mono text-[10.5px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <div>
                    <div className="font-semibold text-[#20252B]">
                      Load a Prebuilt DKT Experiment or Insert an IC
                    </div>
                    <p className="text-[11px] text-[#555C62] leading-snug mt-0.5">
                      Open <strong className="text-[#20252B]">Experiments</strong> to load a
                      complete pre-wired lab circuit in one click, or click any empty socket (
                      <strong className="font-mono">Soc-1</strong> to{' '}
                      <strong className="font-mono">Soc-5</strong>) on the trainer board to insert
                      an IC yourself.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2 rounded bg-[#FAF9F6] border border-[#E6E5E0]">
                  <span className="w-5 h-5 rounded bg-[#28313A] text-white font-mono text-[10.5px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <div>
                    <div className="font-semibold text-[#20252B]">
                      Connect +5V, GND &amp; Color-Coded Patch Cords
                    </div>
                    <p className="text-[11px] text-[#555C62] leading-snug mt-0.5">
                      Wire the socket&apos;s top <strong className="font-mono">+5V</strong> and
                      bottom <strong className="font-mono">GND</strong> rails to the chip&apos;s
                      power pins, then connect input switches (<strong className="font-mono">SW0–SW15</strong>)
                      and output LEDs (<strong className="font-mono">L0–L15</strong>).
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-2 rounded bg-[#FAF9F6] border border-[#E6E5E0]">
                  <span className="w-5 h-5 rounded bg-[#28313A] text-white font-mono text-[10.5px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    3
                  </span>
                  <div>
                    <div className="font-semibold text-[#20252B]">
                      Toggle Switches &amp; Verify the Live Truth Table
                    </div>
                    <p className="text-[11px] text-[#555C62] leading-snug mt-0.5">
                      Flip switches directly on the DKT board or click{' '}
                      <strong className="font-mono">Try / Test All</strong> in the Inspector&apos;s
                      truth table to watch outputs update immediately and save your work via{' '}
                      <strong className="font-mono">Save Project</strong>.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-3.5 py-1.5 bg-[#F4F3EF] border-t border-[#D5D4CE] text-[10.5px] font-mono text-[#303840] flex items-center justify-between">
              <span>Save &amp; reload circuits anytime as .logicbench.json</span>
              <span className="text-[#456A83] font-semibold">No Sign-In Needed</span>
            </div>
          </section>
        </div>

        {/* 3. Symmetric 6:6 Row — Physical DKT vs LogicBench + Creator & Contact */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
          {/* Left (6 cols): Why Students Learn Faster on LogicBench */}
          <section className="lg:col-span-6 bg-white border border-[#C9C9C3] rounded-md overflow-hidden flex flex-col justify-between">
            <div>
              <div className="px-3.5 py-2 bg-[#E8E7E2] border-b border-[#C9C9C3] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Zap className="w-4 h-4 text-[#456A83]" />
                  <h2 className="text-xs sm:text-[13px] font-semibold text-[#20252B]">
                    How LogicBench Speeds Up Your Digital Lab Learning
                  </h2>
                </div>
                <span className="text-[10.5px] font-mono text-[#555C62]">Physical vs. Virtual DKT</span>
              </div>

              <div className="p-3 space-y-1.5 text-xs">
                <div className="grid grid-cols-12 gap-2 px-2.5 py-1 rounded bg-[#E8E7E2] font-mono text-[10px] font-semibold uppercase text-[#303840]">
                  <div className="col-span-3">Lab Task</div>
                  <div className="col-span-4">Physical DKT Bench</div>
                  <div className="col-span-5 text-[#2E523D]">LogicBench Simulator</div>
                </div>

                <div className="grid grid-cols-12 gap-2 px-2.5 py-1.5 rounded bg-[#FAF9F6] border border-[#E6E5E0] items-center">
                  <div className="col-span-3 font-semibold text-[#20252B]">Circuit Wiring</div>
                  <div className="col-span-4 text-[11px] text-[#555C62]">
                    30+ mins fixing loose cords &amp; pins
                  </div>
                  <div className="col-span-5 text-[11px] font-medium text-[#2E523D]">
                    Clean cords or 1-click prebuilt DKT load
                  </div>
                </div>

                <div className="grid grid-cols-12 gap-2 px-2.5 py-1.5 rounded bg-[#FAF9F6] border border-[#E6E5E0] items-center">
                  <div className="col-span-3 font-semibold text-[#20252B]">Pin States</div>
                  <div className="col-span-4 text-[11px] text-[#555C62]">
                    Unlabeled pins; manual probing
                  </div>
                  <div className="col-span-5 text-[11px] font-medium text-[#2E523D]">
                    Pin names &amp; live 0/1 states on screen
                  </div>
                </div>

                <div className="grid grid-cols-12 gap-2 px-2.5 py-1.5 rounded bg-[#FAF9F6] border border-[#E6E5E0] items-center">
                  <div className="col-span-3 font-semibold text-[#20252B]">Lab Access</div>
                  <div className="col-span-4 text-[11px] text-[#555C62]">
                    Limited to scheduled lab hours
                  </div>
                  <div className="col-span-5 text-[11px] font-medium text-[#2E523D]">
                    Practice 24/7 before labs &amp; exams
                  </div>
                </div>
              </div>
            </div>

            <div className="px-3.5 py-1.5 bg-[#F4F3EF] border-t border-[#D5D4CE] text-[10.5px] font-mono text-[#4D545C] flex items-center justify-between">
              <span>Same real DKT wiring discipline — zero hardware delays</span>
              <span className="font-semibold text-[#20252B]">3× Faster Lab Prep</span>
            </div>
          </section>

          {/* Right (6 cols): Creator Profile & Direct Contact */}
          <section className="lg:col-span-6 bg-white border border-[#C9C9C3] rounded-md overflow-hidden flex flex-col justify-between">
            <div>
              <div className="px-3.5 py-2 bg-[#E8E7E2] border-b border-[#C9C9C3] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <HeartHandshake className="w-4 h-4 text-[#456A83]" />
                  <h2 className="text-xs sm:text-[13px] font-semibold text-[#20252B]">
                    Creator &amp; Direct Contact
                  </h2>
                </div>
                <span className="text-[10.5px] font-mono text-[#555C62]">Author &amp; Support</span>
              </div>

              <div className="p-3 space-y-2 text-xs text-[#2B323A] leading-snug">
                <div className="flex flex-wrap items-center justify-between gap-2.5 p-2.5 rounded bg-[#F7F6F2] border border-[#DFDED8]">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-md bg-[#28313A] text-white flex items-center justify-center font-mono text-xs font-bold tracking-wider shrink-0">
                      BV
                    </div>
                    <div>
                      <div className="text-[10px] font-mono uppercase tracking-wider text-[#456A83] font-semibold">
                        Created &amp; Developed By
                      </div>
                      <div className="text-sm font-bold text-[#20252B]">B R Vikram</div>
                      <div className="text-[10.5px] text-[#555C62]">
                        Digital Electronics Virtual DKT Architect
                      </div>
                    </div>
                  </div>

                  <a
                    href="mailto:brvikram07@gmail.com"
                    data-testid="creator-email-link"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#28313A] hover:bg-[#34404C] text-[#F1F0EB] font-mono text-[11px] font-medium transition-colors"
                  >
                    <Mail className="w-3.5 h-3.5 text-[#8CE0AC]" />
                    <span>brvikram07@gmail.com</span>
                  </a>
                </div>

                <p className="text-[11.5px] text-[#2B323A] leading-snug">
                  <strong className="font-semibold text-[#20252B]">LogicBench</strong> was created
                  by <strong className="font-semibold text-[#20252B]">B R Vikram</strong> to give
                  students a realistic, frustration-free way to perform lab-grade Digital Trainer
                  Kit (DKT) experiments, visualize how digital logic works, and build confidence
                  before stepping into physical lab sessions or practical exams.
                </p>

                <div className="grid grid-cols-2 gap-2">
                  <div className="px-2.5 py-1.5 rounded border border-[#E2E1DC] bg-[#FAF9F6]">
                    <div className="text-[10px] font-mono uppercase text-[#555C62]">
                      Direct Email ID
                    </div>
                    <a
                      href="mailto:brvikram07@gmail.com"
                      className="font-mono text-[11.5px] font-semibold text-[#20252B] hover:text-[#456A83] underline underline-offset-2 inline-block"
                    >
                      brvikram07@gmail.com
                    </a>
                  </div>
                  <div className="px-2.5 py-1.5 rounded border border-[#E2E1DC] bg-[#FAF9F6]">
                    <div className="text-[10px] font-mono uppercase text-[#555C62]">
                      Feedback &amp; Queries
                    </div>
                    <div className="font-mono text-[11.5px] font-semibold text-[#2E523D]">
                      Students &amp; Faculty Welcome
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-3.5 py-1.5 bg-[#F4F3EF] border-t border-[#D5D4CE] flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-mono text-[#303840]">
              <span>Reach out anytime at brvikram07@gmail.com</span>
              <span className="font-semibold text-[#20252B]">— B R Vikram</span>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
};
