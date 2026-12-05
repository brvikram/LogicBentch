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
      className="flex-1 min-h-0 overflow-y-auto bg-canvas text-ink transition-colors duration-200"
    >
      <div className="max-w-7xl mx-auto px-6 sm:px-10 py-10 sm:py-12 space-y-8">
        {/* 1. Purpose-Driven Hero Banner (Original 2-column layout, spacious & refined) */}
        <section
          data-testid="about-hero-banner"
          className="bg-surface border border-ink/10 rounded-[6px] p-7 sm:p-9 lg:p-10 text-ink relative overflow-hidden shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 right-0 w-[300px] h-[300px] rounded-full opacity-[0.06] dark:opacity-[0.09] blur-[70px]"
            style={{ background: 'radial-gradient(circle, var(--accent) 0%, transparent 70%)' }}
          />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-7 space-y-4">
              <div className="text-[11px] font-mono font-semibold uppercase tracking-[0.18em] text-accent">
                Realistic Lab-Grade Digital Trainer Kit (DKT) Simulator
              </div>
              <h1 className="font-display font-extrabold text-2xl sm:text-[28px] text-ink tracking-tight leading-[1.22] text-balance">
                Simulate Real DKT Lab Experiments &amp; Master Digital Concepts Faster
              </h1>
              <p className="text-sm text-ink/70 leading-relaxed max-w-2xl">
                The purpose of <strong className="text-ink font-semibold">LogicBench</strong> is to
                simulate a realistic, lab-grade Digital Trainer Kit (DKT) right in your browser.
                Students can wire authentic DKT experiments, test live truth tables, and learn
                digital electronics concepts much faster without struggling with loose wires or
                faulty lab hardware.
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-3">
                <a
                  href="/trainer"
                  onClick={(e) => handleNavClick(e, 'workspace')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[4px] bg-accent hover:bg-accent-hover text-white font-mono text-xs font-semibold uppercase tracking-wider transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span>Open Virtual DKT Lab</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
                <a
                  href="/experiments"
                  onClick={(e) => handleNavClick(e, 'experiments')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[4px] bg-canvas/70 hover:bg-surface-subtle border border-ink/18 text-ink font-mono text-xs font-semibold uppercase tracking-wider transition-colors whitespace-nowrap cursor-pointer"
                >
                  <FlaskConical className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
                  <span>Try DKT Experiments</span>
                </a>
                <a
                  href="/ic-library"
                  onClick={(e) => handleNavClick(e, 'library')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[4px] bg-canvas/70 hover:bg-surface-subtle border border-ink/18 text-ink font-mono text-xs font-semibold uppercase tracking-wider transition-colors whitespace-nowrap cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5 text-ink/65" aria-hidden="true" />
                  <span>Explore IC Pinouts</span>
                </a>
              </div>
            </div>

            {/* Right: Spacious 2×2 Student Value Highlights */}
            <div className="lg:col-span-5 lg:border-l lg:border-ink/10 lg:pl-8">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-ink/10 border border-ink/10 rounded-[6px] overflow-hidden">
                <div className="bg-canvas px-5 py-4 space-y-1">
                  <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-ink/55">
                    Core Purpose
                  </div>
                  <div className="text-[15px] font-sans font-bold text-ink tracking-tight">
                    Lab-Grade DKT
                  </div>
                  <div className="text-[11.5px] font-mono text-ink/55 leading-snug">
                    Real Sockets · +5V/GND · Switches
                  </div>
                </div>

                <div className="bg-canvas px-5 py-4 space-y-1">
                  <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-ink/55">
                    Learning Speed
                  </div>
                  <div className="text-[15px] font-sans font-bold text-accent tracking-tight">
                    Build &amp; Test Faster
                  </div>
                  <div className="text-[11.5px] font-mono text-ink/55 leading-snug">
                    Zero Loose Wires · Instant Feedback
                  </div>
                </div>

                <div className="bg-canvas px-5 py-4 space-y-1">
                  <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-ink/55">
                    Concept Clarity
                  </div>
                  <div className="text-[15px] font-sans font-bold text-ink tracking-tight">
                    Live Truth Tables
                  </div>
                  <div className="text-[11.5px] font-mono text-ink/55 leading-snug">
                    One-Click Verification on Bench
                  </div>
                </div>

                <div className="bg-canvas px-5 py-4 space-y-1">
                  <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-ink/55">
                    Created By
                  </div>
                  <div className="text-[15px] font-sans font-bold text-accent tracking-tight">
                    B R Vikram
                  </div>
                  <a
                    href="mailto:brvikram07@gmail.com"
                    className="inline-flex items-center gap-1.5 text-[11.5px] font-mono text-ink/75 hover:text-accent underline underline-offset-2 transition-colors break-all"
                  >
                    <Mail className="w-3 h-3 text-accent shrink-0" aria-hidden="true" />
                    <span>brvikram07@gmail.com</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Symmetric 6:6 Row — Purpose of the Simulator + 3-Step Student Workflow */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-8 items-stretch">
          {/* Left (6 cols): Why LogicBench Exists & How It Helps Students */}
          <section className="lg:col-span-6 bg-surface border border-ink/10 rounded-[6px] overflow-hidden flex flex-col justify-between shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none">
            <div>
              <div className="px-6 py-4 bg-surface-subtle/70 dark:bg-canvas/70 border-b border-ink/10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Cpu className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                  <h2 className="text-[13.5px] font-semibold text-ink truncate">
                    Purpose of LogicBench — Lab-Grade DKT Simulation
                  </h2>
                </div>
                <span className="text-[11px] font-mono text-ink/55 shrink-0">Why It Matters</span>
              </div>

              <div className="p-6 divide-y divide-ink/10">
                <div className="flex items-start gap-3.5 pb-5 first:pt-0">
                  <CheckCircle2 className="w-4 h-4 text-accent shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-1.5">
                    <div className="text-[13.5px] font-semibold text-ink">
                      Authentic College Digital Trainer Kit (DKT) Experience
                    </div>
                    <p className="text-[13px] text-ink/65 leading-relaxed">
                      Simulates the real DKT hardware bench used in university labs — complete with
                      DIP sockets, mandatory <strong className="font-mono text-ink">+5V (VCC)</strong>{' '}
                      and <strong className="font-mono text-ink">GND</strong> wiring, toggle
                      switches, LEDs, clock pulses, and a 7-segment display.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5 py-5">
                  <CheckCircle2 className="w-4 h-4 text-accent shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-1.5">
                    <div className="text-[13.5px] font-semibold text-ink">
                      Understand Concepts &amp; Build Circuits Faster
                    </div>
                    <p className="text-[13px] text-ink/65 leading-relaxed">
                      In physical labs, a single loose patch cord or damaged IC can waste an entire
                      hour. LogicBench removes hardware headaches so you can focus 100% on learning
                      how digital circuits actually behave.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5 pt-5">
                  <CheckCircle2 className="w-4 h-4 text-accent shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-1.5">
                    <div className="text-[13.5px] font-semibold text-ink">
                      Exam-Ready Notation &amp; Live Truth-Table Testing
                    </div>
                    <p className="text-[13px] text-ink/65 leading-relaxed">
                      Uses proper active-low overline notation (
                      <LogicText text="~CLR, ~PRE, ~RD, ~WR" />) and places an interactive Truth
                      Table right inside the Trainer Lab Inspector so you can test every input state
                      with one click.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-6 py-3.5 bg-surface-subtle/60 dark:bg-canvas/70 border-t border-ink/10 text-[11px] font-mono text-ink/60 flex items-center justify-between gap-2">
              <span>Built for Practical Lab Prep &amp; Concept Mastery</span>
              <span className="text-accent font-semibold shrink-0">100% Interactive DKT</span>
            </div>
          </section>

          {/* Right (6 cols): Simple 3-Step Student Guide */}
          <section className="lg:col-span-6 bg-surface border border-ink/10 rounded-[6px] overflow-hidden flex flex-col justify-between shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none">
            <div>
              <div className="px-6 py-4 bg-surface-subtle/70 dark:bg-canvas/70 border-b border-ink/10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Sliders className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                  <h2 className="text-[13.5px] font-semibold text-ink truncate">
                    How to Practice DKT Experiments in 3 Simple Steps
                  </h2>
                </div>
                <span className="text-[11px] font-mono text-ink/55 shrink-0">Quick-Start Guide</span>
              </div>

              <div className="p-6 divide-y divide-ink/10">
                <div className="flex items-start gap-3.5 pb-5">
                  <span className="w-6 h-6 rounded-[4px] bg-accent/12 border border-accent/30 text-accent font-mono text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    01
                  </span>
                  <div className="space-y-1.5">
                    <div className="text-[13.5px] font-semibold text-ink">
                      Load a Prebuilt DKT Experiment or Insert an IC
                    </div>
                    <p className="text-[13px] text-ink/65 leading-relaxed">
                      Open <strong className="text-ink">Experiments</strong> to load a complete
                      pre-wired lab circuit in one click, or click any empty socket (
                      <strong className="font-mono text-ink">Soc-1</strong> to{' '}
                      <strong className="font-mono text-ink">Soc-5</strong>) on the trainer board to
                      insert an IC yourself.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5 py-5">
                  <span className="w-6 h-6 rounded-[4px] bg-accent/12 border border-accent/30 text-accent font-mono text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    02
                  </span>
                  <div className="space-y-1.5">
                    <div className="text-[13.5px] font-semibold text-ink">
                      Connect +5V, GND &amp; Color-Coded Patch Cords
                    </div>
                    <p className="text-[13px] text-ink/65 leading-relaxed">
                      Wire the socket&apos;s top <strong className="font-mono text-ink">+5V</strong>{' '}
                      and bottom <strong className="font-mono text-ink">GND</strong> rails to the
                      chip&apos;s power pins, then connect input switches (
                      <strong className="font-mono text-ink">SW0–SW15</strong>) and output LEDs (
                      <strong className="font-mono text-ink">L0–L15</strong>).
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3.5 pt-5">
                  <span className="w-6 h-6 rounded-[4px] bg-accent/12 border border-accent/30 text-accent font-mono text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    03
                  </span>
                  <div className="space-y-1.5">
                    <div className="text-[13.5px] font-semibold text-ink">
                      Toggle Switches &amp; Verify the Live Truth Table
                    </div>
                    <p className="text-[13px] text-ink/65 leading-relaxed">
                      Flip switches directly on the DKT board or click{' '}
                      <strong className="font-mono text-ink">Try / Test All</strong> in the
                      Inspector&apos;s truth table to watch outputs update immediately and save your
                      work via <strong className="font-mono text-ink">Save Project</strong>.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-6 py-3.5 bg-surface-subtle/60 dark:bg-canvas/70 border-t border-ink/10 text-[11px] font-mono text-ink/60 flex items-center justify-between gap-2">
              <span>Save &amp; reload circuits anytime as .logicbench.json</span>
              <span className="text-accent font-semibold shrink-0">No Sign-In Needed</span>
            </div>
          </section>
        </div>

        {/* 3. Symmetric 6:6 Row — Physical DKT vs LogicBench + Creator & Contact */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-8 items-stretch">
          {/* Left (6 cols): Why Students Learn Faster on LogicBench */}
          <section className="lg:col-span-6 bg-surface border border-ink/10 rounded-[6px] overflow-hidden flex flex-col justify-between shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none">
            <div>
              <div className="px-6 py-4 bg-surface-subtle/70 dark:bg-canvas/70 border-b border-ink/10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Zap className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                  <h2 className="text-[13.5px] font-semibold text-ink truncate">
                    How LogicBench Speeds Up Digital Lab Learning
                  </h2>
                </div>
                <span className="text-[11px] font-mono text-ink/55 shrink-0">
                  Physical vs. Virtual DKT
                </span>
              </div>

              <div className="p-6">
                <div className="border border-ink/10 rounded-[5px] overflow-hidden">
                  <div className="grid grid-cols-12 gap-3 px-4 py-3 bg-surface-subtle/70 dark:bg-canvas/70 border-b border-ink/10 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-ink/55">
                    <div className="col-span-3">Lab Task</div>
                    <div className="col-span-4">Physical DKT Bench</div>
                    <div className="col-span-5 text-accent">LogicBench Simulator</div>
                  </div>

                  <div className="divide-y divide-ink/10 bg-canvas/50 dark:bg-canvas/40">
                    <div className="grid grid-cols-12 gap-3 px-4 py-4 items-start">
                      <div className="col-span-3 text-[13px] font-semibold text-ink">
                        Circuit Wiring
                      </div>
                      <div className="col-span-4 text-[12.5px] text-ink/65 leading-relaxed">
                        30+ mins fixing loose cords &amp; bent pins
                      </div>
                      <div className="col-span-5 text-[12.5px] font-medium text-ink leading-relaxed">
                        Clean routed cords or 1-click prebuilt DKT load
                      </div>
                    </div>

                    <div className="grid grid-cols-12 gap-3 px-4 py-4 items-start">
                      <div className="col-span-3 text-[13px] font-semibold text-ink">
                        Pin States
                      </div>
                      <div className="col-span-4 text-[12.5px] text-ink/65 leading-relaxed">
                        Unlabeled pins requiring manual probing
                      </div>
                      <div className="col-span-5 text-[12.5px] font-medium text-ink leading-relaxed">
                        Pin names, live 0/1 states &amp; hardware checks
                      </div>
                    </div>

                    <div className="grid grid-cols-12 gap-3 px-4 py-4 items-start">
                      <div className="col-span-3 text-[13px] font-semibold text-ink">
                        Lab Access
                      </div>
                      <div className="col-span-4 text-[12.5px] text-ink/65 leading-relaxed">
                        Limited to scheduled lab hours
                      </div>
                      <div className="col-span-5 text-[12.5px] font-medium text-ink leading-relaxed">
                        Practice 24/7 before labs &amp; practical exams
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-6 py-3.5 bg-surface-subtle/60 dark:bg-canvas/70 border-t border-ink/10 text-[11px] font-mono text-ink/60 flex items-center justify-between gap-2">
              <span>Same real DKT wiring discipline — zero hardware delays</span>
              <span className="font-semibold text-accent shrink-0">3× Faster Lab Prep</span>
            </div>
          </section>

          {/* Right (6 cols): Creator Profile & Direct Contact */}
          <section className="lg:col-span-6 bg-surface border border-ink/10 rounded-[6px] overflow-hidden flex flex-col justify-between shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none">
            <div>
              <div className="px-6 py-4 bg-surface-subtle/70 dark:bg-canvas/70 border-b border-ink/10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <HeartHandshake className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                  <h2 className="text-[13.5px] font-semibold text-ink truncate">
                    Creator &amp; Direct Contact
                  </h2>
                </div>
                <span className="text-[11px] font-mono text-ink/55 shrink-0">Author &amp; Support</span>
              </div>

              <div className="p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-[5px] bg-canvas border border-ink/10">
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-[5px] border border-accent/45 bg-accent/8 text-accent flex items-center justify-center font-display text-sm font-extrabold tracking-wider shrink-0">
                      BV
                    </div>
                    <div className="space-y-0.5">
                      <div className="text-[10px] font-mono font-semibold uppercase tracking-[0.14em] text-accent">
                        Created &amp; Developed By
                      </div>
                      <div className="text-base font-display font-extrabold text-ink tracking-tight">
                        B R Vikram
                      </div>
                      <div className="text-xs text-ink/60">
                        Digital Electronics Virtual DKT Architect
                      </div>
                    </div>
                  </div>

                  <a
                    href="mailto:brvikram07@gmail.com"
                    data-testid="creator-email-link"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[4px] bg-accent hover:bg-accent-hover text-white font-mono text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    <Mail className="w-3.5 h-3.5 text-white" aria-hidden="true" />
                    <span>brvikram07@gmail.com</span>
                  </a>
                </div>

                <p className="text-[13px] text-ink/70 leading-relaxed">
                  <strong className="font-semibold text-ink">LogicBench</strong> was created by{' '}
                  <strong className="font-semibold text-ink">B R Vikram</strong> to give students a
                  realistic, frustration-free way to perform lab-grade Digital Trainer Kit (DKT)
                  experiments, visualize how digital logic works, and build confidence before
                  stepping into physical lab sessions or practical exams.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="px-4 py-3.5 rounded-[5px] border border-ink/10 bg-canvas space-y-1">
                    <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-ink/55">
                      Direct Email ID
                    </div>
                    <a
                      href="mailto:brvikram07@gmail.com"
                      className="font-mono text-xs font-semibold text-ink hover:text-accent underline underline-offset-2 inline-block transition-colors"
                    >
                      brvikram07@gmail.com
                    </a>
                  </div>
                  <div className="px-4 py-3.5 rounded-[5px] border border-ink/10 bg-canvas space-y-1">
                    <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-ink/55">
                      Feedback &amp; Queries
                    </div>
                    <div className="font-mono text-xs font-semibold text-accent">
                      Students &amp; Faculty Welcome
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-6 py-3.5 bg-surface-subtle/60 dark:bg-canvas/70 border-t border-ink/10 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-ink/60">
              <span>Reach out anytime at brvikram07@gmail.com</span>
              <span className="font-semibold text-ink">— B R Vikram</span>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
};
