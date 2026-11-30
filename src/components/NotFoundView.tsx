import React from 'react';
import { AlertTriangle, ArrowRight, BookOpen, Cpu, FlaskConical, Home, Info } from 'lucide-react';
import { PUBLIC_INDEXABLE_ROUTES } from '../seo/router';
import { AppView, useLabStore } from '../store/useLabStore';

interface NotFoundViewProps {
  requestedPath: string;
  onNavigateView: (view: AppView) => void;
}

export const NotFoundView: React.FC<NotFoundViewProps> = ({ requestedPath, onNavigateView }) => {
  const setActiveView = useLabStore((s) => s.setActiveView);

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, view: AppView) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setActiveView(view);
    onNavigateView(view);
  };

  const iconForView = (view: AppView) => {
    switch (view) {
      case 'dashboard':
        return Home;
      case 'workspace':
        return Cpu;
      case 'library':
        return BookOpen;
      case 'experiments':
        return FlaskConical;
      case 'about':
        return Info;
    }
  };

  return (
    <main
      data-testid="not-found-view"
      className="flex-1 min-h-0 overflow-y-auto bg-[#F1F0EB] text-[#20252B] flex items-center justify-center p-4 sm:p-6"
    >
      <section className="w-full max-w-2xl bg-white border border-[#C9C9C3] rounded-md overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 bg-[#28313A] text-[#F1F0EB] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-[#E8A45C] shrink-0" />
            <span className="text-xs font-mono uppercase tracking-wider text-[#8CE0AC]">
              HTTP 404 · Route Not Found
            </span>
          </div>
          <span className="text-xs font-mono text-[#9AA5B1] truncate max-w-[240px]">
            {requestedPath}
          </span>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-[#20252B] tracking-tight">
              Page Not Found on LogicBench
            </h1>
            <p className="text-xs sm:text-sm text-[#4D545C] leading-relaxed">
              The URL <code className="font-mono px-1.5 py-0.5 rounded bg-[#F1F0EB] text-[#20252B]">{requestedPath}</code> does
              not match an active section of the LogicBench Virtual Digital Electronics Laboratory.
              Choose one of the verified laboratory sections below:
            </p>
          </div>

          <nav aria-label="Available LogicBench sections" className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {PUBLIC_INDEXABLE_ROUTES.map((route) => {
              const Icon = iconForView(route.view);
              return (
                <a
                  key={route.path}
                  href={route.path}
                  onClick={(e) => handleLinkClick(e, route.view)}
                  className="flex items-center justify-between gap-3 p-3 rounded border border-[#D5D4CE] bg-[#FAF9F6] hover:bg-[#F1F0EB] hover:border-[#4A708B] transition-colors group"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 text-[#456A83] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#20252B] truncate">
                        {route.label}
                      </div>
                      <div className="text-[11px] font-mono text-[#5B636B] truncate">
                        {route.path}
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-[#8A9199] group-hover:text-[#20252B] shrink-0 transition-colors" />
                </a>
              );
            })}
          </nav>
        </div>
      </section>
    </main>
  );
};
