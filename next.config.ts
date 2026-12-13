import path from 'node:path';
import type { NextConfig } from 'next';

/**
 * The npm scripts build with webpack. @cornerstonejs/tools contains a worker
 * that spawns itself: workers/computeWorker.js imports registerComputeWorker.js,
 * which creates `new Worker(new URL('../workers/computeWorker.js', ...))`.
 * Webpack lets us swap that one module for a shim (below), which removes the
 * cycle; Turbopack has no equivalent hook and deadlocks on it in production
 * builds. The Turbopack alias is kept so `next dev --turbopack` still starts.
 */
const COMPUTE_WORKER_MODULE = /[\\/]@cornerstonejs[\\/]tools[\\/]dist[\\/]esm[\\/]utilities[\\/]registerComputeWorker\.js$/;
const COMPUTE_WORKER_SHIM = path.join(process.cwd(), 'src', 'lib', 'shims', 'registerComputeWorker.ts');

/**
 * Production Content Security Policy. connect-src 'self' means the browser
 * itself refuses any request to another origin, so loaded images cannot be
 * sent anywhere even by mistake. 'wasm-unsafe-eval' allows the WASM codecs;
 * 'unsafe-inline' scripts are needed for Next.js's inline bootstrap without
 * nonces. data: fonts are the report editor's icon font, which its theme
 * embeds in the stylesheet (nothing is fetched). Not applied in development,
 * where hot reload needs eval and sockets.
 */
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

/**
 * The blog's API (as in src/lib/blog/config.ts, which has the same default).
 * Its feeds are passed on under /blog, and pictures uploaded to it may be
 * fetched by the image optimizer, which serves them from this site's own
 * address: the policy above lets pages load images from nowhere else.
 */
const BLOG_API_URL = (process.env.BLOG_API_URL?.trim() || 'https://api.mydiacom.online/api/public').replace(/\/+$/, '');
const BLOG_API = new URL(BLOG_API_URL);

const nextConfig: NextConfig = {
  reactStrictMode: true,

  images: {
    remotePatterns: [
      {
        protocol: BLOG_API.protocol === 'http:' ? 'http' : 'https',
        hostname: BLOG_API.hostname,
        port: BLOG_API.port,
        pathname: '/uploads/**',
        search: '',
      },
    ],
  },

  // Checked before the blog's [slug] route, so the feed is never taken for an article. The sitemap is
  // not passed on but kept (app/blog/sitemap.xml), for search engines that will not wait for the API.
  async rewrites() {
    return [{ source: '/blog/rss.xml', destination: `${BLOG_API_URL}/rss.xml` }];
  },

  async headers() {
    if (process.env.NODE_ENV !== 'production') return [];
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: CONTENT_SECURITY_POLICY },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
        ],
      },
      {
        // Search engines index the site at its public address only: every other host a deployment is
        // served from (app.mydiacom.online, the main branch's; *.vercel.app; previews) asks them not to.
        // A regular expression, hence the escaped dots.
        source: '/:path*',
        missing: [{ type: 'host', value: 'www\\.mydiacom\\.online' }],
        headers: [{ key: 'X-Robots-Tag', value: 'noindex' }],
      },
    ];
  },

  // Cornerstone's WASM codec loaders reference Node's `fs` in code paths that
  // never run in the browser. Resolve it to an empty module for client bundles.
  turbopack: {
    resolveAlias: {
      fs: { browser: './src/lib/shims/empty-module.ts' },
    },
  },
  webpack: (config, { isServer, webpack }) => {
    if (!isServer) {
      config.resolve.fallback = { ...config.resolve.fallback, fs: false };
    }
    config.plugins.push(new webpack.NormalModuleReplacementPlugin(COMPUTE_WORKER_MODULE, COMPUTE_WORKER_SHIM));
    return config;
  },
};

export default nextConfig;
