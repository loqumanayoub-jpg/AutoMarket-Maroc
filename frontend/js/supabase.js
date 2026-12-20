window.SUPABASE_URL = CONFIG.supabaseUrl;
window.SUPABASE_ANON_KEY = CONFIG.supabaseAnonKey;
// Initialize the browser SDK once and expose a usable client on window.supabase.
const supabaseBrowserSdk = window.supabase || globalThis.supabase;

if (supabaseBrowserSdk && typeof supabaseBrowserSdk.createClient === 'function') {
    window.supabase = supabaseBrowserSdk.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);
} else {
    console.error('Supabase CDN library is missing or invalid.');
}

async function getPublicSettings() {
    if (!window.supabase || typeof window.supabase.from !== 'function') {
        console.error('Supabase client is not initialized; public settings are unavailable.');
        return null;
    }

    try {
        const { data, error } = await window.supabase
            .from('settings')
            .select('dealer_name, phone, whatsapp, email, address, city, facebook, instagram, google_maps_url')
            .order('id', { ascending: true })
            .limit(1)
            .maybeSingle();

        if (error) {
            console.error('Error fetching public settings:', error.message);
            return null;
        }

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
        console.error('Unexpected error fetching public settings:', error);
        return null;
    }
}

window.getPublicSettings = getPublicSettings;

/**
 * دالة جلب السيارات المتاحة للـ Frontend
 */
async function getCarsFromSupabase() {
    if (!window.supabase || typeof window.supabase.from !== 'function') {
        console.error('Supabase client is not initialized.');
        return [];
    }

    try {
        const { data, error } = await window.supabase
            .from('cars')
            .select('id, brand, model, year, price, mileage, fuel, transmission, city, main_image, status, created_at')
            .eq('status', 'available')
            .order('created_at', { ascending: false });

        if (error) {
            console.error('Error fetching cars:', error.message);
            return [];
        }

        return (data || []).map(normalizeCarRecord);
    } catch (err) {
        console.error('Unexpected error in getCarsFromSupabase:', err);
        return [];
    }
}

async function getCarDetailsFromSupabase(id) {
    const carId = String(id ?? '');
    if (!/^\d+$/.test(carId)) {
        return null;
    }

    if (!window.supabase || typeof window.supabase.from !== 'function') {
        console.error('Supabase client is not initialized.');
        return null;
    }

    try {
        const { data, error } = await window.supabase
            .from('cars')
            .select('id, brand, model, year, price, mileage, fuel, transmission, city, main_image, gallery, status, description, inspection_status, guarantee_months, created_at')
            .eq('id', carId)
            .eq('status', 'available')
            .maybeSingle();

        if (error) {
            console.error('Error fetching car details:', error.message);
            return null;
        }

        return data || null;
    } catch (err) {
        console.error('Unexpected error in getCarDetailsFromSupabase:', err);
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
        try {
            if (window.supabase && window.supabase.storage && typeof window.supabase.storage.from === 'function') {
                const { data } = window.supabase.storage.from('car-images').getPublicUrl(imageValue);
                if (data && data.publicUrl) {
                    return data.publicUrl;
                }
            }
        } catch (err) {
            console.warn('Unable to resolve Supabase image URL:', err);
        }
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