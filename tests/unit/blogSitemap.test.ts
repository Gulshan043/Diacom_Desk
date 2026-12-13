import { afterEach, describe, expect, it, vi } from 'vitest';

const SITEMAP =
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://www.mydiacom.online/blog</loc></url></urlset>\n';

/** The route, loaded afresh: it reads the build phase as it loads. */
async function loadRoute(phase?: string) {
  vi.resetModules();
  if (phase) vi.stubEnv('NEXT_PHASE', phase);
  return import('@/app/blog/sitemap.xml/route');
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("the blog's sitemap", () => {
  it("serves the API's sitemap as XML, kept for ten minutes", async () => {
    const fetch = vi.fn(async () => new Response(SITEMAP, { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    const route = await loadRoute();

    const response = await route.GET();

    expect(fetch).toHaveBeenCalledWith('https://api.mydiacom.online/api/public/sitemap.xml', expect.anything());
    expect(response.headers.get('content-type')).toBe('application/xml; charset=utf-8');
    expect(await response.text()).toBe(SITEMAP);
    expect(route.revalidate).toBe(600);
  });

  it('fails when the API does not answer, so the copy already kept stays', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('Bad gateway', { status: 502 })));
    const route = await loadRoute();
    await expect(route.GET()).rejects.toThrow('502');

    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('fetch failed'))));
    await expect(route.GET()).rejects.toThrow('fetch failed');
  });

  it('is built empty, not failing the build, when the API cannot be reached', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('fetch failed'))));
    const route = await loadRoute('phase-production-build');

    const response = await route.GET();
    const xml = await response.text();

    expect(response.status).toBe(200);
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>');
  });
});
