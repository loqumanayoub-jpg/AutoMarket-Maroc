const { test, expect } = require('@playwright/test');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');

const frontendRoot = path.resolve(__dirname, '..', 'frontend');
let server;
let baseUrl;

async function expectDeferredScripts(page, expectedSources) {
  const scripts = await page.locator('body > script[src]').evaluateAll((elements) =>
    elements.map((script) => ({
      src: script.getAttribute('src'),
      defer: script.defer,
    })),
  );
  expect(scripts).toEqual(expectedSources.map((src) => ({ src, defer: true })));
}

async function mockCarData(page, car, imageSize) {
  await page.route('**/*', (route) => {
    const request = route.request();
    if (request.url() === car.main_image && request.method() === 'HEAD') {
      return route.fulfill({
        status: 200,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-expose-headers': 'content-length',
          'content-length': String(imageSize),
        },
      });
    }
    if (request.url().startsWith(baseUrl)) return route.continue();
    return route.abort();
  });
  await page.addInitScript((mockCar) => {
    window.supabase = {
      createClient() {
        return {
          from(tableName) {
            return {
              select() { return this; },
              eq() { return this; },
              order() { return this; },
              limit() { return this; },
              maybeSingle() {
                return Promise.resolve({
                  data: tableName === 'settings' ? null : mockCar,
                  error: null,
                });
              },
              then(resolve, reject) {
                return Promise.resolve({ data: [mockCar], error: null }).then(resolve, reject);
              },
            };
          },
        };
      },
    };
  }, car);
}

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
        '.json': 'application/json',
        '.jpg': 'image/jpeg',
        '.png': 'image/png',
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
          from(tableName) {
            return {
              select(columns) {
                window.__selectedCarColumns.push(columns);
                return this;
              },
              eq() { return this; },
              order() { return this; },
              limit() { return this; },
              maybeSingle() {
                return Promise.resolve({
                  data: tableName === 'settings' ? null : mockCars[0],
                  error: null,
                });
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

test('localizes the frontend and builds vehicle SEO metadata safely', async ({ page }) => {
  const car = {
    id: 27,
    brand: 'Toyota',
    model: 'Corolla',
    year: 2023,
    price: 220000,
    mileage: 18000,
    fuel: 'Essence',
    transmission: 'Automatique',
    city: 'Rabat',
    main_image: 'https://kdnwyemjbryypyfugkia.supabase.co/storage/v1/object/public/car-images/cars/seo.webp',
    gallery: [],
    status: 'available',
    description: 'Berline récente, bien entretenue.',
    inspection_status: 'verified',
    guarantee_months: 3,
  };

  await mockCarData(page, car, 204800);

  await page.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#carsGrid .card')).toHaveCount(1);
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.locator('#contact')).toBeHidden();
  await expect(page.locator('link[rel="preload"][as="image"]')).toHaveAttribute(
    'href',
    '/images/hero/hero-800.webp',
  );
  await expect(page.locator('link[rel="preload"][as="image"]')).toHaveAttribute(
    'fetchpriority',
    'high',
  );
  const headerLogo = page.locator('#logoImg');
  await expect(headerLogo).not.toHaveAttribute('loading', 'lazy');
  await expect(headerLogo).toHaveAttribute('width', '92');
  await expect(headerLogo).toHaveAttribute('height', '92');
  await expect(headerLogo).toHaveAttribute('src', '/images/logo/logo-small.png');
  await expect.poll(() => headerLogo.evaluate((image) => image.currentSrc))
    .toBe(`${baseUrl}/images/logo/logo-small.webp`);
  await expect(page.locator('.brand picture source')).toHaveAttribute(
    'srcset',
    'images/logo/logo-small.webp',
  );
  const footerLogo = page.locator('footer .footer-brand img');
  await expect(footerLogo).toHaveAttribute('loading', 'lazy');
  await expect(footerLogo).toHaveAttribute('width', '92');
  await expect(footerLogo).toHaveAttribute('height', '92');
  await expect(page.locator('link[rel="preconnect"]')).toHaveAttribute(
    'href',
    'https://kdnwyemjbryypyfugkia.supabase.co',
  );
  await expect(page.locator('link[rel="preconnect"]')).toHaveAttribute('crossorigin', '');
  await expectDeferredScripts(page, [
    'js/config.js',
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.112.3/dist/umd/supabase.js',
    'js/supabase.js',
    'js/utils.js',
    'js/i18n.js',
    'js/cars.js',
    'js/script.js',
  ]);
  const dealerJsonLdText = await page.locator('#autoDealerJsonLd').textContent();
  expect(dealerJsonLdText).toContain('"@type":"AutoDealer"');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    'https://automarket-maroc.vercel.app/',
  );

  await page.getByRole('button', { name: 'AR', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('#mainNav [data-i18n="nav_home"]')).toHaveText('الرئيسية');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('automarket:language')))
    .toBe('ar');

  await page.goto(`${baseUrl}/car-details.html?id=27`, { waitUntil: 'domcontentloaded' });
  await expectDeferredScripts(page, [
    'js/config.js',
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.112.3/dist/umd/supabase.js',
    'js/supabase.js',
    'js/utils.js',
    'js/i18n.js',
    'js/car-details.js',
  ]);
  await expect(page.locator('#carDetails h1')).toHaveText('Toyota Corolla');
  await expect(page.locator('link[rel="preconnect"]')).toHaveAttribute(
    'href',
    'https://kdnwyemjbryypyfugkia.supabase.co',
  );
  await expect.poll(() => page.evaluate(() => document.title))
    .toBe('Toyota Corolla | AutoMarket Maroc');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    'Berline récente, bien entretenue.',
  );
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    'content',
    car.main_image,
  );
  const vehicleData = await page.locator('#vehicleJsonLd').evaluate((element) => JSON.parse(element.textContent));
  expect(vehicleData['@type']).toBe('Vehicle');
  expect(vehicleData.offers['@type']).toBe('Offer');
  expect(vehicleData.offers.priceCurrency).toBe('MAD');
});

test('uses the default social image when a vehicle image is 300 KB or larger', async ({ page }) => {
  const car = {
    id: 28,
    brand: 'Honda',
    model: 'Civic',
    year: 2022,
    price: 200000,
    mileage: 25000,
    fuel: 'Diesel',
    transmission: 'Manuelle',
    city: 'Casablanca',
    main_image: 'https://kdnwyemjbryypyfugkia.supabase.co/storage/v1/object/public/car-images/cars/large.webp',
    gallery: [],
    status: 'available',
    description: 'Véhicule disponible.',
    inspection_status: 'verified',
    guarantee_months: 0,
  };
  let sizeChecks = 0;
  await page.route('**/*', (route) => {
    const request = route.request();
    if (request.url() === car.main_image && request.method() === 'HEAD') {
      sizeChecks += 1;
      return route.fulfill({
        status: 200,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-expose-headers': 'content-length',
          'content-length': '300000',
        },
      });
    }
    if (request.url().startsWith(baseUrl)) return route.continue();
    return route.abort();
  });
  await page.addInitScript((mockCar) => {
    window.supabase = {
      createClient() {
        return {
          from(tableName) {
            return {
              select() { return this; },
              eq() { return this; },
              order() { return this; },
              limit() { return this; },
              maybeSingle() {
                return Promise.resolve({
                  data: tableName === 'settings' ? null : mockCar,
                  error: null,
                });
              },
            };
          },
        };
      },
    };
  }, car);

  await page.goto(`${baseUrl}/car-details.html?id=28`, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#carDetails h1')).toHaveText('Honda Civic');
  await expect.poll(() => sizeChecks).toBe(1);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    'content',
    'https://automarket-maroc.vercel.app/images/og/og-default.jpg',
  );
  await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute(
    'content',
    'https://automarket-maroc.vercel.app/images/og/og-default.jpg',
  );
});

async function setupPublicPage(page) {
  let submittedMessages = 0;
  await page.route('**/*', (route) => {
    const requestUrl = route.request().url();
    if (requestUrl.includes('/functions/v1/submit-message')) {
      submittedMessages += 1;
      return route.fulfill({ status: 201, contentType: 'application/json', body: '{"ok":true}' });
    }
    if (requestUrl.startsWith(baseUrl)) return route.continue();
    return route.abort();
  });
  await page.addInitScript(() => {
    const settings = {
      dealer_name: 'Garage Test',
      phone: '+212600000000',
      whatsapp: '212600000000',
      email: 'contact@example.test',
      address: '1 rue du Test',
      city: 'Rabat',
    };
    window.supabase = {
      createClient() {
        return {
          from(tableName) {
            return {
              select() { return this; },
              eq() { return this; },
              order() { return this; },
              limit() { return this; },
              maybeSingle() {
                return Promise.resolve({ data: tableName === 'settings' ? settings : null, error: null });
              },
              then(resolve, reject) {
                return Promise.resolve({ data: [], error: null }).then(resolve, reject);
              },
            };
          },
        };
      },
    };
  });
  return () => submittedMessages;
}

test('contact form requires consent and shows an inline error', async ({ page }) => {
  const getSubmittedMessages = await setupPublicPage(page);
  await page.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#contact')).toBeVisible();
  await page.locator('#contactName').fill('Test Client');
  await page.locator('#contactPhone').fill('+212600000000');
  await page.locator('#contactEmail').fill('client@example.test');
  await page.locator('#contactMessage').fill('Je souhaite obtenir des informations.');

  await page.locator('#contactForm button[type="submit"]').click();

  await expect(page.locator('#contactConsentError')).toBeVisible();
  await expect(page.locator('#contactConsent')).not.toBeChecked();
  expect(getSubmittedMessages()).toBe(0);
});

test('sell form requires consent and shows an inline error before WhatsApp submission', async ({ page }) => {
  const getSubmittedMessages = await setupPublicPage(page);
  await page.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
  await page.locator('#sellerName').fill('Test Seller');
  await page.locator('#sellerPhone').fill('+212600000000');
  await page.locator('#sellBrand').fill('Toyota');
  await page.locator('#sellModel').fill('Corolla');
  await page.locator('#sellYear').fill('2020');
  await page.locator('#sellPrice').fill('150000');
  await page.locator('.wizard-step[data-step="1"] .next-step').click();
  await page.locator('#sellMileage').fill('85000');
  await page.locator('#sellCity').fill('Rabat');
  await page.locator('.wizard-step[data-step="2"] .next-step').click();

  await page.locator('#sellForm button[type="submit"]').click();

  await expect(page.locator('#sellConsentError')).toBeVisible();
  await expect(page.locator('#sellConsent')).not.toBeChecked();
  expect(getSubmittedMessages()).toBe(0);
});

test('privacy notice loads in French and Arabic and footer links work', async ({ page }) => {
  await setupPublicPage(page);
  await page.goto(`${baseUrl}/privacy.html`, { waitUntil: 'domcontentloaded' });
  await expectDeferredScripts(page, [
    'js/config.js',
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.112.3/dist/umd/supabase.js',
    'js/supabase.js',
    'js/i18n.js',
    'js/privacy.js',
  ]);
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.locator('h1')).toHaveText('Politique de confidentialité | AutoMarket Maroc');
  await expect(page.locator('#privacyDealerName')).toHaveText('Garage Test');
  await expect(page.getByText('[A COMPLETER]', { exact: false })).toHaveCount(2);
  await page.getByRole('button', { name: 'AR', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('h1')).toHaveText('سياسة الخصوصية | أوتوماركت المغرب');

  await page.goto(`${baseUrl}/index.html`, { waitUntil: 'domcontentloaded' });
  await page.locator('footer').getByRole('link', { name: 'سياسة الخصوصية' }).click();
  await expect(page).toHaveURL(/\/privacy\.html$/);

  await page.goto(`${baseUrl}/car-details.html`, { waitUntil: 'domcontentloaded' });
  await page.locator('footer').getByRole('link', { name: 'سياسة الخصوصية' }).click();
  await expect(page).toHaveURL(/\/privacy\.html$/);
});
