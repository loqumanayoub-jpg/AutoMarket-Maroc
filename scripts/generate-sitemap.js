const fs = require('node:fs/promises');
const path = require('node:path');
const { createClient } = require('@supabase/supabase-js');
const config = require('../🌐 Frontend/js/config.js');

const outputDirectory = path.resolve(__dirname, '..');
const xmlEscape = (value) => String(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&apos;');
const isoDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
};

async function generateSitemap() {
  if (!config.supabaseUrl || !config.supabaseAnonKey || !config.siteUrl) {
    throw new Error('Public Supabase configuration or site URL is missing from js/config.js.');
  }

  const supabase = createClient(config.supabaseUrl, config.supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false
    }
  });
  const pageSize = 1000;
  const cars = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from('cars')
      .select('id, updated_at')
      .eq('status', 'available')
      .order('id', { ascending: true })
      .range(offset, offset + pageSize - 1);

    if (error) {
      throw new Error(`Could not load available cars: ${error.message}`);
    }

    cars.push(...(data || []));
    if (!data || data.length < pageSize) break;
  }

  const baseUrl = config.siteUrl.replace(/\/+$/, '');
  const sitemapCars = cars.filter((car) => /^\d+$/.test(String(car.id)));
  const entries = [
    { url: `${baseUrl}/`, lastmod: isoDate(new Date()) },
    { url: `${baseUrl}/privacy.html`, lastmod: isoDate(new Date()) },
    ...sitemapCars.map((car) => ({
      url: `${baseUrl}/car-details.html?id=${encodeURIComponent(String(car.id))}`,
      lastmod: car.updated_at ? isoDate(car.updated_at) : ''
    }))
  ];

  const sitemap = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries.map(({ url, lastmod }) => [
      '  <url>',
      `    <loc>${xmlEscape(url)}</loc>`,
      lastmod ? `    <lastmod>${xmlEscape(lastmod)}</lastmod>` : '',
      '  </url>'
    ].filter(Boolean).join('\n')),
    '</urlset>',
    ''
  ].join('\n');
  const robots = `User-agent: *\nAllow: /\nSitemap: ${baseUrl}/sitemap.xml\n`;

  await Promise.all([
    fs.writeFile(path.join(outputDirectory, 'sitemap.xml'), sitemap, 'utf8'),
    fs.writeFile(path.join(outputDirectory, 'robots.txt'), robots, 'utf8')
  ]);
  console.log(`Generated sitemap for ${sitemapCars.length} available vehicle(s).`);
}

generateSitemap().catch((error) => {
  console.error('Sitemap generation failed:', error.message);
  process.exitCode = 1;
});
