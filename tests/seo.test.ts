import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  CANONICAL_ORIGIN,
  getPathForView,
  getSeoMetadataForView,
  NOT_FOUND_METADATA,
  PUBLIC_INDEXABLE_ROUTES,
  resolvePathname,
} from '../src/seo/router';
import cloudflareWorker from '../src/cloudflare-worker';

describe('LogicBench SEO, Routing, Sitemap, Robots & JSON-LD Validation', () => {
  it('resolves all 5 canonical public paths and aliases to their expected views', () => {
    const cases: Array<{ path: string; expectedView: string; expectedCanonicalPath: string }> = [
      { path: '/', expectedView: 'dashboard', expectedCanonicalPath: '/' },
      { path: '/trainer', expectedView: 'workspace', expectedCanonicalPath: '/trainer' },
      { path: '/trainer/', expectedView: 'workspace', expectedCanonicalPath: '/trainer' },
      { path: '/ic-library', expectedView: 'library', expectedCanonicalPath: '/ic-library' },
      { path: '/experiments', expectedView: 'experiments', expectedCanonicalPath: '/experiments' },
      { path: '/about', expectedView: 'about', expectedCanonicalPath: '/about' },
    ];

    for (const c of cases) {
      const res = resolvePathname(c.path);
      assert.equal(res.kind, 'view', `Expected ${c.path} to resolve to a valid view`);
      if (res.kind === 'view') {
        assert.equal(res.view, c.expectedView);
        assert.equal(res.path, c.expectedCanonicalPath);
      }
    }
  });

  it('detects unknown paths as 404 not-found routes with noindex metadata', () => {
    const unknown = resolvePathname('/non-existent-circuit-route');
    assert.equal(unknown.kind, 'not-found');
    assert.equal(unknown.path, '/non-existent-circuit-route');
    assert.match(NOT_FOUND_METADATA.robots, /noindex/);
  });

  it('provides unique titles, descriptions, and canonical URLs for every public route', () => {
    const titles = new Set<string>();
    const descriptions = new Set<string>();
    const canonicals = new Set<string>();

    for (const route of PUBLIC_INDEXABLE_ROUTES) {
      const meta = getSeoMetadataForView(route.view);
      assert.equal(getPathForView(route.view), route.path);
      assert.ok(meta.title.length >= 30, `Title too short for ${route.path}`);
      assert.ok(meta.description.length >= 100, `Description too short for ${route.path}`);
      assert.ok(
        meta.canonicalUrl.startsWith(CANONICAL_ORIGIN),
        `Canonical URL must start with ${CANONICAL_ORIGIN}`
      );
      assert.equal(meta.robots, 'index, follow');

      titles.add(meta.title);
      descriptions.add(meta.description);
      canonicals.add(meta.canonicalUrl);
    }

    assert.equal(titles.size, PUBLIC_INDEXABLE_ROUTES.length, 'Every route must have a unique title');
    assert.equal(
      descriptions.size,
      PUBLIC_INDEXABLE_ROUTES.length,
      'Every route must have a unique meta description'
    );
    assert.equal(
      canonicals.size,
      PUBLIC_INDEXABLE_ROUTES.length,
      'Every route must have a unique canonical URL'
    );
  });

  it('validates public/robots.txt allows crawling and references the canonical sitemap.xml', () => {
    const robotsPath = path.resolve(process.cwd(), 'public/robots.txt');
    assert.ok(fs.existsSync(robotsPath), 'public/robots.txt must exist');
    const content = fs.readFileSync(robotsPath, 'utf8');
    assert.match(content, /User-agent:\s*\*/);
    assert.match(content, /Allow:\s*\/\s*$/m);
    assert.doesNotMatch(content, /Disallow:\s*\/\s*$/m);
    assert.match(
      content,
      /Sitemap:\s*https:\/\/logicbentch\.brvikram07\.workers\.dev\/sitemap\.xml/
    );
  });

  it('validates public/sitemap.xml XML format and synchronization with all 5 public routes', () => {
    const sitemapPath = path.resolve(process.cwd(), 'public/sitemap.xml');
    assert.ok(fs.existsSync(sitemapPath), 'public/sitemap.xml must exist');
    const xml = fs.readFileSync(sitemapPath, 'utf8');

    assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
    assert.match(xml, /<urlset\s+xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9"/);

    const locMatches = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    const expectedUrls = PUBLIC_INDEXABLE_ROUTES.map((r) => r.metadata.canonicalUrl);
    assert.deepEqual(locMatches, expectedUrls);
  });

  it('validates index.html metadata, canonical URL, and Schema.org JSON-LD structured data', () => {
    const htmlPath = path.resolve(process.cwd(), 'index.html');
    const html = fs.readFileSync(htmlPath, 'utf8');

    assert.match(html, /<html lang="en">/);
    assert.match(
      html,
      /<title>LogicBench — Virtual Digital Electronics Laboratory &amp; IC Simulator<\/title>/
    );
    assert.match(
      html,
      /<link rel="canonical" href="https:\/\/logicbentch\.brvikram07\.workers\.dev\/"\s*\/>/
    );
    assert.match(html, /<link rel="icon" type="image\/svg\+xml" href="\/favicon\.svg"\s*\/>/);

    // Extract and parse JSON-LD
    const jsonLdMatch = html.match(
      /<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/
    );
    assert.ok(jsonLdMatch, 'index.html must include a JSON-LD script block');
    const parsed = JSON.parse(jsonLdMatch[1]) as {
      '@context': string;
      '@graph': Array<Record<string, unknown>>;
    };

    assert.equal(parsed['@context'], 'https://schema.org');
    assert.ok(Array.isArray(parsed['@graph']), 'JSON-LD must contain @graph array');

    const webSite = parsed['@graph'].find((node) => node['@type'] === 'WebSite');
    const softwareApp = parsed['@graph'].find((node) => node['@type'] === 'SoftwareApplication');

    assert.ok(webSite, 'JSON-LD must contain a WebSite entity');
    assert.equal(webSite.name, 'LogicBench');
    assert.equal(webSite.url, 'https://logicbentch.brvikram07.workers.dev/');

    assert.ok(softwareApp, 'JSON-LD must contain a SoftwareApplication entity');
    assert.equal(softwareApp.name, 'LogicBench');
    assert.equal(softwareApp.applicationCategory, 'EducationalApplication');
    assert.equal(softwareApp.operatingSystem, 'Web');
    assert.equal(softwareApp.url, 'https://logicbentch.brvikram07.workers.dev/');
    const creator = softwareApp.creator as { '@type': string; name: string; email: string };
    assert.equal(creator.name, 'B R Vikram');
  });

  it('normalizes //sitemap.xml and /sitemap.xml to HTTP 200 XML in Cloudflare Worker without 307 redirect', async () => {
    const sitemapXml = fs.readFileSync(path.resolve(process.cwd(), 'public/sitemap.xml'), 'utf8');
    const robotsTxt = fs.readFileSync(path.resolve(process.cwd(), 'public/robots.txt'), 'utf8');

    const mockEnv = {
      ASSETS: {
        async fetch(req: Request | string): Promise<Response> {
          const u = new URL(typeof req === 'string' ? req : req.url);
          if (u.pathname === '/sitemap.xml') {
            return new Response(sitemapXml, { status: 200, headers: { 'Content-Type': 'application/xml' } });
          }
          if (u.pathname === '/robots.txt') {
            return new Response(robotsTxt, { status: 200, headers: { 'Content-Type': 'text/plain' } });
          }
          return new Response('Not Found', { status: 404 });
        },
      },
    };

    const singleSlashRes = await cloudflareWorker.fetch(
      new Request('https://logicbentch.brvikram07.workers.dev/sitemap.xml'),
      mockEnv
    );
    assert.equal(singleSlashRes.status, 200);
    assert.equal(singleSlashRes.headers.get('Content-Type'), 'application/xml; charset=utf-8');
    assert.equal(await singleSlashRes.text(), sitemapXml);

    const doubleSlashRes = await cloudflareWorker.fetch(
      new Request('https://logicbentch.brvikram07.workers.dev//sitemap.xml'),
      mockEnv
    );
    assert.equal(doubleSlashRes.status, 200);
    assert.equal(doubleSlashRes.headers.get('Content-Type'), 'application/xml; charset=utf-8');
    assert.equal(await doubleSlashRes.text(), sitemapXml);

    const robotsRes = await cloudflareWorker.fetch(
      new Request('https://logicbentch.brvikram07.workers.dev//robots.txt'),
      mockEnv
    );
    assert.equal(robotsRes.status, 200);
    assert.equal(robotsRes.headers.get('Content-Type'), 'text/plain; charset=utf-8');
    assert.equal(await robotsRes.text(), robotsTxt);
  });
});
