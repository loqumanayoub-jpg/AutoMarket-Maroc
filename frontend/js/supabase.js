window.SUPABASE_URL = CONFIG.supabaseUrl;
window.SUPABASE_ANON_KEY = CONFIG.supabaseAnonKey;

// Keep the SDK client for dashboard pages, which load the SDK for Auth and Storage.
const supabaseBrowserSdk = window.supabase || globalThis.supabase;
if (supabaseBrowserSdk && typeof supabaseBrowserSdk.createClient === 'function') {
    window.supabase = supabaseBrowserSdk.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);
}

async function fetchSupabaseRows(table, filters) {
    const url = new URL(`/rest/v1/${encodeURIComponent(table)}`, CONFIG.supabaseUrl);
    Object.entries(filters).forEach(([key, value]) => {
        url.searchParams.set(key, String(value));
    });

    const response = await fetch(url, {
        headers: {
            apikey: CONFIG.supabaseAnonKey,
            Authorization: `Bearer ${CONFIG.supabaseAnonKey}`,
            Accept: 'application/json'
        }
    });

    if (!response.ok) {
        throw new Error(`Supabase REST request for ${table} failed with status ${response.status}.`);
    }

    const rows = await response.json();
    if (!Array.isArray(rows)) {
        throw new Error(`Supabase REST request for ${table} returned an invalid response.`);
    }
    return rows;
}

async function getPublicSettings() {
    try {
        const [data] = await fetchSupabaseRows('settings', {
            select: 'dealer_name, phone, whatsapp, email, address, city, facebook, instagram, google_maps_url',
            order: 'id.asc',
            limit: 1
        });
        if (!data) return null;

        Object.assign(window.CONFIG, {
            dealerName: data.dealer_name || 'AutoMarket Maroc',
            phone: data.phone || '',
            whatsapp: data.whatsapp || '',
            email: data.email || '',
            address: data.address || '',
            city: data.city || '',
            facebook: data.facebook || '',
            instagram: data.instagram || '',
            googleMapsUrl: data.google_maps_url || ''
        });
        return window.CONFIG;
    } catch (error) {
        console.error('Error fetching public settings:', error);
        return null;
    }
}

window.getPublicSettings = getPublicSettings;

/**
 * دالة جلب السيارات المتاحة للـ Frontend
 */
async function getCarsFromSupabase() {
    const cars = await fetchSupabaseRows('cars', {
        select: 'id, brand, model, year, price, mileage, fuel, transmission, city, main_image, status, created_at',
        status: 'eq.available',
        order: 'created_at.desc'
    });
    return cars.map(normalizeCarRecord);
}

async function getCarDetailsFromSupabase(id) {
    const carId = String(id ?? '');
    if (!/^\d+$/.test(carId)) {
        return null;
    }

    try {
        const [car] = await fetchSupabaseRows('cars', {
            select: 'id, brand, model, year, price, mileage, fuel, transmission, city, main_image, gallery, status, description, inspection_status, guarantee_months, created_at',
            id: `eq.${carId}`,
            status: 'eq.available',
            limit: 1
        });
        return car || null;
    } catch (err) {
        console.error('Error fetching car details:', err);
        return null;
    }
}

function normalizeCarRecord(car) {
    if (!car || typeof car !== 'object') {
        return car;
    }

    const inspectionStatus = car.inspection_status ?? car.inspectionStatus ?? null;
    const guaranteeMonths = car.guarantee_months ?? car.guaranteeMonths ?? null;

    return {
        ...car,
        inspectionStatus,
        guaranteeStatus: guaranteeMonths === null || guaranteeMonths === ''
            ? null
            : Number(guaranteeMonths)
    };
}

window.normalizeCarRecord = normalizeCarRecord;

function resolvePublicImageUrl(value, fallback = 'images/placeholder.svg') {
    if (!value || typeof value !== 'string') {
        return fallback;
    }

    const imageValue = value.trim();
    if (!imageValue) {
        return fallback;
    }

    if (imageValue.startsWith('cars/')) {
        const pathSegments = imageValue.split('/');
        if (pathSegments.some((segment) => !segment || segment === '.' || segment === '..')) {
            return fallback;
        }
        const objectPath = pathSegments.map(encodeURIComponent).join('/');
        return new URL(
            `/storage/v1/object/public/car-images/${objectPath}`,
            CONFIG.supabaseUrl
        ).href;
    }

    try {
        const parsedUrl = new URL(imageValue, window.location.origin);
        const trustedHost = new URL(window.SUPABASE_URL).host;
        const trustedPath = '/storage/v1/object/public/car-images/cars/';
        if (parsedUrl.protocol === 'https:' && parsedUrl.host === trustedHost && parsedUrl.pathname.startsWith(trustedPath)) {
            return parsedUrl.href;
        }
    } catch (err) {
        return fallback;
    }

    return fallback;
}

window.resolvePublicImageUrl = resolvePublicImageUrl;

/**
 * دالة رفع الصور إلى Storage
 */
async function uploadImageToStorage(file) {
    throw new Error('Seller image uploads require the secure server-side review workflow.');
}