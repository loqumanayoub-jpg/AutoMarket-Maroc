document.addEventListener('DOMContentLoaded', () => {
  const rtlToggle = document.getElementById('rtlToggle');
  const compactToggle = document.getElementById('compactToggle');
  const themeOptions = document.querySelectorAll('.theme-option');
  const contactForm = document.getElementById('contactSettingsForm');
  const contactState = document.getElementById('contactSettingsState');
  const saveContactSettings = document.getElementById('saveContactSettings');
  const contactFields = {
    phone: 'settingPhone',
    whatsapp: 'settingWhatsapp',
    email: 'settingEmail',
    address: 'settingAddress',
    city: 'settingCity',
    facebook: 'settingFacebook',
    instagram: 'settingInstagram',
    google_maps_url: 'settingMapsUrl'
  };
  const validationFields = {
    phone: 'رقم الهاتف',
    whatsapp: 'رقم واتساب',
    email: 'البريد الإلكتروني',
    facebook: 'رابط Facebook',
    instagram: 'رابط Instagram',
    google_maps_url: 'رابط Google Maps'
  };
  let settingsId = null;

  function readStorage(key, fallback = '') {
    try {
      return localStorage.getItem(key) ?? fallback;
    } catch (error) {
      console.warn('Dashboard preference storage is unavailable.');
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (error) {
      console.warn('Dashboard preference could not be saved locally.');
      return false;
    }
    return true;
  }

  function readPreferences() {
    try {
      const saved = JSON.parse(readStorage('admin:prefs', '{}'));
      return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
    } catch (error) {
      console.warn('Saved dashboard preferences are invalid.');
      return {};
    }
  }

  const prefs = readPreferences();

  function applyPrefs() {
    const isRtl = Boolean(prefs.rtl);
    document.documentElement.setAttribute('dir', isRtl ? 'rtl' : 'ltr');
    document.documentElement.lang = readStorage('admin:lang', 'ar');
    document.body.classList.toggle('rtl', isRtl);
    document.body.classList.toggle('ltr', !isRtl);
    document.body.style.direction = isRtl ? 'rtl' : 'ltr';
    document.body.classList.toggle('compact-tables', Boolean(prefs.compact));

    if (rtlToggle) rtlToggle.checked = isRtl;
    if (compactToggle) compactToggle.checked = Boolean(prefs.compact);
  }

  function applyTheme(theme) {
    const safeTheme = theme === 'dark' ? 'dark' : 'light';
    document.body.classList.toggle('light-mode', safeTheme === 'light');
    document.body.classList.toggle('dark-mode', safeTheme === 'dark');
    writeStorage('admin:theme', safeTheme);
    themeOptions.forEach((button) => {
      const active = button.dataset.theme === safeTheme;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function savePrefs() {
    writeStorage('admin:prefs', JSON.stringify(prefs));
  }

  function setContactState(message, type = '') {
    if (!contactState) return;
    contactState.textContent = message;
    contactState.classList.toggle('is-error', type === 'error');
    contactState.classList.toggle('is-success', type === 'success');
  }

  function setFieldError(name, message = '') {
    const input = document.getElementById(contactFields[name]);
    const error = document.getElementById(`${contactFields[name]}Error`);
    if (error) error.textContent = message;
    if (input) input.setAttribute('aria-invalid', String(Boolean(message)));
  }

  function trimmedContactValues() {
    return Object.fromEntries(
      Object.entries(contactFields).map(([name, id]) => [
        name,
        String(document.getElementById(id)?.value || '').trim()
      ])
    );
  }

  function validateContactValues(values) {
    let valid = true;
    Object.keys(validationFields).forEach((name) => setFieldError(name));

    ['phone', 'whatsapp'].forEach((name) => {
      const value = values[name];
      if (!value) return;
      const allowed = /^\+[\d\s().-]+$/.test(value);
      const international = value.replace(/[\s().-]/g, '');
      if (!allowed || !/^\+[1-9]\d{7,14}$/.test(international)) {
        setFieldError(name, 'استخدم الصيغة الدولية، مثال: +212612345678.');
        valid = false;
      }
    });

    if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
      setFieldError('email', 'أدخل بريدًا إلكترونيًا صالحًا.');
      valid = false;
    }

    ['facebook', 'instagram', 'google_maps_url'].forEach((name) => {
      const value = values[name];
      if (!value) return;
      const safe = typeof safeUrl === 'function' ? safeUrl(value) : '';
      if (!/^https:\/\//i.test(value) || !safe) {
        setFieldError(name, 'أدخل رابط HTTPS صالحًا وآمنًا.');
        valid = false;
        return;
      }
      values[name] = safe;
    });

    return valid;
  }

  async function loadContactSettings() {
    if (!contactForm || !contactState || !saveContactSettings) return;
    saveContactSettings.disabled = true;
    setContactState('جارٍ تحميل إعدادات التواصل...');

    try {
      if (!window.supabase || typeof window.supabase.from !== 'function') {
        throw new Error('Supabase client unavailable');
      }

      const { data, error } = await window.supabase
        .from('settings')
        .select('id, phone, whatsapp, email, address, city, facebook, instagram, google_maps_url')
        .order('id', { ascending: true })
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      if (!data) {
        setContactState('لا يوجد سجل إعدادات للموقع. اطلب من المسؤول تهيئته.', 'error');
        return;
      }

      settingsId = data.id;
      Object.entries(contactFields).forEach(([name, id]) => {
        const input = document.getElementById(id);
        if (input) input.value = String(data[name] ?? '').trim();
      });
      saveContactSettings.disabled = false;
      setContactState('تم تحميل إعدادات التواصل.');
    } catch (error) {
      console.error('Unable to load public contact settings.');
      setContactState(
        getDashboardErrorMessage(error, 'تعذر تحميل إعدادات التواصل. حاول مرة أخرى.'),
        'error'
      );
    }
  }

  async function saveContactSettingsForm(event) {
    event.preventDefault();
    const values = trimmedContactValues();
    if (!validateContactValues(values)) {
      setContactState('يرجى تصحيح الحقول المحددة قبل الحفظ.', 'error');
      return;
    }
    if (!settingsId) {
      setContactState('لا يمكن الحفظ قبل تحميل سجل الإعدادات.', 'error');
      return;
    }

    saveContactSettings.disabled = true;
    setContactState('جارٍ حفظ إعدادات التواصل...');
    try {
      const { data, error } = await window.supabase
        .from('settings')
        .update(values)
        .eq('id', settingsId)
        .select('id')
        .maybeSingle();

      if (error) throw error;
      if (!data) throw new Error('Settings update did not affect a row');

      Object.entries(contactFields).forEach(([name, id]) => {
        const input = document.getElementById(id);
        if (input) input.value = values[name];
      });
      setContactState('تم حفظ إعدادات التواصل بنجاح.', 'success');
    } catch (error) {
      console.error('Unable to save public contact settings.');
      setContactState(
        getDashboardErrorMessage(error, 'تعذر حفظ إعدادات التواصل. تحقق من القيم وحاول مرة أخرى.'),
        'error'
      );
    } finally {
      saveContactSettings.disabled = false;
    }
  }

  applyPrefs();
  applyTheme(readStorage('admin:theme', 'light'));
  themeOptions.forEach((button) => {
    button.addEventListener('click', () => applyTheme(button.dataset.theme));
  });

  const langSelect = document.querySelector('.mini-select');
  if (langSelect) {
    const languageCodes = { 'العربية': 'ar', 'Français': 'fr', 'English': 'en' };
    const currentLang = readStorage('admin:lang', 'ar');
    for (let index = 0; index < langSelect.options.length; index += 1) {
      if (languageCodes[langSelect.options[index].text] === currentLang) {
        langSelect.selectedIndex = index;
        break;
      }
    }
    langSelect.addEventListener('change', (event) => {
      const code = languageCodes[event.target.value] || 'ar';
      writeStorage('admin:lang', code);
      document.dispatchEvent(new CustomEvent('admin:lang:changed', { detail: { lang: code } }));
    });
  }

  if (rtlToggle) {
    rtlToggle.addEventListener('change', (event) => {
      prefs.rtl = Boolean(event.target.checked);
      applyPrefs();
      savePrefs();
      document.dispatchEvent(new CustomEvent('admin:lang:changed', {
        detail: { lang: readStorage('admin:lang', 'ar') }
      }));
    });
  }

  if (compactToggle) {
    compactToggle.addEventListener('change', (event) => {
      prefs.compact = Boolean(event.target.checked);
      applyPrefs();
      savePrefs();
    });
  }

  if (contactForm) {
    contactForm.addEventListener('submit', saveContactSettingsForm);
    Object.keys(validationFields).forEach((name) => {
      document.getElementById(contactFields[name])?.addEventListener('input', () => setFieldError(name));
    });
    loadContactSettings();
  }
});
