import React from 'react';
import { getPathForView } from '../seo/router';
import { AppView, useLabStore } from '../store/useLabStore';

interface TopNavProps {
  isNotFound?: boolean;
  onClearNotFound?: () => void;
}

export const TopNav: React.FC<TopNavProps> = ({ isNotFound = false, onClearNotFound }) => {
  const activeView = useLabStore((s) => s.activeView);
  const setActiveView = useLabStore((s) => s.setActiveView);

  const links: Array<{ id: AppView; label: string; href: string }> = [
    { id: 'dashboard', label: 'Dashboard', href: getPathForView('dashboard') },
    { id: 'workspace', label: 'Trainer Lab', href: getPathForView('workspace') },
    { id: 'library', label: 'IC Library', href: getPathForView('library') },
    { id: 'experiments', label: 'Experiments', href: getPathForView('experiments') },
    { id: 'about', label: 'About Us', href: getPathForView('about') },
  ];

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, view: AppView) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onClearNotFound?.();
    setActiveView(view);
  };

  return (
    <header className="min-h-11 sm:h-11 bg-[#20252B] text-[#F1F0EB] border-b border-[#303840] px-5 sm:px-7 py-1.5 sm:py-0 flex flex-wrap sm:grid sm:grid-cols-3 items-center justify-between gap-x-4 gap-y-1.5 shrink-0">
      {/* Zone 1: Brand Wordmark (comfortably inset from left corner) */}
      <div className="flex items-center gap-2 shrink-0">
        <a
          href="/"
          onClick={(e) => handleNavClick(e, 'dashboard')}
          className="text-sm sm:text-base font-semibold tracking-tight text-[#F1F0EB] whitespace-nowrap hover:text-white transition-colors cursor-pointer"
        >
          LogicBench
        </a>
      </div>

      {/* Zone 2: Centered single-line navigation links */}
      <nav
        aria-label="Primary navigation"
        className="w-full sm:w-auto flex items-center justify-between sm:justify-center gap-4 sm:gap-7 border-t sm:border-t-0 border-[#303840] pt-1 sm:pt-0"
      >
        {links.map((link) => {
          const isActive = !isNotFound && activeView === link.id;
          return (
            <a
              key={link.id}
              href={link.href}
              aria-current={isActive ? 'page' : undefined}
              onClick={(e) => handleNavClick(e, link.id)}
              className={`text-xs sm:text-[13px] font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                isActive
                  ? 'text-[#F1F0EB] border-[#456A83]'
                  : 'text-[#A5ACB2] border-transparent hover:text-[#F1F0EB]'
              }`}
            >
              {link.label}
            </a>
          );
        })}
      </nav>

      {/* Zone 3: Empty balance column so navigation stays centered */}
      <div className="hidden sm:block" />
    </header>
  );
};
