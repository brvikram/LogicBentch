import type { AppView } from '../store/useLabStore';

export const CANONICAL_ORIGIN = 'https://logicbentch.brvikram07.workers.dev';

export type RouteResolution =
  | { kind: 'view'; view: AppView; path: string }
  | { kind: 'not-found'; path: string };

export interface RouteSeoMetadata {
  title: string;
  description: string;
  canonicalUrl: string;
  ogType: 'website';
  robots: string;
}

export const VIEW_TO_PATH: Record<AppView, string> = {
  dashboard: '/',
  workspace: '/trainer',
  library: '/ic-library',
  experiments: '/experiments',
  about: '/about',
};

const PATH_TO_VIEW: Record<string, AppView> = {
  '/': 'dashboard',
  '/index.html': 'dashboard',
  '/dashboard': 'dashboard',
  '/trainer': 'workspace',
  '/workspace': 'workspace',
  '/ic-library': 'library',
  '/library': 'library',
  '/experiments': 'experiments',
  '/about': 'about',
};

export const PUBLIC_INDEXABLE_ROUTES: Array<{
  view: AppView;
  path: string;
  label: string;
  metadata: RouteSeoMetadata;
}> = [
  {
    view: 'dashboard',
    path: '/',
    label: 'Dashboard',
    metadata: {
      title: 'LogicBench — Virtual Digital Electronics Laboratory & IC Simulator',
      description:
        'Explore LogicBench, an interactive virtual digital electronics laboratory. Build and test circuits using TTL, CMOS and SRAM IC models, virtual breadboards, circuit connections and guided experiments.',
      canonicalUrl: `${CANONICAL_ORIGIN}/`,
      ogType: 'website',
      robots: 'index, follow',
    },
  },
  {
    view: 'workspace',
    path: '/trainer',
    label: 'Trainer Lab',
    metadata: {
      title: 'Digital Trainer Kit (DKT) Workspace — LogicBench Virtual Lab',
      description:
        'Wire and simulate digital electronics circuits on the LogicBench virtual Digital Trainer Kit with 5 DIP sockets, +5V and GND power rails, 16 toggle switches, 16 logic LEDs, clock generator, and 7-segment display.',
      canonicalUrl: `${CANONICAL_ORIGIN}/trainer`,
      ogType: 'website',
      robots: 'index, follow',
    },
  },
  {
    view: 'library',
    path: '/ic-library',
    label: 'IC Library',
    metadata: {
      title: '25-IC Semiconductor Datasheet & Pinout Library — LogicBench',
      description:
        'Browse DIP package pinouts, IEEE/ANSI internal logic schematics, pin function tables, and truth tables for 25 TTL 74xx, CMOS 4077, and 6116 Static RAM integrated circuits.',
      canonicalUrl: `${CANONICAL_ORIGIN}/ic-library`,
      ogType: 'website',
      robots: 'index, follow',
    },
  },
  {
    view: 'experiments',
    path: '/experiments',
    label: 'Experiments',
    metadata: {
      title: '12 Digital Electronics Lab Experiments & Truth Tables — LogicBench',
      description:
        'Practice 12 guided Digital Trainer Kit (DKT) curriculum experiments and 29 prebuilt circuits covering logic gates, adders, comparators, multiplexers, encoders, flip-flops, counters, shift registers, and 6116 RAM.',
      canonicalUrl: `${CANONICAL_ORIGIN}/experiments`,
      ogType: 'website',
      robots: 'index, follow',
    },
  },
  {
    view: 'about',
    path: '/about',
    label: 'About Us',
    metadata: {
      title: 'About LogicBench — Realistic Digital Trainer Kit Simulator by B R Vikram',
      description:
        'Learn how LogicBench by B R Vikram simulates realistic lab-grade Digital Trainer Kit (DKT) experiments to help engineering students master digital logic concepts faster.',
      canonicalUrl: `${CANONICAL_ORIGIN}/about`,
      ogType: 'website',
      robots: 'index, follow',
    },
  },
];

export const NOT_FOUND_METADATA: RouteSeoMetadata = {
  title: 'Page Not Found (404) — LogicBench Virtual Laboratory',
  description:
    'The requested page could not be found on LogicBench. Return to the virtual digital electronics trainer laboratory, IC datasheet library, or guided experiments.',
  canonicalUrl: `${CANONICAL_ORIGIN}/`,
  ogType: 'website',
  robots: 'noindex, nofollow',
};

export function normalizePathname(rawPathname: string): string {
  if (!rawPathname) return '/';
  const trimmed = rawPathname.trim().split('?')[0].split('#')[0];
  if (!trimmed || trimmed === '/') return '/';
  const withoutTrailing = trimmed.endsWith('/') ? trimmed.slice(0, -1) : trimmed;
  return withoutTrailing.toLowerCase() || '/';
}

export function resolvePathname(rawPathname: string): RouteResolution {
  const normalized = normalizePathname(rawPathname);
  const matchedView = PATH_TO_VIEW[normalized];
  if (matchedView) {
    return {
      kind: 'view',
      view: matchedView,
      path: VIEW_TO_PATH[matchedView],
    };
  }
  return {
    kind: 'not-found',
    path: normalized,
  };
}

export function getPathForView(view: AppView): string {
  return VIEW_TO_PATH[view] ?? '/';
}

export function getSeoMetadataForView(view: AppView): RouteSeoMetadata {
  const entry = PUBLIC_INDEXABLE_ROUTES.find((r) => r.view === view);
  return entry ? entry.metadata : PUBLIC_INDEXABLE_ROUTES[0].metadata;
}

export function applyDocumentSeoMetadata(meta: RouteSeoMetadata): void {
  if (typeof document === 'undefined') return;

  document.title = meta.title;

  const setMetaTag = (attrName: 'name' | 'property', attrValue: string, content: string) => {
    let el = document.head.querySelector<HTMLMetaElement>(`meta[${attrName}="${attrValue}"]`);
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attrName, attrValue);
      document.head.appendChild(el);
    }
    el.setAttribute('content', content);
  };

  setMetaTag('name', 'description', meta.description);
  setMetaTag('name', 'robots', meta.robots);
  setMetaTag('property', 'og:title', meta.title);
  setMetaTag('property', 'og:description', meta.description);
  setMetaTag('property', 'og:url', meta.canonicalUrl);
  setMetaTag('property', 'og:type', meta.ogType);
  setMetaTag('name', 'twitter:title', meta.title);
  setMetaTag('name', 'twitter:description', meta.description);

  let canonicalEl = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonicalEl) {
    canonicalEl = document.createElement('link');
    canonicalEl.setAttribute('rel', 'canonical');
    document.head.appendChild(canonicalEl);
  }
  canonicalEl.setAttribute('href', meta.canonicalUrl);
}
