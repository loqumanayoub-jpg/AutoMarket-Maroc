document.addEventListener('DOMContentLoaded', async () => {
  if (typeof window.initI18n === 'function') await window.initI18n();
  if (typeof window.getPublicSettings === 'function') await window.getPublicSettings();
  const t = (key) => window.t(key);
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
      makeElement('h1', '', t('details_not_found')),
      makeElement('p', '', t('details_not_found_description')),
    );
    const returnLink = makeElement('a', 'btn btn-primary', t('details_return'));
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
  const brand = text(car.brand, t('details_not_found'));
  const model = text(car.model);
  const title = `${brand}${model ? ` ${model}` : ''}`;
  const year = text(car.year, t('details_year_unknown'));
  const city = text(car.city, t('details_city_unknown'));
  const description = text(car.description, t('details_description_unknown'));
  const statusLabels = {
    available: t('status_available'),
    sold: t('status_sold'),
    reserved: t('status_reserved')
  };
  const status = statusLabels[text(car.status)] || t('status_unknown');
  const inspectionLabels = {
    pending: t('inspection_pending'),
    verified: t('inspection_verified'),
    rejected: t('inspection_rejected')
  };
  const inspectionValue = text(car.inspectionStatus ?? car.inspection_status);
  const inspection = inspectionLabels[inspectionValue] || text(inspectionValue, t('inspection_unknown'));
  const guaranteeMonths = car.guaranteeStatus ?? car.guarantee_months;
  const guarantee = guaranteeMonths === null || guaranteeMonths === undefined || guaranteeMonths === ''
    ? t('warranty_unknown')
    : Number(guaranteeMonths) > 0
      ? t('warranty_months').replace('{count}', String(guaranteeMonths))
      : Number(guaranteeMonths) === 0
        ? t('warranty_none')
        : t('warranty_unknown');

  const fullTitle = `${title} | AutoMarket Maroc`;
  const metaDescription = description === t('details_description_unknown')
    ? `${title} ${year} - Voiture d'occasion au Maroc.`
    : description.replace(/\s+/g, ' ').slice(0, 160);
  const canonicalUrl = new URL(
    `/car-details.html?id=${encodeURIComponent(carId)}`,
    pageConfig.siteUrl || window.location.origin
  ).href;
  const defaultOgImageUrl = new URL(
    '/images/og/og-default.jpg',
    pageConfig.siteUrl || window.location.origin
  ).href;
  const socialImageMaxBytes = 300_000;
  const imageCandidate = uniqueGallery.length && safeUrl(resolvedGallery[0], true)
    ? new URL(safeUrl(resolvedGallery[0], true), window.location.origin).href
    : '';
  let imageUrl = defaultOgImageUrl;
  const titleElement = document.querySelector('head title');
  if (titleElement) titleElement.textContent = fullTitle;
  document.querySelector('link[rel="canonical"]')?.setAttribute('href', canonicalUrl);
  document.querySelector('meta[name="description"]')?.setAttribute('content', metaDescription);
  document.querySelector('meta[property="og:title"]')?.setAttribute('content', fullTitle);
  document.querySelector('meta[name="twitter:title"]')?.setAttribute('content', fullTitle);
  document.querySelector('meta[property="og:description"]')?.setAttribute('content', metaDescription);
  document.querySelector('meta[name="twitter:description"]')?.setAttribute('content', metaDescription);
  document.querySelector('meta[property="og:url"]')?.setAttribute('content', canonicalUrl);
  document.querySelector('meta[property="og:image"]')?.setAttribute('content', imageUrl);
  document.querySelector('meta[name="twitter:image"]')?.setAttribute('content', imageUrl);
  const vehicleJsonLd = document.getElementById('vehicleJsonLd');
  if (vehicleJsonLd) {
    vehicleJsonLd.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'Vehicle',
      name: title,
      image: imageUrl,
      brand: { '@type': 'Brand', name: brand },
      model,
      vehicleModelDate: String(car.year || ''),
      mileageFromOdometer: car.mileage == null ? undefined : {
        '@type': 'QuantitativeValue',
        value: Number(car.mileage),
        unitCode: 'KMT'
      },
      fuelType: text(car.fuel),
      vehicleTransmission: text(car.transmission),
      offers: {
        '@type': 'Offer',
        url: canonicalUrl,
        price: price.toString(),
        priceCurrency: 'MAD',
        availability: 'https://schema.org/InStock',
        itemCondition: 'https://schema.org/UsedCondition'
      }
    });
  }

  if (imageCandidate) {
    fetch(imageCandidate, { method: 'HEAD' })
      .then((response) => {
        const contentLength = response.headers.get('content-length');
        const imageSize = contentLength ? Number(contentLength) : NaN;
        if (!response.ok || !Number.isSafeInteger(imageSize) || imageSize <= 0) {
          console.warn('Could not determine vehicle image size; using the default social image.');
          return;
        }
        if (imageSize >= socialImageMaxBytes) return;

        imageUrl = imageCandidate;
        document.querySelector('meta[property="og:image"]')?.setAttribute('content', imageUrl);
        document.querySelector('meta[name="twitter:image"]')?.setAttribute('content', imageUrl);
        if (vehicleJsonLd) {
          const structuredData = JSON.parse(vehicleJsonLd.textContent);
          structuredData.image = imageUrl;
          vehicleJsonLd.textContent = JSON.stringify(structuredData);
        }
      })
      .catch((error) => {
        console.warn('Could not determine vehicle image size; using the default social image.', error);
      });
  }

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
    const locale = document.documentElement.lang === 'ar' ? 'ar-MA' : 'fr-MA';
    return `${new Intl.NumberFormat(locale).format(Number(value) || 0)} MAD`;
  }

  function formatMileage(value) {
    const locale = document.documentElement.lang === 'ar' ? 'ar-MA' : 'fr-MA';
    return `${new Intl.NumberFormat(locale).format(Number(value) || 0)} km`;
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
  previousButton.setAttribute('aria-label', t('image_previous'));
  const thumbnails = makeElement('div', 'thumbnails');
  const nextButton = makeElement('button', 'gallery-btn', '→');
  nextButton.type = 'button';
  nextButton.setAttribute('data-role', 'next-image');
  nextButton.setAttribute('aria-label', t('image_next'));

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
    [t('label_brand'), brand],
    [t('year'), year],
    [t('label_fuel'), ({
      Diesel: t('fuel_diesel'),
      Essence: t('fuel_petrol'),
      Hybride: t('fuel_hybrid')
    })[car.fuel] || text(car.fuel, t('fuel_unknown'))],
    [t('label_transmission'), ({
      Manuelle: t('transmission_manual'),
      Automatique: t('transmission_automatic')
    })[car.transmission] || text(car.transmission, t('transmission_unknown'))],
    [t('mileage'), car.mileage == null ? t('mileage_unknown') : formatMileage(car.mileage)],
    [t('label_city'), city],
    [t('warranty_label'), guarantee],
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
  const detailsWhatsApp = makeElement('a', 'btn btn-whatsapp', t('details_whatsapp'));
  detailsWhatsApp.id = 'detailsWhatsApp';
  detailsWhatsApp.hidden = !whatsappNumber;
  detailsWhatsApp.target = '_blank';
  detailsWhatsApp.rel = 'noopener';
  const callLink = makeElement('a', 'btn btn-primary', t('call'));
  const callHref = buildPhoneHref(pageConfig.phone);
  if (callHref) callLink.href = callHref;
  else {
    callLink.removeAttribute('href');
    callLink.hidden = true;
  }
  actions.append(detailsWhatsApp, callLink);
  actions.hidden = !whatsappNumber && !callHref;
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
    if (whatsappNumber) {
      detailsWhatsApp.href = whatsappLink(t('car_whatsapp_message')
        .replace('{title}', title)
        .replace('{year}', year));
    }
  }

  const headerWhatsApp = document.getElementById('whatsappHeader');
  if (headerWhatsApp) {
    if (whatsappNumber) {
      headerWhatsApp.href = whatsappLink(t('contact_whatsapp_message'));
      headerWhatsApp.hidden = false;
    } else {
      headerWhatsApp.removeAttribute('href');
      headerWhatsApp.hidden = true;
    }
  }
  const phoneAnchor = document.getElementById('phoneLink');
  if (phoneAnchor) {
    const phoneHref = buildPhoneHref(pageConfig.phone);
    if (phoneHref) {
      phoneAnchor.href = phoneHref;
      phoneAnchor.hidden = false;
    } else {
      phoneAnchor.removeAttribute('href');
      phoneAnchor.hidden = true;
    }
  }

  const headerContact = document.querySelector('.contact-sm');
  if (headerContact) {
    headerContact.hidden = !whatsappNumber && !buildPhoneHref(pageConfig.phone);
  }

  const dealerName = document.getElementById('dealerName');
  if (dealerName) dealerName.textContent = pageConfig.dealerName || 'AutoMarket Maroc';
});