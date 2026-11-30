import React, { useEffect, useRef, useState } from 'react';
import { AboutView } from './components/AboutView';
import { DashboardView } from './components/DashboardView';
import { ExperimentsView } from './components/ExperimentsView';
import { ICLibraryView } from './components/ICLibraryView';
import { NotFoundView } from './components/NotFoundView';
import { TopNav } from './components/TopNav';
import { TrainerWorkspace } from './components/TrainerWorkspace';
import {
  applyDocumentSeoMetadata,
  getPathForView,
  getSeoMetadataForView,
  NOT_FOUND_METADATA,
  resolvePathname,
} from './seo/router';
import { getProjectFileName, saveProjectFileToDisk } from './storage/projectStorage';
import { AppView, useLabStore } from './store/useLabStore';

export default function App() {
  const activeView = useLabStore((s) => s.activeView);
  const setActiveView = useLabStore((s) => s.setActiveView);
  const saveCurrentProject = useLabStore((s) => s.saveCurrentProject);
  const refreshRecentProjects = useLabStore((s) => s.refreshRecentProjects);
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [notFoundPath, setNotFoundPath] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const initial = resolvePathname(window.location.pathname);
    return initial.kind === 'not-found' ? initial.path : null;
  });

  const toastTimerRef = useRef<number | null>(null);
  const isPopStateSyncRef = useRef(false);
  const hasInitializedRouteRef = useRef(false);
  const prevActiveViewRef = useRef<AppView>(activeView);

  // Initialize activeView from initial browser pathname and subscribe to Back/Forward popstate
  useEffect(() => {
    void refreshRecentProjects();

    if (typeof window !== 'undefined' && !hasInitializedRouteRef.current) {
      hasInitializedRouteRef.current = true;
      const initial = resolvePathname(window.location.pathname);
      if (initial.kind === 'view') {
        isPopStateSyncRef.current = true;
        prevActiveViewRef.current = initial.view;
        setActiveView(initial.view);
        setNotFoundPath(null);
        if (window.location.pathname !== initial.path) {
          window.history.replaceState({ view: initial.view }, '', initial.path);
        }
        applyDocumentSeoMetadata(getSeoMetadataForView(initial.view));
      } else {
        setNotFoundPath(initial.path);
        applyDocumentSeoMetadata(NOT_FOUND_METADATA);
      }
    }

    const handlePopState = () => {
      const resolved = resolvePathname(window.location.pathname);
      if (resolved.kind === 'view') {
        isPopStateSyncRef.current = true;
        prevActiveViewRef.current = resolved.view;
        setNotFoundPath(null);
        setActiveView(resolved.view);
        applyDocumentSeoMetadata(getSeoMetadataForView(resolved.view));
      } else {
        setNotFoundPath(resolved.path);
        applyDocumentSeoMetadata(NOT_FOUND_METADATA);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [refreshRecentProjects, setActiveView]);

  // Synchronize Zustand activeView changes to browser URL and document SEO metadata
  useEffect(() => {
    if (typeof window === 'undefined' || !hasInitializedRouteRef.current) return;

    const viewChanged = prevActiveViewRef.current !== activeView;
    prevActiveViewRef.current = activeView;

    if (notFoundPath !== null) {
      if (viewChanged && !isPopStateSyncRef.current) {
        setNotFoundPath(null);
      } else {
        applyDocumentSeoMetadata(NOT_FOUND_METADATA);
        return;
      }
    }

    const targetPath = getPathForView(activeView);
    if (!isPopStateSyncRef.current && window.location.pathname !== targetPath) {
      window.history.pushState({ view: activeView }, '', targetPath);
    }
    isPopStateSyncRef.current = false;
    applyDocumentSeoMetadata(getSeoMetadataForView(activeView));
  }, [activeView, notFoundPath]);

  const handleSave = async () => {
    await saveCurrentProject();
    const currentProject = useLabStore.getState().project;
    const diskStatus = await saveProjectFileToDisk(currentProject);
    setSaveToast(
      diskStatus === 'saved'
        ? `Saved ${getProjectFileName(currentProject)} to your computer`
        : 'Saved to browser storage (file save cancelled)'
    );
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setSaveToast(null), 3200);
  };

  const handleRecoverFromNotFound = (view: AppView) => {
    setNotFoundPath(null);
    setActiveView(view);
    const targetPath = getPathForView(view);
    if (typeof window !== 'undefined' && window.location.pathname !== targetPath) {
      window.history.pushState({ view }, '', targetPath);
    }
    applyDocumentSeoMetadata(getSeoMetadataForView(view));
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#F1F0EB] text-[#20252B]">
      <TopNav
        isNotFound={notFoundPath !== null}
        onClearNotFound={() => setNotFoundPath(null)}
      />

      {notFoundPath !== null ? (
        <NotFoundView
          requestedPath={notFoundPath}
          onNavigateView={handleRecoverFromNotFound}
        />
      ) : (
        <>
          {activeView === 'dashboard' && <DashboardView />}
          {activeView === 'workspace' && (
            <TrainerWorkspace onSaveAndExport={() => void handleSave()} />
          )}
          {activeView === 'library' && <ICLibraryView />}
          {activeView === 'experiments' && <ExperimentsView />}
          {activeView === 'about' && <AboutView />}
        </>
      )}

      {saveToast && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-50 bg-[#20252B] text-[#F1F0EB] border border-[#456A83] px-4 py-2 rounded text-xs font-mono shadow-lg"
        >
          {saveToast}
        </div>
      )}
    </div>
  );
}
