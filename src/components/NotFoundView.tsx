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
      className="flex-1 min-h-0 overflow-y-auto bg-canvas text-ink flex items-center justify-center p-4 sm:p-6 transition-colors duration-200"
    >
      <section className="w-full max-w-2xl bg-surface border border-ink/10 rounded-[4px] overflow-hidden shadow-[0_1px_3px_rgba(0,0,0,0.05)] dark:shadow-none">
        <div className="px-5 py-3.5 bg-surface-subtle dark:bg-canvas border-b border-ink/10 text-ink flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-accent shrink-0" />
            <span className="text-xs font-mono uppercase tracking-wider text-accent">
              HTTP 404 · Route Not Found
            </span>
          </div>
          <span className="text-xs font-mono text-ink/60 truncate max-w-[240px]">
            {requestedPath}
          </span>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          <div className="space-y-1.5">
            <h1 className="font-display font-extrabold text-xl text-ink tracking-tight uppercase">
              Page Not Found on LogicBench
            </h1>
            <p className="text-xs sm:text-sm text-ink/70 leading-relaxed">
              The URL{' '}
              <code className="font-mono px-1.5 py-0.5 rounded bg-canvas border border-ink/10 text-accent">
                {requestedPath}
              </code>{' '}
              does not match an active section of the LogicBench Virtual Digital Electronics
              Laboratory. Choose one of the verified laboratory sections below:
            </p>
          </div>

          <nav
            aria-label="Available LogicBench sections"
            className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
          >
            {PUBLIC_INDEXABLE_ROUTES.map((route) => {
              const Icon = iconForView(route.view);
              return (
                <a
                  key={route.path}
                  href={route.path}
                  onClick={(e) => handleLinkClick(e, route.view)}
                  className="flex items-center justify-between gap-3 p-3.5 rounded-[4px] border border-ink/10 bg-canvas hover:border-accent transition-colors group"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 text-accent shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-ink truncate">
                        {route.label}
                      </div>
                      <div className="text-[11px] font-mono text-ink/55 truncate">
                        {route.path}
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-ink/40 group-hover:text-accent shrink-0 transition-colors" />
                </a>
              );
            })}
          </nav>
        </div>
      </section>
    </main>
  );
};
