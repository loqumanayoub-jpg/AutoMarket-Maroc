document.addEventListener('DOMContentLoaded', async () => {
  const container = document.getElementById('carDetails');
  if (!container) {
    return;
  }

  const fallbackImage = 'images/placeholder.svg';
  const text = (value, fallback = '') => {
    if (value === null || value === undefined) return fallback;
    const normalized = String(value).trim();
    return normalized || fallback;
  };
  const makeElement = (tag, className, value) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (value !== undefined) element.textContent = value;
    return element;
  };
  const setSafeImage = (image, source) => {
    image.src = safeUrl(source, true) || fallbackImage;
    image.addEventListener('error', () => {
      if (image.src.endsWith(fallbackImage)) return;
      image.src = safeUrl(fallbackImage, true);
    }, { once: true });
  };

  const rawCarId = new URLSearchParams(location.search).get('id') || '';
  const carId = /^\d+$/.test(rawCarId) ? rawCarId : '';
  const car = carId ? await getCarDetailsFromSupabase(carId) : null;

  if (!car) {
    const notFound = makeElement('div', 'details-not-found');
    notFound.append(
      makeElement('h1', '', 'Véhicule introuvable'),
      makeElement('p', '', "Cette voiture n'existe pas ou n'est plus disponible."),
    );
    const returnLink = makeElement('a', 'btn btn-primary', 'Retour aux voitures');
    returnLink.href = safeUrl('/#cars');
    notFound.append(returnLink);
    container.replaceChildren(notFound);
    return;
  }

  const rawGallery = Array.isArray(car.gallery) && car.gallery.length
    ? car.gallery
    : [car.main_image];
  // remove falsy entries and duplicates, keep main_image first when available
  const uniqueGallery = Array.from(new Set(rawGallery.filter(Boolean)));
  if (car.main_image) {
    const mainIdx = uniqueGallery.indexOf(car.main_image);
    if (mainIdx > -1) uniqueGallery.splice(mainIdx, 1);
    uniqueGallery.unshift(car.main_image);
  }
  const resolvedGallery = (uniqueGallery.length ? uniqueGallery : [null])
    .map((image) => resolvePublicImageUrl(image, fallbackImage));
  const price = Number(car.price) || 0;
  const pageConfig = typeof CONFIG !== 'undefined' ? CONFIG : (window.CONFIG || {});
  const whatsappNumber = String(pageConfig.whatsapp || '').replace(/\D/g, '');
  const brand = text(car.brand, 'Véhicule');
  const model = text(car.model);
  const title = `${brand}${model ? ` ${model}` : ''}`;
  const year = text(car.year, 'Année non précisée');
  const city = text(car.city, 'Ville non précisée');
  const description = text(car.description, 'Aucune description disponible.');
  const statusLabels = { available: 'Disponible', sold: 'Vendue', reserved: 'Réservée' };
  const status = statusLabels[text(car.status)] || 'État à confirmer';
  const inspectionLabels = { pending: 'Inspection en attente', verified: 'Inspecté', rejected: 'Inspection refusée' };
  const inspectionValue = text(car.inspectionStatus ?? car.inspection_status);
  const inspection = inspectionLabels[inspectionValue] || text(inspectionValue, 'Inspection non renseignée');
  const guaranteeMonths = car.guaranteeStatus ?? car.guarantee_months;
  const guarantee = guaranteeMonths === null || guaranteeMonths === undefined || guaranteeMonths === ''
    ? 'Garantie non renseignée'
    : Number(guaranteeMonths) > 0
      ? `${guaranteeMonths} mois`
      : Number(guaranteeMonths) === 0
        ? 'Sans garantie'
        : 'Garantie non renseignée';

  function whatsappLink(message) {
    return safeUrl(`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`);
  }

  function buildPhoneHref(value) {
    const phone = String(value || '');
    return /^\+?[\d\s().-]+$/.test(phone)
      ? `tel:${phone.replace(/[^\d+]/g, '')}`
      : '';
  }

  function formatPrice(value) {
    return `${new Intl.NumberFormat('fr-MA').format(Number(value) || 0)} MAD`;
  }

  function formatMileage(value) {
    return `${new Intl.NumberFormat('fr-MA').format(Number(value) || 0)} km`;
  }

  const article = makeElement('article', 'car-detail-layout');
  const gallery = makeElement('div', 'details-gallery');
  const mainImage = makeElement('img', 'main-image');
  mainImage.alt = title;
  mainImage.loading = 'lazy';
  mainImage.decoding = 'async';
  mainImage.width = 1200;
  mainImage.height = 900;
  setSafeImage(mainImage, resolvedGallery[0]);

  const galleryControls = makeElement('div', 'gallery-controls');
  const previousButton = makeElement('button', 'gallery-btn', '←');
  previousButton.type = 'button';
  previousButton.setAttribute('data-role', 'prev-image');
  previousButton.setAttribute('aria-label', 'Image précédente');
  const thumbnails = makeElement('div', 'thumbnails');
  const nextButton = makeElement('button', 'gallery-btn', '→');
  nextButton.type = 'button';
  nextButton.setAttribute('data-role', 'next-image');
  nextButton.setAttribute('aria-label', 'Image suivante');

  resolvedGallery.forEach((image, index) => {
    const thumbnail = makeElement('img', `thumbnail${index === 0 ? ' active' : ''}`);
    thumbnail.alt = `${title} photo ${index + 1}`;
    thumbnail.loading = 'lazy';
    thumbnail.decoding = 'async';
    thumbnail.width = 160;
    thumbnail.height = 120;
    thumbnail.dataset.index = String(index);
    setSafeImage(thumbnail, image);
    thumbnails.append(thumbnail);
  });
  galleryControls.append(previousButton, thumbnails, nextButton);
  gallery.append(mainImage, galleryControls);

  const info = makeElement('div', 'details-info');
  const badges = makeElement('div', 'details-badges');
  badges.append(
    makeElement('span', 'badge', status),
    makeElement('span', 'badge', `✓ ${inspection}`),
  );
  info.append(badges, makeElement('h1', '', title));
  info.append(makeElement('span', 'details-year', `${year} · ${city}`));
  info.append(makeElement('div', 'details-price', formatPrice(price)));
  info.append(makeElement('p', 'details-description', description));

  const specifications = [
    ['Marque', brand],
    ['Année', year],
    ['Carburant', text(car.fuel, 'Non précisé')],
    ['Boîte', text(car.transmission, 'Non précisée')],
    ['Kilométrage', car.mileage == null ? 'Non précisé' : formatMileage(car.mileage)],
    ['Ville', city],
    ['Garantie', guarantee],
  ];
  const table = makeElement('table', 'spec-table');
  const tableBody = makeElement('tbody');
  specifications.forEach(([label, value]) => {
    const row = makeElement('tr');
    row.append(makeElement('td', '', label), makeElement('td', '', value));
    tableBody.append(row);
  });
  table.append(tableBody);

  const actions = makeElement('div', 'details-actions');
  const detailsWhatsApp = makeElement('a', 'btn btn-whatsapp', '💬 WhatsApp');
  detailsWhatsApp.id = 'detailsWhatsApp';
  detailsWhatsApp.target = '_blank';
  detailsWhatsApp.rel = 'noopener';
  const callLink = makeElement('a', 'btn btn-primary', '📞 Appeler');
  const callHref = buildPhoneHref(pageConfig.phone);
  if (callHref) callLink.href = callHref;
  else callLink.removeAttribute('href');
  actions.append(detailsWhatsApp, callLink);
  info.append(table, actions);
  article.append(gallery, info);
  container.replaceChildren(article);

  const galleryImage = container.querySelector('.main-image');
  const thumbnailElements = Array.from(container.querySelectorAll('.thumbnail'));
  let currentImage = 0;

  function setImage(index) {
    if (!resolvedGallery.length) {
      return;
    }
    currentImage = (index + resolvedGallery.length) % resolvedGallery.length;
    if (galleryImage) {
      setSafeImage(galleryImage, resolvedGallery[currentImage]);
    }
    thumbnailElements.forEach((thumb, thumbIndex) => {
      thumb.classList.toggle('active', thumbIndex === currentImage);
    });
  }

  container.querySelector('[data-role="prev-image"]').addEventListener('click', () => setImage(currentImage - 1));
  container.querySelector('[data-role="next-image"]').addEventListener('click', () => setImage(currentImage + 1));
  thumbnailElements.forEach((thumb) => {
    thumb.addEventListener('click', () => {
      setImage(Number(thumb.dataset.index));
    });
  });

  if (detailsWhatsApp) {
    detailsWhatsApp.href = whatsappLink(`Bonjour AutoMarket Maroc, je suis intéressé par la ${title} ${year} affichée à ${formatPrice(price)}.`);
  }

  const headerWhatsApp = document.getElementById('whatsappHeader');
  if (headerWhatsApp) {
    headerWhatsApp.href = whatsappLink('Bonjour AutoMarket Maroc, je souhaite avoir plus d’informations.');
  }
  const phoneAnchor = document.getElementById('phoneLink');
  if (phoneAnchor) {
    const phoneHref = buildPhoneHref(pageConfig.phone);
    if (phoneHref) phoneAnchor.href = phoneHref;
    else phoneAnchor.removeAttribute('href');
  }
});