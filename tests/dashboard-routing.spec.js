const { test, expect } = require('@playwright/test');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');

const repositoryRoot = path.resolve(__dirname, '..');
const supabaseBundlePath = path.join(
  repositoryRoot,
  'node_modules',
  '@supabase',
  'supabase-js',
  'dist',
  'umd',
  'supabase.js',
);
const dashboardFiles = [
  'login.html',
  'dashboard.html',
  'cars.html',
  'messages.html',
  'settings.html',
];
let server;
let baseUrl;
let supabaseBundle;
let dashboardRootRewrite;
let dashboardChildRewrite;

test.beforeAll(async () => {
  supabaseBundle = await fs.readFile(supabaseBundlePath, 'utf8');
  const vercelConfig = JSON.parse(await fs.readFile(path.join(repositoryRoot, 'vercel.json'), 'utf8'));
  dashboardRootRewrite = vercelConfig.rewrites.find((rewrite) => rewrite.source === '/dashboard');
  dashboardChildRewrite = vercelConfig.rewrites.find((rewrite) => rewrite.source === '/dashboard/(.*)');
  if (!dashboardRootRewrite || !dashboardChildRewrite) {
    throw new Error('Dashboard rewrites are missing from vercel.json.');
  }

  server = http.createServer(async (request, response) => {
    try {
      let requestPath = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      if (requestPath === dashboardRootRewrite.source) {
        requestPath = dashboardRootRewrite.destination;
      } else {
        const childPath = requestPath.match(/^\/dashboard\/(.*)$/);
        if (childPath) {
          requestPath = dashboardChildRewrite.destination.replace('$1', childPath[1]);
        }
      }

      const filePath = path.resolve(repositoryRoot, `.${requestPath}`);
      if (!filePath.startsWith(`${repositoryRoot}${path.sep}`)) {
        response.writeHead(403).end();
        return;
      }

      const content = await fs.readFile(filePath);
      const contentTypes = {
        '.css': 'text/css',
        '.html': 'text/html',
        '.js': 'text/javascript',
        '.png': 'image/png',
        '.svg': 'image/svg+xml',
      };
      response.writeHead(200, {
        'Content-Type': contentTypes[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      });
      response.end(content);
    } catch {
      response.writeHead(404).end();
    }
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.afterAll(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
});

test('dashboard HTML script and stylesheet paths resolve', async ({ request }) => {
  const pages = ['/dashboard', ...dashboardFiles.map((file) => `/dashboard/${file}`)];

  for (const pagePath of pages) {
    const response = await request.get(`${baseUrl}${pagePath}`);
    expect(response.status(), pagePath).toBe(200);
    const html = await response.text();
    const paths = [
      ...[...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)].map((match) => match[1]),
      ...[...html.matchAll(/<link\b[^>]*\bhref=["']([^"']+)["']/gi)].map((match) => match[1]),
    ];

    for (const assetPath of paths) {
      const assetUrl = new URL(assetPath, `${baseUrl}${pagePath}`);
      if (assetUrl.origin !== baseUrl) continue;
      const assetResponse = await request.get(assetUrl.href);
      expect(assetResponse.status(), `${pagePath} -> ${assetPath}`).toBe(200);
    }
  }
});

test('login routes initialize Supabase auth without browser errors', async ({ page }) => {
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('requestfailed', (request) => failedRequests.push(request.url()));
  await page.route(
    /^https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2(?:\/|$)/,
    (route) => route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: supabaseBundle,
    }),
  );

  for (const pagePath of ['/dashboard', '/dashboard/login.html']) {
    await page.goto(`${baseUrl}${pagePath}`, { waitUntil: 'networkidle' });
    await expect(page.locator('#loginForm')).toBeVisible();
    const authClient = await page.evaluate(async () => {
      const sessionResult = await window.supabase.auth.getSession();
      return {
        configLoaded: Boolean(window.CONFIG && window.CONFIG.supabaseUrl && window.CONFIG.supabaseAnonKey),
        supabaseInitialized: Boolean(window.supabase),
        authInitialized: typeof window.supabase?.auth?.getSession === 'function'
          && typeof window.supabase?.auth?.signInWithPassword === 'function',
        sessionError: sessionResult.error?.message || null,
      };
    });

    expect(authClient.configLoaded).toBe(true);
    expect(authClient.supabaseInitialized).toBe(true);
    expect(authClient.authInitialized).toBe(true);
    expect(authClient.sessionError).toBeNull();
  }

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(failedRequests).toEqual([]);
});
