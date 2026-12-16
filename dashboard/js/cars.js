document.addEventListener('DOMContentLoaded', async () => {
    const pendingEditId = Number(localStorage.getItem('am_dashboard_edit_car_id') || 0);
    if (pendingEditId) {
        localStorage.removeItem('am_dashboard_edit_car_id');
    }

    const tableBody = document.getElementById('carsTableBody');
    const refreshBtn = document.getElementById('refreshBtn');
    if (!tableBody) return;

    if (!window.supabase || typeof window.supabase.from !== 'function') {
        console.error('Supabase client is not loaded in cars.js');
        showErrorState(tableBody, getDashboardErrorMessage(new Error('Supabase client unavailable'), 'تعذر الاتصال بقاعدة البيانات.'));
        return;
    }

    await populateFuelFilter();

    // Initial load
    await fetchAndRenderCars(tableBody);

    if (pendingEditId) {
        setTimeout(() => {
            if (typeof openEditCarModal === 'function') {
                openEditCarModal(pendingEditId);
            }
        }, 150);
    }

    // Wire up refresh button if present
    if (refreshBtn) {
        refreshBtn.addEventListener('click', async (e) => {
            e.preventDefault();
            refreshBtn.disabled = true;
            refreshBtn.textContent = 'جاري التحديث...';
            try {
                const filters = readSearchFilters();
                await fetchAndRenderCars(tableBody, filters);
            } finally {
                refreshBtn.disabled = false;
                refreshBtn.textContent = 'تحديث';
            }
        });
    }

    // Wire up search form
    const searchForm = document.getElementById('searchForm');
    const searchBtn = document.getElementById('searchBtn');
    const clearBtn = document.getElementById('clearBtn');

    if (searchForm) {
        // on submit
        searchForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const filters = readSearchFilters();
            searchBtn.disabled = true;
            searchBtn.textContent = 'جارٍ البحث...';
            try {
                await fetchAndRenderCars(tableBody, filters);
            } finally {
                searchBtn.disabled = false;
                searchBtn.textContent = 'بحث';
            }
        });
    }

    if (clearBtn) {
        clearBtn.addEventListener('click', async (e) => {
            e.preventDefault();
            resetSearchFilters();
            await fetchAndRenderCars(tableBody, {});
        });
    }

    // Debounced live search on inputs and select changes
    const inputs = ['searchBrand','searchModel','searchCity','filterStatus','filterFuel','filterTransmission']
        .map(id => document.getElementById(id)).filter(Boolean);
    if (inputs.length) {
        let debounceTimer = null;
        inputs.forEach(inp => {
            const runLiveSearch = async () => {
                if (debounceTimer) clearTimeout(debounceTimer);
                debounceTimer = setTimeout(async () => {
                    const filters = readSearchFilters();
                    await fetchAndRenderCars(tableBody, filters);
                }, 400);
            };

            inp.addEventListener('input', runLiveSearch);
            inp.addEventListener('change', runLiveSearch);
        });
    }
});

async function populateFuelFilter() {
    const filter = document.getElementById('filterFuel');
    if (!filter || !window.supabase || typeof window.supabase.from !== 'function') return;

    try {
        const { data, error } = await window.supabase.from('cars').select('fuel');
        if (error) {
            showToast(getDashboardErrorMessage(error, 'تعذر تحميل خيارات الوقود.'), 'error');
            return;
        }
        if (!Array.isArray(data)) return;

        const fuels = [...new Set(data.map((car) => String(car.fuel || '').trim()).filter(Boolean))]
            .sort((a, b) => a.localeCompare(b));
        filter.replaceChildren(new Option('وقود - الكل', ''));
        fuels.forEach((fuel) => filter.add(new Option(fuel, fuel)));
    } catch (error) {
        showToast(getDashboardErrorMessage(error, 'تعذر تحميل خيارات الوقود.'), 'error');
    }
}

async function fetchAndRenderCars(container, filters = {}) {
    showLoadingState(container);

    try {
        let query = window.supabase
            .from('cars')
            .select('*')
            .order('created_at', { ascending: false });

        // Apply filters (brand, model, city) using case-insensitive partial matches
        if (filters.brand) {
            query = query.ilike('brand', `%${filters.brand}%`);
        }
        if (filters.model) {
            query = query.ilike('model', `%${filters.model}%`);
        }
        if (filters.city) {
            query = query.ilike('city', `%${filters.city}%`);
        }

        // Apply exact-match filters for status, fuel, transmission when provided
        if (filters.status) {
            query = query.eq('status', filters.status);
        }
        if (filters.fuel) {
            query = query.eq('fuel', filters.fuel);
        }
        if (filters.transmission) {
            query = query.eq('transmission', filters.transmission);
        }

        const { data: cars, error } = await query;

        if (error) {
            console.error('Supabase Query Error:', error.message);
            showErrorState(container, getDashboardErrorMessage(error, 'تعذر جلب بيانات السيارات من الخادم.'));
            return;
        }

        if (!cars || cars.length === 0) {
            showEmptyState(container);
            return;
        }

        renderCarsTable(container, cars);

    } catch (err) {
        console.error('Unexpected Error:', err);
        showErrorState(container, getDashboardErrorMessage(err, 'حدث خطأ أثناء تحميل بيانات السيارات.'));
    }
}

function showLoadingState(container) {
    container.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:1.5rem;">جاري تحميل السيارات...</td></tr>`;
}

function showEmptyState(container) {
    container.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:1.5rem;">لا توجد سيارات مسجلة حالياً.</td></tr>`;
}

function showErrorState(container, message) {
    if (!container) return;
    container.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:1.5rem; color:red;">${escapeHtml(message)}</td></tr>`;
}

function renderCarsTable(container, cars) {
    const defaultPlaceholder = '../🌐 Frontend/images/placeholder.svg';
    const statusLabels = {
        available: 'متاحة',
        sold: 'مباعة',
        reserved: 'محجوزة'
    };

    const rowsHtml = cars.map(car => {
        const imageUrl = safeUrl(
            resolvePublicImageUrl(car.main_image, defaultPlaceholder),
            true
        ) || defaultPlaceholder;
        const title = [car.brand, car.model].filter(Boolean).join(' ') || 'سيارة';
        const status = statusLabels[car.status] || 'غير محددة';
        const statusClass = ['available', 'sold', 'reserved'].includes(car.status) ? car.status : 'unknown';
        const price = Number(car.price);

        return `
            <tr>
                <td><img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(title)}" style="width:70px; height:50px; object-fit:cover; border-radius:4px;" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='../🌐 Frontend/images/placeholder.svg';" /></td>
                <td><strong>${escapeHtml(title)}</strong></td>
                <td>${escapeHtml(String(car.year || '—'))}</td>
                <td>${escapeHtml(Number.isFinite(price) && price ? price.toLocaleString() : '—')} MAD</td>
                <td><span class="status-chip ${statusClass}">${status}</span></td>
                <td>
                    <button class="btn btn-sm edit-btn" data-id="${escapeHtml(String(car.id))}" aria-label="تعديل ${escapeHtml(title)}" title="تعديل">
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16.5-.7 3.2 3.2-.7L18.8 6.7a2.1 2.1 0 0 0-3-3L4 16.5Z"/><path d="m14.3 5.7 4 4"/></svg>
                        <span>تعديل</span>
                    </button>
                    <button class="btn btn-sm btn-danger delete-btn" data-id="${escapeHtml(String(car.id))}" aria-label="حذف ${escapeHtml(title)}" title="حذف">
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>
                        <span>حذف</span>
                    </button>
                </td>
            </tr>
        `;
    }).join('');

    container.innerHTML = rowsHtml;

    // Attach handlers
    container.querySelectorAll('.edit-btn').forEach(b => b.addEventListener('click', async (e) => {
        e.preventDefault();
            const carId = Number(b.dataset.id);
            if (!carId) {
                showToast('تعذر تحديد السيارة.', 'error');
                return;
            }
            await openEditCarModal(carId);
    }));
    // Delete handlers: show confirmation modal and perform DELETE preserving filters
    container.querySelectorAll('.delete-btn').forEach(b => b.addEventListener('click', (e) => {
            e.preventDefault();
            const carId = Number(b.dataset.id);
            if (!carId) { showToast('تعذر تحديد السيارة للحذف.', 'error'); return; }

            // populate and show delete modal
            const modal = document.getElementById('deleteConfirmModal');
            const title = document.getElementById('deleteConfirmTitle');
            const text = document.getElementById('deleteConfirmText');
            const confirmBtn = document.getElementById('confirmDeleteBtn');
            const cancelBtn = document.getElementById('cancelDeleteBtn');

            // try to get a friendly car label
            const brand = b.closest('tr')?.querySelector('td:nth-child(2)')?.textContent?.trim() || `#${carId}`;
            if (title) title.textContent = `حذف ${brand}`;
            if (text) text.textContent = 'هل أنت متأكد أنك تريد حذف هذه السيارة؟ لا يمكن التراجع عن هذا الإجراء.';

            function cleanup() {
                if (confirmBtn) confirmBtn.onclick = null;
                if (cancelBtn) cancelBtn.onclick = null;
                if (modal) modal.style.display = 'none';
            }

            if (cancelBtn) cancelBtn.onclick = function(ev) { ev.preventDefault(); cleanup(); };

            if (confirmBtn) {
                confirmBtn.onclick = async function(ev) {
                    ev.preventDefault();
                    try {
                        confirmBtn.disabled = true;
                        confirmBtn.textContent = 'جارٍ الحذف...';

                        // perform delete via Supabase respecting RLS
                        const { error } = await window.supabase
                            .from('cars')
                            .delete()
                            .eq('id', carId);

                        if (error) {
                            console.error('Delete error:', error);
                            showToast(getDashboardErrorMessage(error, 'تعذر حذف السيارة.'), 'error');
                        } else {
                            showToast('تم حذف السيارة بنجاح.', 'success');
                            // refresh using current filters
                            const filters = readSearchFilters();
                            await fetchAndRenderCars(document.getElementById('carsTableBody'), filters);
                        }
                    } catch (err) {
                        console.error('Delete failed:', err);
                        showToast(getDashboardErrorMessage(err, 'تعذر حذف السيارة.'), 'error');
                    } finally {
                        confirmBtn.disabled = false;
                        if (confirmBtn) confirmBtn.textContent = 'حذف';
                        cleanup();
                    }
                };
            }

            if (modal) modal.style.display = 'block';
    }));
}

// Read filters from search form and filter selects
function readSearchFilters() {
    return {
        brand: (document.getElementById('searchBrand') || {}).value?.trim() || '',
        model: (document.getElementById('searchModel') || {}).value?.trim() || '',
        city: (document.getElementById('searchCity') || {}).value?.trim() || '',
        status: (document.getElementById('filterStatus') || {}).value || '',
        fuel: (document.getElementById('filterFuel') || {}).value || '',
        transmission: (document.getElementById('filterTransmission') || {}).value || ''
    };
}

function resetSearchFilters() {
    const formFields = [
        'searchBrand',
        'searchModel',
        'searchCity',
        'filterStatus',
        'filterFuel',
        'filterTransmission'
    ];

    formFields.forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.value = '';
        }
    });
}

// Simple toast utility
function showToast(message, type = 'info', timeout = 4000) {
    try {
        const container = document.getElementById('toastContainer');
        if (!container) return;
        const el = document.createElement('div');
        el.className = `toast ${type}`;
        el.textContent = message;
        container.appendChild(el);
        // force reflow to enable transition
        requestAnimationFrame(() => el.classList.add('show'));
        // remove after timeout
        setTimeout(() => {
            el.classList.remove('show');
            setTimeout(() => el.remove(), 300);
        }, timeout);
    } catch (e) {
        console.warn('Toast failed', e);
    }
}

function setUploadProgress(completed, total) {
        const container = document.getElementById('uploadProgressContainer');
        const progress = document.getElementById('uploadProgress');
        const label = document.getElementById('uploadProgressLabel');
        if (!container || !progress || !label) return;

        container.hidden = false;
        progress.value = total ? Math.round((completed / total) * 100) : 0;
        label.textContent = total
            ? `${completed < total ? 'جارٍ رفع الصور' : 'تم رفع الصور'}: ${completed} من ${total}`
            : 'لا توجد صور جديدة للرفع.';
}

function resetUploadProgress() {
        const container = document.getElementById('uploadProgressContainer');
        const progress = document.getElementById('uploadProgress');
        const label = document.getElementById('uploadProgressLabel');
        if (container) container.hidden = true;
        if (progress) progress.value = 0;
        if (label) label.textContent = '';
}

function makeCarUserError(message) {
        const error = new Error(message);
        error.userMessage = message;
        return error;
}

function validateImageFile(file) {
        if (!file) return '';
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
            return 'نوع الصورة غير مسموح. استعمل JPG أو PNG أو WEBP.';
        }
        if (file.size > 10 * 1024 * 1024) {
            return 'حجم الصورة يجب ألا يتجاوز 10 MB.';
        }
        return '';
}

function setModalMode(mode, carData = null) {
    const addCarForm = document.getElementById('addCarForm');
    const addCarTitle = document.getElementById('addCarTitle');
    const addCarSubmit = document.getElementById('addCarSubmit');
    const addCarError = document.getElementById('addCarError');
    if (!addCarForm) return;

    const isEdit = mode === 'edit';
    addCarForm.dataset.mode = mode;
    addCarForm.dataset.carId = carData ? String(carData.id) : '';
    if (addCarTitle) {
        addCarTitle.textContent = isEdit ? 'تعديل السيارة' : 'إضافة سيارة جديدة';
    }
    if (addCarSubmit) {
        addCarSubmit.textContent = isEdit ? 'حفظ التغييرات' : 'حفظ';
    }
    if (addCarError) {
        addCarError.style.display = 'none';
        addCarError.textContent = '';
    }
    resetUploadProgress();
    if (isEdit && carData) {
        fillFormFromCar(carData);
    } else {
        addCarForm.reset();
    }
}

function fillFormFromCar(car) {
    const fields = {
        fieldBrand: car.brand || '',
        fieldModel: car.model || '',
        fieldYear: car.year || '',
        fieldPrice: car.price || '',
        fieldMileage: car.mileage || '',
        fieldFuel: car.fuel || '',
        fieldTransmission: car.transmission || '',
        fieldCity: car.city || '',
        fieldHorsepower: car.horsepower || '',
        fieldDoors: car.doors || '',
        fieldVignette: car.vignette || '',
        fieldDescription: car.description || '',
        fieldStatus: car.status || 'available',
        fieldInspection: car.inspection_status || 'pending',
        fieldGuarantee: car.guarantee_months || 0
    };
    Object.entries(fields).forEach(([id, value]) => {
        const el = document.getElementById(id);
        if (el) el.value = value;
    });
}

async function openEditCarModal(carId) {
    const addCarForm = document.getElementById('addCarForm');
    const addCarModal = document.getElementById('addCarModal');
    if (!addCarForm || !addCarModal) return;

    try {
        const { data, error } = await window.supabase
            .from('cars')
            .select('*')
            .eq('id', carId)
            .single();

        if (error || !data) {
            showToast(getDashboardErrorMessage(error, 'تعذر تحميل بيانات السيارة.'), 'error');
            return;
        }

        addCarForm.dataset.mode = 'edit';
        addCarForm.dataset.carId = String(data.id);
        setModalMode('edit', data);
        addCarModal.style.display = 'flex';
        document.body.style.overflow = 'hidden';
    } catch (err) {
        console.error('Open edit modal failed:', err);
        showToast(getDashboardErrorMessage(err, 'تعذر فتح نموذج تعديل السيارة.'), 'error');
    }
}

// ---------- Add Car Modal & Form Handling ----------
(function registerAddCarHandlers(){
    // Wait for DOM ready; this IIFE runs after file load but ensure elements exist
    document.addEventListener('DOMContentLoaded', () => {
        const addCarBtn = document.getElementById('addCarBtn');
        const addCarModal = document.getElementById('addCarModal');
        const addCarCancel = document.getElementById('addCarCancel');
        const addCarForm = document.getElementById('addCarForm');
        const addCarError = document.getElementById('addCarError');
        const addCarSubmit = document.getElementById('addCarSubmit');

        if (!addCarBtn || !addCarModal || !addCarForm) return;
        const yearInput = document.getElementById('fieldYear');
        if (yearInput) yearInput.max = String(new Date().getFullYear() + 1);

        function showFormError(message) {
            if (!addCarError) return;
            addCarError.textContent = message;
            addCarError.style.display = 'block';
        }

        function makeUserError(message) {
            const error = new Error(message);
            error.userMessage = message;
            return error;
        }

        const imageInputs = [
            document.getElementById('fieldMainImage'),
            document.getElementById('fieldGallery')
        ].filter(Boolean);
        imageInputs.forEach((input) => {
            input.addEventListener('change', () => {
                if (addCarError) {
                    addCarError.style.display = 'none';
                    addCarError.textContent = '';
                }
                for (const file of Array.from(input.files || [])) {
                    const validationMessage = validateImageFile(file);
                    if (validationMessage) {
                        showFormError(validationMessage);
                        return;
                    }
                }
            });
        });

        function showModal() {
            addCarModal.style.display = 'flex';
            document.body.style.overflow = 'hidden';
        }
        function hideModal() {
            addCarModal.style.display = 'none';
            document.body.style.overflow = '';
        }

        addCarBtn.addEventListener('click', (e) => {
            e.preventDefault();
            setModalMode('add');
            showModal();
        });
        addCarCancel.addEventListener('click', (e) => {
            e.preventDefault();
            addCarForm.reset();
            setModalMode('add');
            hideModal();
        });

        addCarModal.addEventListener('click', (e) => {
            if (e.target === addCarModal) {
                addCarForm.reset();
                setModalMode('add');
                hideModal();
            }
        });

        addCarForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (addCarError) { addCarError.style.display = 'none'; addCarError.textContent = ''; }

            // Prevent double submits
            if (addCarSubmit.disabled) return;
            addCarSubmit.disabled = true;
            addCarSubmit.textContent = 'جارٍ الحفظ...';

            const isEditMode = addCarForm.dataset.mode === 'edit';
            const carId = Number(addCarForm.dataset.carId || 0);

            try {
                const sessionResp = await window.supabase.auth.getSession();
                if (!sessionResp?.data?.session?.user) {
                    showToast('الرجاء تسجيل الدخول لإجراء التغييرات.', 'error');
                    setTimeout(() => window.location.replace('login.html'), 900);
                    return;
                }

                const payload = await buildCarPayloadFromForm();

                if (isEditMode) {
                    if (!carId) {
                        throw makeUserError('تعذر تحديد السيارة المراد تعديلها.');
                    }

                    const { error } = await window.supabase
                        .from('cars')
                        .update({ ...payload, updated_at: new Date().toISOString() })
                        .eq('id', carId);
                    if (error) {
                        console.error('Update error:', error);
                        throw error;
                    }
                    await fetchAndRenderCars(document.getElementById('carsTableBody'));
                    showToast('تم تحديث السيارة بنجاح.', 'success');
                } else {
                    const { error } = await window.supabase
                        .from('cars')
                        .insert([payload]);

                    if (error) {
                        console.error('Insert error:', error);
                        throw error;
                    }
                    await fetchAndRenderCars(document.getElementById('carsTableBody'));
                    showToast('تمت إضافة السيارة بنجاح.', 'success');
                }

                addCarForm.reset();
                setModalMode('add');
                hideModal();

            } catch (err) {
                console.error('Car form failed.');
                const message = err.userMessage || getDashboardErrorMessage(err, 'تعذر حفظ السيارة. حاول مرة أخرى.');
                showFormError(message);
                showToast(message, 'error');
            } finally {
                resetUploadProgress();
                addCarSubmit.disabled = false;
                addCarSubmit.textContent = isEditMode ? 'حفظ التغييرات' : 'حفظ';
            }
        });
    });

    async function buildCarPayloadFromForm() {
        const value = (id) => String(document.getElementById(id)?.value || '').trim();
        const brand = value('fieldBrand');
        const model = value('fieldModel');
        const yearRaw = value('fieldYear');
        const priceRaw = value('fieldPrice');
        const mileageRaw = value('fieldMileage');
        const fuel = value('fieldFuel');
        const transmission = value('fieldTransmission');
        const city = value('fieldCity');
        const horsepowerRaw = value('fieldHorsepower');
        const doorsRaw = value('fieldDoors');
        const vignetteRaw = value('fieldVignette');
        const description = value('fieldDescription');
        const status = value('fieldStatus');
        const inspection_status = value('fieldInspection');
        const guaranteeRaw = value('fieldGuarantee');
        const year = yearRaw ? Number(yearRaw) : NaN;
        const price = priceRaw ? Number(priceRaw) : NaN;
        const mileage = mileageRaw ? Number(mileageRaw) : null;
        const horsepower = horsepowerRaw ? Number(horsepowerRaw) : null;
        const doors = doorsRaw ? Number(doorsRaw) : null;
        const vignette = vignetteRaw ? Number(vignetteRaw) : null;
        const guarantee_months = guaranteeRaw ? Number(guaranteeRaw) : 0;
        const currentYear = new Date().getFullYear();
        const validStatuses = ['available', 'reserved', 'sold'];
        const validInspectionStatuses = ['pending', 'verified', 'rejected'];

        if (!brand || !model || !yearRaw || !priceRaw || !fuel || !transmission || !city) {
            throw makeCarUserError('يرجى ملء الحقول المطلوبة: العلامة، النموذج، السنة، الثمن، الوقود، نقل الحركة، المدينة.');
        }
        if (!Number.isInteger(year) || year < 1886 || year > currentYear + 1) {
            throw makeCarUserError(`السنة يجب أن تكون بين 1886 و${currentYear + 1}.`);
        }
        if (!Number.isFinite(price) || price < 0 || price > 100000000) {
            throw makeCarUserError('الثمن يجب أن يكون بين 0 و100,000,000 درهم.');
        }
        if (mileage !== null && (!Number.isInteger(mileage) || mileage < 0 || mileage > 2000000)) {
            throw makeCarUserError('المسافة يجب أن تكون عددًا صحيحًا بين 0 و2,000,000 كم.');
        }
        if (horsepower !== null && (!Number.isInteger(horsepower) || horsepower < 0 || horsepower > 2000)) {
            throw makeCarUserError('قوة الحصان يجب أن تكون عددًا صحيحًا بين 0 و2,000.');
        }
        if (doors !== null && (!Number.isInteger(doors) || doors < 1 || doors > 10)) {
            throw makeCarUserError('عدد الأبواب يجب أن يكون بين 1 و10.');
        }
        if (vignette !== null && (!Number.isFinite(vignette) || vignette < 0)) {
            throw makeCarUserError('قيمة التأمين يجب أن تكون رقمًا غير سالب.');
        }
        if (!Number.isInteger(guarantee_months) || guarantee_months < 0 || guarantee_months > 120) {
            throw makeCarUserError('مدة الضمان يجب أن تكون بين 0 و120 شهرًا.');
        }
        if (!validStatuses.includes(status)) {
            throw makeCarUserError('حالة السيارة غير صالحة.');
        }
        if (!validInspectionStatuses.includes(inspection_status)) {
            throw makeCarUserError('حالة الفحص غير صالحة.');
        }
        const textLimits = [
            ['العلامة', brand, 100],
            ['النموذج', model, 150],
            ['المدينة', city, 100],
            ['الوقود', fuel, 40],
            ['نقل الحركة', transmission, 40]
        ];
        const longText = textLimits.find(([, value, limit]) => value.length > limit);
        if (longText) {
            throw makeCarUserError(`${longText[0]} يتجاوز الحد المسموح (${longText[2]} حرفًا).`);
        }
        if (description && description.length > 5000) {
            throw makeCarUserError('الوصف يتجاوز الحد المسموح (5000 حرف).');
        }

        const mainInput = document.getElementById('fieldMainImage');
        const galleryInput = document.getElementById('fieldGallery');
        const mainFile = mainInput?.files?.[0] || null;
        const galleryFiles = Array.from(galleryInput?.files || []);
        const imageFiles = [mainFile, ...galleryFiles].filter(Boolean);
        for (const file of imageFiles) {
            const fileError = validateImageFile(file);
            if (fileError) throw makeCarUserError(fileError);
        }

        const form = document.getElementById('addCarForm');
        const mode = form?.dataset?.mode || 'add';
        const existingCarId = Number(form?.dataset?.carId || 0);
        let currentMainImage = null;
        let currentGallery = [];
        if (mode === 'edit' && existingCarId) {
            const { data: existingCar, error } = await window.supabase
                .from('cars')
                .select('main_image,gallery')
                .eq('id', existingCarId)
                .single();
            if (error) throw error;
            if (!existingCar) throw makeCarUserError('تعذر تحميل صور السيارة الحالية.');
            currentMainImage = existingCar.main_image || null;
            currentGallery = Array.isArray(existingCar.gallery) ? existingCar.gallery : [];
        }

        let main_image_url = currentMainImage;
        const galleryUrls = [];
        if (imageFiles.length) setUploadProgress(0, imageFiles.length);
        let uploaded = 0;
        if (mainFile) {
            main_image_url = await uploadFileToStorage(mainFile);
            uploaded += 1;
            setUploadProgress(uploaded, imageFiles.length);
        }
        for (const file of galleryFiles) {
            galleryUrls.push(await uploadFileToStorage(file));
            uploaded += 1;
            setUploadProgress(uploaded, imageFiles.length);
        }

        const payload = {
            brand,
            model,
            year,
            price,
            mileage: mileage ?? 0,
            fuel,
            transmission,
            city,
            horsepower,
            doors: doors ?? 5,
            vignette,
            description: description || null,
            main_image: main_image_url || null,
            gallery: galleryUrls.length ? galleryUrls : currentGallery,
            status,
            inspection_status,
            guarantee_months
        };

        return payload;
    }

    async function uploadFileToStorage(file) {
        if (!file) return null;

        if (!window.supabase || !window.supabase.storage) {
            throw makeCarUserError('خدمة رفع الصور غير متاحة حاليًا.');
        }

        const validationMessage = validateImageFile(file);
        if (validationMessage) throw makeCarUserError(validationMessage);

        const fileExt = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[file.type];
        const fileName = `${Date.now()}_${Math.random().toString(36).substring(2, 9)}.${fileExt}`;
        const filePath = `cars/${fileName}`;

        const { error } = await window.supabase.storage
            .from('car-images')
            .upload(filePath, file);

        if (error) {
            throw error;
        }

        const { data: publicUrlData } = window.supabase.storage
            .from('car-images')
            .getPublicUrl(filePath);

        const publicUrl = publicUrlData ? safeUrl(publicUrlData.publicUrl) : '';
        if (!publicUrl) throw makeCarUserError('تعذر إنشاء رابط آمن للصورة المرفوعة.');
        return publicUrl;
    }
})();