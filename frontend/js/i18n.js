(function () {
  const supportedLanguages = ['fr', 'ar'];
  const storageKey = 'automarket:language';
  const dictionaries = {};
  let language = 'fr';

  async function loadDictionary(nextLanguage) {
    if (!dictionaries[nextLanguage]) {
      const response = await fetch(`js/i18n/${nextLanguage}.json`);
      if (!response.ok) {
        throw new Error(`Could not load ${nextLanguage} translations (${response.status}).`);
      }
      dictionaries[nextLanguage] = await response.json();
    }
    return dictionaries[nextLanguage];
  }

  function applyTranslations(dictionary) {
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    document.querySelectorAll('[data-i18n]').forEach((element) => {
      const translation = dictionary[element.dataset.i18n];
      if (typeof translation === 'string') element.textContent = translation;
    });

    document.querySelectorAll('[data-language]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.language === language));
    });
  }

  async function setLanguage(nextLanguage) {
    if (!supportedLanguages.includes(nextLanguage)) return;

    const changed = nextLanguage !== language;
    const dictionary = await loadDictionary(nextLanguage);
    language = nextLanguage;
    try {
      localStorage.setItem(storageKey, language);
    } catch (error) {
      console.warn('Could not persist the language preference:', error);
    }
    applyTranslations(dictionary);

    if (changed) window.location.reload();
  }

  async function initialize() {
    try {
      const storedLanguage = localStorage.getItem(storageKey);
      if (supportedLanguages.includes(storedLanguage)) language = storedLanguage;
    } catch (error) {
      console.warn('Could not read the language preference:', error);
    }

    try {
      const dictionary = await loadDictionary(language);
      applyTranslations(dictionary);
    } catch (error) {
      console.error('Could not initialize public frontend translations:', error);
    }
  }

  document.querySelectorAll('[data-language]').forEach((button) => {
    button.addEventListener('click', () => {
      setLanguage(button.dataset.language).catch((error) => {
        console.error('Could not change the public frontend language:', error);
      });
    });
  });

  window.t = (key) => dictionaries[language]?.[key] || key;
  window.initI18n = initialize;
})();
