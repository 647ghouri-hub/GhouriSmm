import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { apiRouter } from './server/routes/apiRoutes.ts';
import { publicApiV2Router } from './server/routes/publicApiV2.ts';
import {
  syncAllProviderCatalogsAndPrices,
  syncOrdersWithProviders,
} from './server/logic/ordersAndLedger.ts';
import {
  firebaseConfig,
  isFirestoreDatabaseNotFoundError,
  isIamPermissionError,
} from './server/firebaseAdmin.ts';
import { shouldServeSpaFallback } from './server/routing.ts';
import { isQuotaExceededError } from './src/utils/catalogCache.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isDevServer = process.env.VITE_DEV_SERVER === 'true';

function resolveProjectRoot(): string {
  const candidates = [__dirname, process.cwd(), path.resolve(__dirname, '..')];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'dist', 'index.html'))) {
      return dir;
    }
  }
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'package.json'))) {
      return dir;
    }
  }
  return __dirname;
}

const projectRoot = resolveProjectRoot();

async function ensureProductionDist(distDir: string): Promise<boolean> {
  const indexHtml = path.join(distDir, 'index.html');
  if (fs.existsSync(indexHtml)) {
    return true;
  }
  console.log('[server] dist/index.html missing — building frontend bundle automatically...');
  try {
    const { build } = await import('vite');
    await build({
      root: projectRoot,
      logLevel: 'info',
    });
    return fs.existsSync(indexHtml);
  } catch (err) {
    console.error(
      '[server] Automatic frontend build failed:',
      err instanceof Error ? err.message : err
    );
    return false;
  }
}

function resolvePublicOrigin(req: express.Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {
      // Fallback to request origin
    }
  }
  const host = req.get('host');
  if (host && /^[a-zA-Z0-9._:-]+$/.test(host)) {
    const proto = req.protocol === 'https' ? 'https' : 'http';
    return `${proto}://${host}`;
  }
  return 'https://ghourismm.com';
}

function escapeAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  // Health endpoints
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      mode: isDevServer ? 'development' : 'production',
      node: process.version,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/healthz', (_req, res) => {
    res.status(200).send('ok');
  });

  // Dynamic SEO crawl endpoints
  app.get('/robots.txt', (req, res) => {
    const origin = resolvePublicOrigin(req);
    res
      .type('text/plain')
      .setHeader('Cache-Control', 'public, max-age=3600')
      .send(
        [
          'User-agent: *',
          'Allow: /',
          'Allow: /services',
          'Allow: /terms',
          'Allow: /privacy',
          'Allow: /refund-policy',
          '',
          'Disallow: /dashboard',
          'Disallow: /admin',
          'Disallow: /api',
          'Disallow: /login',
          'Disallow: /signup',
          'Disallow: /register',
          'Disallow: /forgot-password',
          '',
          `Sitemap: ${origin}/sitemap.xml`,
          '',
        ].join('\n')
      );
  });

  app.get('/sitemap.xml', (req, res) => {
    const origin = escapeAttr(resolvePublicOrigin(req));
    const today = new Date().toISOString().slice(0, 10);
    const urls = [
      { path: '/', changefreq: 'daily', priority: '1.0' },
      { path: '/services', changefreq: 'daily', priority: '0.9' },
      { path: '/terms', changefreq: 'monthly', priority: '0.4' },
      { path: '/privacy', changefreq: 'monthly', priority: '0.4' },
      { path: '/refund-policy', changefreq: 'monthly', priority: '0.4' },
    ];
    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...urls.map(
        (u) =>
          `  <url>\n    <loc>${origin}${u.path}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
      ),
      '</urlset>',
      '',
    ].join('\n');
    res.type('application/xml').setHeader('Cache-Control', 'public, max-age=3600').send(xml);
  });

  // Public Reseller API v2 (rate-limited, API-key authenticated)
  app.use('/api/v2', publicApiV2Router);

  // Authenticated User & Admin APIs
  app.use('/api', apiRouter);

  if (isDevServer) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: projectRoot,
      server: {
        middlewareMode: true,
        hmr: false,
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(projectRoot, 'dist');
    const hasDist = await ensureProductionDist(distDir);
    console.log(`[server] Static dist directory: ${distDir} (ready=${hasDist})`);
    if (!hasDist) {
      console.warn('[server] Serving without dist/index.html; run "npm run build" to generate static assets.');
    }

    app.use(
      express.static(distDir, {
        index: false,
        maxAge: '7d',
        setHeaders(res, filePath) {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );

    app.get('*', (req, res) => {
      if (!shouldServeSpaFallback(req.path)) {
        res.status(404).type('text/plain').send('Asset not found');
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        const origin = resolvePublicOrigin(req);
        const safePath = req.path.startsWith('/') ? req.path : `/${req.path}`;
        const pageUrl = escapeAttr(`${origin}${safePath}`);
        const ogImage = escapeAttr(`${origin}/og-cover.jpg`);
        const routeMeta = (() => {
          if (safePath === '/services') {
            return {
              title: 'GhouriSMM Services — Buy Instagram Followers, TikTok Views & More',
              description:
                'Browse live wholesale rates on GhouriSMM, the global cheap SMM panel for USA, UK & worldwide. Buy Instagram followers, TikTok views & YouTube subscribers.',
              robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
              ogType: 'website',
            };
          }
          if (safePath === '/terms') {
            return {
              title: 'Terms of Service — GhouriSMM',
              description:
                'Review the Terms of Service, order fulfillment rules, and platform policies governing reseller and agency accounts on GhouriSMM.',
              robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
              ogType: 'article',
            };
          }
          if (safePath === '/privacy') {
            return {
              title: 'Privacy Policy — GhouriSMM',
              description:
                'Learn how GhouriSMM collects, encrypts, and protects customer account credentials, order logs, and billing records.',
              robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
              ogType: 'article',
            };
          }
          if (safePath === '/refund-policy') {
            return {
              title: 'Refund Policy — GhouriSMM',
              description:
                'Read how GhouriSMM handles automatic partial refunds, canceled orders, and wallet credit adjustments for SMM campaigns.',
              robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
              ogType: 'article',
            };
          }
          if (
            safePath === '/login' ||
            safePath === '/signup' ||
            safePath === '/register' ||
            safePath === '/forgot-password' ||
            safePath.startsWith('/dashboard') ||
            safePath.startsWith('/admin')
          ) {
            return {
              title: safePath.startsWith('/admin') ? 'Admin Console — GhouriSMM' : 'Account Access — GhouriSMM',
              description: 'Sign in or manage your GhouriSMM account, orders, wallet, and API keys.',
              robots: 'noindex, nofollow',
              ogType: 'website',
            };
          }
          return null;
        })();

        let html = fs.readFileSync(indexHtml, 'utf8');
        html = html
          .replace(/<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${pageUrl}" />`)
          .replace(/<link\s+rel="alternate"\s+hreflang="en"\s+href="[^"]*"\s*\/?>/i, `<link rel="alternate" hreflang="en" href="${pageUrl}" />`)
          .replace(/<link\s+rel="alternate"\s+hreflang="x-default"\s+href="[^"]*"\s*\/?>/i, `<link rel="alternate" hreflang="x-default" href="${pageUrl}" />`)
          .replace(/<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:url" content="${pageUrl}" />`)
          .replace(/<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:image" content="${ogImage}" />`)
          .replace(/<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:image" content="${ogImage}" />`);

        if (routeMeta) {
          const safeTitle = escapeAttr(routeMeta.title);
          const safeDesc = escapeAttr(routeMeta.description);
          const safeRobots = escapeAttr(routeMeta.robots);
          const safeOgType = escapeAttr(routeMeta.ogType);
          html = html
            .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
            .replace(/<meta\s+name="description"[\s\S]*?\/>/i, `<meta name="description" content="${safeDesc}" />`)
            .replace(/<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i, `<meta name="robots" content="${safeRobots}" />`)
            .replace(/<meta\s+name="googlebot"\s+content="[^"]*"\s*\/?>/i, `<meta name="googlebot" content="${safeRobots}" />`)
            .replace(/<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:type" content="${safeOgType}" />`)
            .replace(/<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${safeTitle}" />`)
            .replace(/<meta\s+property="og:description"[\s\S]*?\/>/i, `<meta property="og:description" content="${safeDesc}" />`)
            .replace(/<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${safeTitle}" />`)
            .replace(/<meta\s+name="twitter:description"[\s\S]*?\/>/i, `<meta name="twitter:description" content="${safeDesc}" />`);
        }

        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.type('text/html').send(html);
      } else {
        res
          .status(503)
          .type('text/html')
          .send(
            '<!doctype html><html><body style="font-family:system-ui;padding:2rem;background:#f8fafc;color:#0f172a"><h1>App Build Required</h1><p>Static frontend build is missing. Please run <code>npm run build</code> and restart Node.js.</p></body></html>'
          );
      }
    });
  }

  const rawPort = process.env.PORT;
  const isSocketPath = Boolean(rawPort && Number.isNaN(Number(rawPort)));

  if (isSocketPath && rawPort) {
    app.listen(rawPort, () => {
      console.log(`[server] SocialPulse listening on socket ${rawPort}`);
    });
  } else {
    const port = Number(rawPort || 3000);
    app.listen(port, '0.0.0.0', () => {
      console.log(
        `[server] SocialPulse running (${isDevServer ? 'vite-dev' : 'production'}) on http://0.0.0.0:${port}`
      );
    });
  }

  let loggedMissingDbNotice = false;
  let quotaBackoffUntil = 0;
  let loggedQuotaNoticeUntil = 0;
  const QUOTA_PAUSE_MS = 60 * 60 * 1000;

  const handleSchedulerError = (label: string, err: unknown) => {
    if (isIamPermissionError(err)) return;
    if (isFirestoreDatabaseNotFoundError(err)) {
      if (!loggedMissingDbNotice) {
        loggedMissingDbNotice = true;
        console.log(
          `[scheduler] Firestore database "${firebaseConfig.firestoreDatabaseId || '(default)'}" is not created yet on project "${firebaseConfig.projectId}". Background sync paused until created.`
        );
      }
      return;
    }
    if (isQuotaExceededError(err)) {
      const now = Date.now();
      quotaBackoffUntil = now + QUOTA_PAUSE_MS;
      if (now >= loggedQuotaNoticeUntil) {
        loggedQuotaNoticeUntil = quotaBackoffUntil;
        console.log(
          `[scheduler] Firestore daily quota reached; pausing background sync for 60 minutes.`
        );
      }
      return;
    }
    console.warn(`[scheduler] ${label} error:`, err instanceof Error ? err.message : err);
  };

  // Scheduled order status & auto-refund sync every 5 minutes (skips while paused for quota)
  const SYNC_INTERVAL_MS = 5 * 60 * 1000;
  setInterval(() => {
    if (Date.now() < quotaBackoffUntil) return;
    syncOrdersWithProviders().catch((err) => {
      handleSchedulerError('Order sync cycle', err);
    });
  }, SYNC_INTERVAL_MS).unref();

  // Periodic catalog sync every 6 hours (no automatic boot-time full-catalog read)
  const CATALOG_SYNC_INTERVAL_MS = 6 * 60 * 60 * 1000;
  if (process.env.ENABLE_AUTO_CATALOG_SYNC !== 'false') {
    setInterval(() => {
      if (Date.now() < quotaBackoffUntil) return;
      syncAllProviderCatalogsAndPrices().catch((err) => {
        handleSchedulerError('Periodic catalog sync', err);
      });
    }, CATALOG_SYNC_INTERVAL_MS).unref();
  }
}

startServer().catch((err) => {
  console.error('[server] Fatal startup error:', err);
  process.exit(1);
});
