const { test, expect } = require('@playwright/test');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');

const frontendRoot = path.resolve(__dirname, '..', '🌐 Frontend');
let server;
let baseUrl;

test.beforeAll(async () => {
  server = http.createServer(async (request, response) => {
    try {
      const requestPath = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      const filePath = path.resolve(frontendRoot, `.${requestPath}`);
      if (filePath !== frontendRoot && !filePath.startsWith(`${frontendRoot}${path.sep}`)) {
        response.writeHead(403).end();
        return;
      }

      const content = await fs.readFile(filePath);
      const extension = path.extname(filePath).toLowerCase();
      const contentTypes = {
        '.css': 'text/css',
        '.html': 'text/html',
        '.js': 'text/javascript',
        '.jpg': 'image/jpeg',
        '.svg': 'image/svg+xml',
        '.webp': 'image/webp',
      };
      response.writeHead(200, {
        'Content-Type': contentTypes[extension] || 'application/octet-stream',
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

test('loads cars in pages and resets pagination when filters change', async ({ page }) => {
  const cars = Array.from({ length: 25 }, (_, index) => ({
    id: index + 1,
    brand: index < 10 ? 'Toyota' : 'Honda',
    model: `Model ${index + 1}`,
    year: 2022,
    price: 180000,
    mileage: 40000,
    fuel: 'Diesel',
    transmission: 'Manuelle',
    city: 'Casablanca',
    main_image: null,
    status: 'available',
    created_at: new Date(2025, 0, index + 1).toISOString(),
  }));

  await page.route('**/*', (route) => {
    if (route.request().url().startsWith(baseUrl)) {
      return route.continue();
    }
    return route.abort();
  });
  await page.addInitScript((mockCars) => {
    window.__selectedCarColumns = [];
    window.supabase = {
      createClient() {
        return {
          from() {
            return {
              select(columns) {
                window.__selectedCarColumns.push(columns);
                return this;
              },
              eq() { return this; },
              order() { return this; },
              maybeSingle() {
                return Promise.resolve({ data: mockCars[0], error: null });
              },
              then(resolve, reject) {
                return Promise.resolve({ data: mockCars, error: null }).then(resolve, reject);
              },
            };
          },
        };
      },
    };
  }, cars);

  await page.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
  const cards = page.locator('#carsGrid .card');
  const loadMore = page.locator('#loadMoreCars');

  await expect(cards).toHaveCount(12);
  await expect(page.locator('#resultsCount')).toHaveText('25 véhicules');
  await expect(loadMore).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__selectedCarColumns))
    .toContain('id, brand, model, year, price, mileage, fuel, transmission, city, main_image, status, created_at');
  await loadMore.click();
  await expect(cards).toHaveCount(24);
  await loadMore.click();
  await expect(cards).toHaveCount(25);
  await expect(loadMore).toBeHidden();

  const firstCardImage = page.locator('#carsGrid .card-image img').first();
  await expect(firstCardImage).toHaveAttribute('loading', 'lazy');
  await expect(firstCardImage).toHaveAttribute('decoding', 'async');
  await expect(firstCardImage).toHaveAttribute('width', '800');
  await expect(firstCardImage).toHaveAttribute('height', '600');

  await expect(page.locator('#heroBg img')).toHaveAttribute('fetchpriority', 'high');
  await expect(page.locator('img[fetchpriority="high"]')).toHaveCount(1);
  await expect(page.locator('#heroBg source')).toHaveAttribute(
    'srcset',
    'images/hero/hero-800.webp 800w, images/hero/hero-1600.webp 1600w',
  );

  await page.locator('#brandFilter').selectOption({ label: 'Toyota' });
  await expect(cards).toHaveCount(10);
  await expect(loadMore).toBeHidden();

  await page.locator('#resetBtn').click();
  await expect(cards).toHaveCount(12);
  await expect(loadMore).toBeVisible();

  await page.locator('#carsGrid .card').first().getByRole('link', { name: 'Voir détails' }).click();
  await expect(page.locator('#carDetails h1')).toHaveText('Toyota Model 1');
  await expect.poll(() => page.evaluate(() => window.__selectedCarColumns))
    .toContain('id, brand, model, year, price, mileage, fuel, transmission, city, main_image, gallery, status, description, inspection_status, guarantee_months, created_at');
});
