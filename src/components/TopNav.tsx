import React from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { getPathForView } from '../seo/router';
import { AppView, useLabStore } from '../store/useLabStore';
import { ThemeMode } from '../theme/theme';

interface TopNavProps {
  isNotFound?: boolean;
  onClearNotFound?: () => void;
}

const THEME_OPTIONS: Array<{
  id: ThemeMode;
  title: string;
  Icon: React.FC<{ className?: string }>;
}> = [
  { id: 'light', title: 'Light Mode', Icon: Sun },
  { id: 'dark', title: 'Dark Mode', Icon: Moon },
  { id: 'system', title: 'System Default Theme', Icon: Monitor },
];

export const TopNav: React.FC<TopNavProps> = ({ isNotFound = false, onClearNotFound }) => {
  const activeView = useLabStore((s) => s.activeView);
  const setActiveView = useLabStore((s) => s.setActiveView);
  const themeMode = useLabStore((s) => s.themeMode);
  const setThemeMode = useLabStore((s) => s.setThemeMode);

  const links: Array<{ id: AppView; label: string; href: string }> = [
    { id: 'dashboard', label: 'Dashboard', href: getPathForView('dashboard') },
    { id: 'workspace', label: 'Trainer Lab', href: getPathForView('workspace') },
    { id: 'library', label: 'IC Library', href: getPathForView('library') },
    { id: 'experiments', label: 'Experiments', href: getPathForView('experiments') },
    { id: 'about', label: 'About Us', href: getPathForView('about') },
  ];

  const activeThemeIndex = Math.max(
    0,
    THEME_OPTIONS.findIndex((opt) => opt.id === themeMode)
  );

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, view: AppView) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onClearNotFound?.();
    setActiveView(view);
  };

  return (
    <header
      aria-label="Primary top navigation"
      className="bg-canvas text-ink border-b border-ink/10 px-4 sm:px-6 h-14 flex items-center justify-between gap-4 sm:gap-6 shrink-0 z-30 transition-colors duration-200"
    >
      {/* Zone 1: Clean Typographic Brand Wordmark with "IC" Highlight */}
      <a
        href="/"
        aria-label="LogicBench Home"
        onClick={(e) => handleNavClick(e, 'dashboard')}
        className="group flex flex-col shrink-0 cursor-pointer focus:outline-none"
      >
        <span className="font-display font-extrabold text-sm sm:text-base tracking-tight text-ink group-hover:text-ink/80 transition-colors leading-none whitespace-nowrap">
          LOG<span className="ic-logo-shimmer">IC</span>BENCH
        </span>
        <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-ink/45 leading-tight mt-0.5 hidden sm:block whitespace-nowrap">
          Digital Electronics Lab
        </span>
      </a>

      {/* Zone 2: Horizontal Navigation Links (Word-Color Highlight Only — No Boxes) */}
      <nav
        aria-label="Primary navigation"
        className="flex items-center gap-4 sm:gap-7 overflow-x-auto no-scrollbar py-1"
      >
        {links.map((link) => {
          const isActive = !isNotFound && activeView === link.id;
          return (
            <a
              key={link.id}
              href={link.href}
              aria-current={isActive ? 'page' : undefined}
              onClick={(e) => handleNavClick(e, link.id)}
              className={`font-mono text-[11px] uppercase tracking-[0.16em] whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 ${
                isActive ? 'text-accent font-bold' : 'text-ink/60 hover:text-ink'
              }`}
            >
              {link.label}
            </a>
          );
        })}
      </nav>

      {/* Zone 3: Hardware Spec & Compact Sliding 3-Mode Theme Switcher */}
      <div className="flex items-center gap-3.5 shrink-0">
        <span className="hidden xl:inline-block font-mono text-[10.5px] uppercase tracking-[0.14em] text-ink/45 whitespace-nowrap">
          TTL · CMOS · +5V
        </span>

        <div
          role="group"
          aria-label="Color theme mode"
          data-testid="theme-switcher"
          className="relative inline-grid grid-cols-3 items-center p-[2px] rounded-[5px] bg-surface-subtle border border-ink/12 w-[88px] h-[28px] shrink-0"
        >
          {/* Smooth sliding active pill indicator */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-[2px] bottom-[2px] left-[2px] w-[calc((100%-4px)/3)] rounded-[3px] bg-surface ring-1 ring-ink/10 shadow-[0_1px_2px_rgba(0,0,0,0.08)] dark:shadow-none transition-transform duration-200 ease-out"
            style={{ transform: `translateX(${activeThemeIndex * 100}%)` }}
          />

          {THEME_OPTIONS.map(({ id, title, Icon }) => {
            const active = themeMode === id;
            return (
              <button
                key={id}
                type="button"
                title={title}
                aria-label={title}
                aria-pressed={active}
                data-testid={`theme-mode-${id}`}
                onClick={() => setThemeMode(id)}
                className={`relative z-10 flex items-center justify-center h-full w-full rounded-[3px] transition-colors duration-150 cursor-pointer ${
                  active ? 'text-accent' : 'text-ink/50 hover:text-ink'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
};
