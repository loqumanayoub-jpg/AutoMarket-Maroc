const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
const config = require('../frontend/js/config.js');

(async function(){
  try {
    const url = config.supabaseUrl;
    const key = config.supabaseAnonKey;
    if (!url || !key) {
      console.error(JSON.stringify({ fatal: 'Could not read public Supabase configuration' }));
      process.exit(1);
    }

    const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });

    const root = path.resolve(__dirname, '..', 'frontend', 'images', 'cars');
    const files = [
      'car1.webp','car2.webp','car3.webp','car4.webp','car5.webp','car6.webp','car7.webp','car8.webp','car9.webp','car10.webp','car11.webp','car12.webp','car13.webp','car14.webp','car15.webp'
    ];

    const results = [];

    for (const name of files) {
      const full = path.join(root, name);
      const bucketPath = `cars/${name}`;
      if (!fs.existsSync(full)) {
        results.push({ file: name, path: bucketPath, success: false, error: 'Local file not found' });
        continue;
      }
      try {
        const fileBuffer = fs.readFileSync(full);
        const { data, error } = await supabase.storage.from('car-images').upload(bucketPath, fileBuffer, { upsert: true, contentType: 'image/webp', cacheControl: '3600' });
        if (error) {
          results.push({ file: name, path: bucketPath, success: false, error: error.message });
          continue;
        }
        const { data: publicUrlData } = await supabase.storage.from('car-images').getPublicUrl(bucketPath);
        results.push({ file: name, path: bucketPath, success: true, publicUrl: publicUrlData?.publicUrl || null });
      } catch (err) {
        results.push({ file: name, path: bucketPath, success: false, error: err && err.message ? err.message : String(err) });
      }
    }

    console.log(JSON.stringify({ bucket: 'car-images', results }, null, 2));
  } catch (err) {
    console.error(JSON.stringify({ fatal: err && err.message ? err.message : String(err) }));
    process.exit(1);
  }
})();
