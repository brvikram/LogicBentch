interface CloudflareEnv {
  ASSETS: {
    fetch(request: Request | string): Promise<Response>;
  };
}

function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  headers.set(
    'Content-Security-Policy-Report-Only',
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'self'"
  );
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request: Request, env: CloudflareEnv): Promise<Response> {
    const url = new URL(request.url);
    const normalizedPathname = url.pathname.replace(/\/{2,}/g, '/');

    if (normalizedPathname === '/api/health') {
      return withSecurityHeaders(
        new Response(
          JSON.stringify({ status: 'ok', service: 'logicbench', runtime: 'cloudflare-worker' }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
          }
        )
      );
    }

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

      return withSecurityHeaders(
        new Response(assetResponse.body, {
          status: assetResponse.status,
          statusText: assetResponse.statusText,
          headers,
        })
      );
    }

    const assetResponse = await env.ASSETS.fetch(request);
    return withSecurityHeaders(assetResponse);
  },
};
