interface CloudflareEnv {
  ASSETS: {
    fetch(request: Request | string): Promise<Response>;
  };
}

export default {
  async fetch(request: Request, env: CloudflareEnv): Promise<Response> {
    const url = new URL(request.url);
    const normalizedPathname = url.pathname.replace(/\/{2,}/g, '/');

    // Normalize multiple consecutive slashes (e.g., //sitemap.xml -> /sitemap.xml)
    // and ensure /sitemap.xml and /robots.txt return HTTP 200 directly with UTF-8 headers
    // instead of Cloudflare's default HTTP 307 redirect on double-slash paths.
    if (
      normalizedPathname === '/sitemap.xml' ||
      normalizedPathname === '/robots.txt' ||
      normalizedPathname !== url.pathname
    ) {
      const normalizedUrl = new URL(request.url);
      normalizedUrl.pathname = normalizedPathname;
      const assetRequest = new Request(normalizedUrl.toString(), request);
      const assetResponse = await env.ASSETS.fetch(assetRequest);

      const headers = new Headers(assetResponse.headers);
      if (normalizedPathname === '/sitemap.xml') {
        headers.set('Content-Type', 'application/xml; charset=utf-8');
        headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
        headers.set('X-Robots-Tag', 'noindex');
      } else if (normalizedPathname === '/robots.txt') {
        headers.set('Content-Type', 'text/plain; charset=utf-8');
        headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
      }

      return new Response(assetResponse.body, {
        status: assetResponse.status,
        statusText: assetResponse.statusText,
        headers,
      });
    }

    return env.ASSETS.fetch(request);
  },
};
