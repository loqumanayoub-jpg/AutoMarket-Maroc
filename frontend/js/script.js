/* =====================================================
   AutoMarket Maroc - Main JavaScript
===================================================== */

// Ensure the shared car dataset exists before any legacy code touches it.
// The public landing page loads the live cars from Supabase on startup.
if (typeof CARS_DATA === 'undefined') {
  CARS_DATA = [];
  try { if (typeof window !== 'undefined') window.CARS_DATA = CARS_DATA; } catch (e) { /* ignore */ }
}

document.addEventListener("DOMContentLoaded", async () => {
  if (typeof window.initI18n === "function") await window.initI18n();
  if (typeof getPublicSettings === "function") await getPublicSettings();
  const t = (key) => window.t(key);

  /* ================= CONFIG ================= */

  const whatsappNumber =
    String(CONFIG.whatsapp || "")
      .replace(/\D/g, "");


  function whatsappLink(message = "") {

    const encodedMessage =
      encodeURIComponent(message);

    return `https://wa.me/${whatsappNumber}?text=${encodedMessage}`;
  }


  /* ================= GENERAL INFO ================= */

  const logoImg =
    document.getElementById("logoImg");

  const dealerName =
    document.getElementById("dealerName");

  const phoneText =
    document.getElementById("phoneText");

  const emailText =
    document.getElementById("emailText");

  const addressText =
    document.getElementById("addressText");

  const mapEmbed =
    document.getElementById("mapEmbed");

  const year =
    document.getElementById("year");

  const addressItem = document.getElementById("addressItem");
  const phoneItem = document.getElementById("phoneItem");
  const emailItem = document.getElementById("emailItem");
  const contactSection = document.getElementById("contact");
  const mapBox = document.getElementById("mapBox");

  if (logoImg) {
    const logoUrl = safeUrl(CONFIG.logoPath, true);
    if (logoUrl) {
      logoImg.src = logoUrl;
    } else {
      logoImg.removeAttribute("src");
    }
  }

  if (dealerName) {
    dealerName.textContent = CONFIG.dealerName || "AutoMarket Maroc";
  }

  const footerDealerName = document.querySelector(".footer-brand strong");
  if (footerDealerName) footerDealerName.textContent = CONFIG.dealerName || "AutoMarket Maroc";

  const phone = String(CONFIG.phone || "").trim();
  if (phoneText) {
    phoneText.textContent = phone;
    if (/^\+?[\d\s().-]+$/.test(phone)) {
      phoneText.href = `tel:${phone.replace(/[^\d+]/g, "")}`;
    } else {
      phoneText.removeAttribute("href");
    }
    if (phoneItem) phoneItem.hidden = !phone;
  }

  const email = String(CONFIG.email || "").trim();
  if (emailText) {
    emailText.textContent = email;
    if (/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(email)) {
      emailText.href = `mailto:${email}`;
    } else {
      emailText.removeAttribute("href");
    }
    if (emailItem) emailItem.hidden = !email;
  }

  const address = [CONFIG.address, CONFIG.city]
    .map((part) => String(part || "").trim())
    .filter(Boolean)
    .join(", ");
  if (addressText) {
    addressText.textContent = address;
    if (addressItem) addressItem.hidden = !address;
  }

  if (mapEmbed) {
    const configuredMapUrl = safeUrl(String(CONFIG.googleMapsUrl || ""));
    const mapUrl = configuredMapUrl || (address
      ? safeUrl(`https://www.google.com/maps?q=${encodeURIComponent(address)}&output=embed`)
      : "");
    if (mapUrl) {
      mapEmbed.src = mapUrl;
      if (mapBox) mapBox.hidden = false;
    } else {
      mapEmbed.removeAttribute("src");
      if (mapBox) mapBox.hidden = true;
    }
  }

  const configuredContact = Boolean(address || phone || email || whatsappNumber || safeUrl(String(CONFIG.googleMapsUrl || "")));
  if (contactSection) contactSection.hidden = !configuredContact;

  const autoDealerJsonLd = document.getElementById("autoDealerJsonLd");
  if (autoDealerJsonLd) {
    const dealerSchema = {
      "@context": "https://schema.org",
      "@type": "AutoDealer",
      name: CONFIG.dealerName || "AutoMarket Maroc",
      url: CONFIG.siteUrl,
      logo: new URL(CONFIG.logoPath, CONFIG.siteUrl).href,
      image: new URL(CONFIG.heroBgPath, CONFIG.siteUrl).href,
      description: document.querySelector('meta[name="description"]')?.content || "",
      areaServed: {
        "@type": "Country",
        name: "Morocco"
      }
    };
    if (phone) dealerSchema.telephone = phone;
    if (email) dealerSchema.email = email;
    if (address) {
      dealerSchema.address = {
        "@type": "PostalAddress",
        streetAddress: String(CONFIG.address || ""),
        addressLocality: String(CONFIG.city || ""),
        addressCountry: "MA"
      };
    }
    dealerSchema.sameAs = [CONFIG.facebook, CONFIG.instagram]
      .map((url) => safeUrl(url))
      .filter(Boolean);
    autoDealerJsonLd.textContent = JSON.stringify(dealerSchema);
  }
  if (year) {
    year.textContent =
      new Date().getFullYear();
  }


  /* ================= WHATSAPP ================= */

  const whatsappElements = [

    document.getElementById("whatsappHeader"),

    document.getElementById("heroWhatsapp"),

    document.getElementById("contactWhatsapp"),

    document.getElementById("footerWhatsapp"),

    document.getElementById("floatingWhatsapp")

  ];


  whatsappElements.forEach(element => {

    if (!element) return;

    const link = whatsappNumber
      ? safeUrl(whatsappLink(t("contact_whatsapp_message")))
      : "";
    if (link) {
      element.href = link;
      element.hidden = false;
    } else {
      element.removeAttribute("href");
      element.hidden = true;
    }

  });


  /* ================= SOCIAL ================= */

  const facebook =
    document.getElementById("facebookLink");

  const instagram =
    document.getElementById("instagramLink");
  const footerSocialGroup = document.getElementById("footerSocialGroup");


  if (facebook) {
    const link = safeUrl(CONFIG.facebook);
    if (link) {
      facebook.href = link;
      facebook.hidden = false;
    } else {
      facebook.removeAttribute("href");
      facebook.hidden = true;
    }
  }

  if (instagram) {
    const link = safeUrl(CONFIG.instagram);
    if (link) {
      instagram.href = link;
      instagram.hidden = false;
    } else {
      instagram.removeAttribute("href");
      instagram.hidden = true;
    }
    if (footerSocialGroup) {
      footerSocialGroup.hidden = !(
        safeUrl(CONFIG.facebook)
        || safeUrl(CONFIG.instagram)
        || whatsappNumber
      );
    }
  }


  /* ================= MOBILE MENU ================= */

  const menuButton =
    document.getElementById("mobileMenuBtn");

  const mainNav =
    document.getElementById("mainNav");


  if (menuButton && mainNav) {

    menuButton.addEventListener(
      "click",
      () => {

        mainNav.classList.toggle("open");

      }
    );


    mainNav.querySelectorAll("a")
      .forEach(link => {

        link.addEventListener(
          "click",
          () => {

            mainNav.classList.remove("open");

          }
        );

      });

  }


  /* ================= FILTER ELEMENTS ================= */

  const carsGrid =
    document.getElementById("carsGrid");

  const brandFilter =
    document.getElementById("brandFilter");

  const fuelFilter =
    document.getElementById("fuelFilter");

  const transFilter =
    document.getElementById("transFilter");

  const cityFilter =
    document.getElementById("cityFilter");

  const priceFilter =
    document.getElementById("priceFilter");

  const searchForm =
    document.getElementById("searchForm");

  const resetBtn =
    document.getElementById("resetBtn");

  const resultsCount =
    document.getElementById("resultsCount");

  const loadMoreButton =
    document.getElementById("loadMoreCars");

  const carsPerPage = 12;
  let filteredCars = [];
  let visibleCarsCount = 0;


  /* ================= FORMATTERS ================= */

  function formatPrice(price) {

    return new Intl.NumberFormat(
      document.documentElement.lang === "ar" ? "ar-MA" : "fr-MA"
    ).format(price) + " MAD";

  }


  function formatMileage(km) {

    return new Intl.NumberFormat(
      document.documentElement.lang === "ar" ? "ar-MA" : "fr-MA"
    ).format(km) + " km";

  }


  /* ================= FILTER OPTIONS ================= */

  function populateFilters() {

    const brands =
      [...new Set(
        CARS_DATA.map(car => car.brand)
      )].sort();


    const cities =
      [...new Set(
        CARS_DATA.map(car => car.city)
      )].sort();


    brands.forEach(brand => {

      const option =
        document.createElement("option");

      option.value = brand;
      option.textContent = brand;

      brandFilter.appendChild(option);

    });


    cities.forEach(city => {

      const option =
        document.createElement("option");

      option.value = city;
      option.textContent = city;

      cityFilter.appendChild(option);

    });

  }


  /* ================= FILTER ================= */

  function getFilteredCars() {

    const brand =
      brandFilter.value;

    const fuel =
      fuelFilter.value;

    const transmission =
      transFilter.value;

    const city =
      cityFilter.value;

    const maxPrice =
      Number(priceFilter.value) || Infinity;


    return CARS_DATA.filter(car => {

      if (
        brand &&
        car.brand !== brand
      ) {
        return false;
      }


      if (
        fuel &&
        car.fuel !== fuel
      ) {
        return false;
      }


      if (
        transmission &&
        car.transmission !== transmission
      ) {
        return false;
      }


      if (
        city &&
        car.city !== city
      ) {
        return false;
      }


      if (
        car.price > maxPrice
      ) {
        return false;
      }


      return true;

    });

  }


  /* ================= RENDER CARS ================= */

  function renderCars(cars, append = false) {

    if (!append) {
      filteredCars = cars;
      visibleCarsCount = 0;
      carsGrid.innerHTML = "";
    }


    if (resultsCount) {

      resultsCount.textContent =
        (filteredCars.length === 1 ? t("results_one") : t("results_many"))
          .replace("{count}", String(filteredCars.length));

    }


    if (!filteredCars.length) {

      carsGrid.innerHTML = `

        <div class="empty-state">

          <h3>${escapeHtml(t("cars_empty_title"))}</h3>

          <p>
            ${escapeHtml(t("cars_empty_description"))}
          </p>

        </div>

      `;

      if (loadMoreButton) loadMoreButton.hidden = true;
      return;

    }

    const carsToRender = filteredCars.slice(
      visibleCarsCount,
      visibleCarsCount + carsPerPage,
    );

    carsToRender.forEach(car => {

      const card =
        document.createElement("article");

      card.className = "card";

      const brand = car.brand || "Véhicule";
      const model = car.model || "";
      const year = car.year || "—";
      const city = car.city || t("details_city_unknown");
      const fuelLabels = {
        Diesel: t("fuel_diesel"),
        Essence: t("fuel_petrol"),
        Hybride: t("fuel_hybrid")
      };
      const transmissionLabels = {
        Manuelle: t("transmission_manual"),
        Automatique: t("transmission_automatic")
      };
      const fuel = fuelLabels[car.fuel] || car.fuel || t("fuel_unknown");
      const transmission = transmissionLabels[car.transmission] || car.transmission || t("transmission_unknown");
      const mileage = car.mileage == null ? t("mileage_unknown") : formatMileage(car.mileage);
      const inspectionLabels = {
        pending: t("inspection_pending"),
        verified: t("inspection_verified"),
        rejected: t("inspection_rejected")
      };
      const inspectionValue = car.inspectionStatus ?? car.inspection_status;
      const inspection = inspectionLabels[inspectionValue] || t("inspection_unknown");
      const guaranteeMonths = car.guaranteeStatus ?? car.guarantee_months;
      const guarantee = guaranteeMonths === null || guaranteeMonths === undefined || guaranteeMonths === ""
        ? t("warranty_unknown")
        : Number(guaranteeMonths) > 0
          ? t("warranty_months").replace("{count}", String(guaranteeMonths))
          : Number(guaranteeMonths) === 0
            ? t("warranty_none")
            : t("warranty_unknown");
      const title = `${brand}${model ? ` ${model}` : ""}`;
      const rawCarId = String(car.id ?? "");
      const detailsUrl = /^\d+$/.test(rawCarId)
        ? safeUrl(`car-details.html?id=${encodeURIComponent(rawCarId)}`)
        : "";


      const badgeClass =
        ["new", "featured", "sold", "reserved"].includes(car.badge)
          ? car.badge
          : "new";


      card.innerHTML = `

        <div class="card-image">

          <img
            src="${escapeHtml(safeUrl(resolvePublicImageUrl(car.main_image, 'images/placeholder.svg'), true) || 'images/placeholder.svg')}"
            alt="${escapeHtml(title)}"
            loading="lazy"
            decoding="async"
            width="800"
            height="600"
            onerror="this.onerror=null;this.src='images/placeholder.svg'"
          >

          <div class="card-badges">

            <span class="badge ${badgeClass}">
              ${escapeHtml(car.badgeText || t("car_badge"))}
            </span>

            <span class="badge">
              ✓ ${escapeHtml(inspection)}
            </span>

          </div>

        </div>


        <div class="card-content">

          <div class="card-title-row">

            <div>

              <h3 class="card-title">
                ${escapeHtml(title)}
              </h3>

              <span class="card-year">
                ${escapeHtml(String(year))}
              </span>

            </div>

            <div class="price">
              ${escapeHtml(formatPrice(car.price || 0))}
            </div>

          </div>


          <div class="card-location">
            📍 ${escapeHtml(city)}
          </div>


          <div class="card-specs">

            <div class="spec">
              ⛽ ${escapeHtml(fuel)}
            </div>

            <div class="spec">
              ⚙️ ${escapeHtml(transmission)}
            </div>

            <div class="spec">
              🛣️ ${escapeHtml(mileage)}
            </div>

            <div class="spec">
              🛡️ ${escapeHtml(guarantee)}
            </div>

          </div>


          <div class="card-actions">

            <a
              href="${escapeHtml(detailsUrl)}"
              class="btn btn-primary"
            >
              ${escapeHtml(t("details_link"))}
            </a>

            <a
              href="${escapeHtml(safeUrl(whatsappLink(
                t("car_whatsapp_message")
                  .replace("{title}", title)
                  .replace("{year}", String(year))
              )))}"
              target="_blank"
              rel="noopener"
              class="btn btn-whatsapp"
            >
              ${escapeHtml(t("details_whatsapp"))}
            </a>

          </div>

        </div>

      `;


      carsGrid.appendChild(card);

    });

    visibleCarsCount += carsToRender.length;
    if (loadMoreButton) {
      loadMoreButton.hidden = visibleCarsCount >= filteredCars.length;
    }

  }


  /* ================= SEARCH ================= */

  function applyFilters() {

    const filtered =
      getFilteredCars();

    renderCars(filtered);

  }

  if (loadMoreButton) {
    loadMoreButton.addEventListener("click", () => renderCars(filteredCars, true));
  }


  if (searchForm) {

    searchForm.addEventListener(
      "submit",
      event => {

        event.preventDefault();

        applyFilters();

        document
          .getElementById("cars")
          ?.scrollIntoView({
            behavior: "smooth"
          });

      }
    );

  }


  [
    brandFilter,
    fuelFilter,
    transFilter,
    cityFilter
  ].forEach(select => {

    select.addEventListener(
      "change",
      applyFilters
    );

  });


  if (priceFilter) {

    priceFilter.addEventListener(
      "input",
      applyFilters
    );

  }


  if (resetBtn) {

    resetBtn.addEventListener(
      "click",
      () => {

        brandFilter.value = "";
        fuelFilter.value = "";
        transFilter.value = "";
        cityFilter.value = "";
        priceFilter.value = "";

        renderCars(CARS_DATA);

      }
    );

  }


  /* ================= INITIALIZE ================= */

  async function loadCarsData() {
    try {
      const cars = typeof ensureCarsData === 'function'
        ? await ensureCarsData()
        : await getCarsFromSupabase();

      CARS_DATA = Array.isArray(cars) ? cars : [];
      if (typeof window !== 'undefined') window.CARS_DATA = CARS_DATA;

      populateFilters();
      renderCars(CARS_DATA);
    } catch (error) {
      console.error('Unable to load cars data:', error);
      CARS_DATA = [];
      if (typeof window !== 'undefined') window.CARS_DATA = CARS_DATA;
      populateFilters();
      renderCars(CARS_DATA);
    }
  }

  await loadCarsData();


  /* ================= STATS COUNTERS ================= */

  const statElements =
    document.querySelectorAll(
      ".stat-item strong[data-target]"
    );


  function animateCounter(element) {

    const target =
      Number(
        element.dataset.target
      );

    const duration = 1200;

    const startTime =
      performance.now();


    function update(currentTime) {

      const progress =
        Math.min(
          (currentTime - startTime) /
          duration,
          1
        );


      const value =
        Math.floor(
          progress * target
        );


      const hasPercent =
        element.textContent.includes("%");


      element.textContent =
        hasPercent
          ? `${value}%`
          : value;


      if (progress < 1) {

        requestAnimationFrame(update);

      }

    }


    requestAnimationFrame(update);

  }


  if (statElements.length) {

    const observer =
      new IntersectionObserver(
        entries => {

          entries.forEach(entry => {

            if (
              entry.isIntersecting &&
              !entry.target.dataset.animated
            ) {

              entry.target.dataset.animated =
                "true";

              animateCounter(
                entry.target
              );

            }

          });

        },
        {
          threshold: .5
        }
      );


    statElements.forEach(
      element =>
        observer.observe(element)
    );

  }


  /* ================= SELL WIZARD ================= */

  const sellForm =
    document.getElementById("sellForm");

  const sellConsent = document.getElementById("sellConsent");
  const sellConsentError = document.getElementById("sellConsentError");
  if (sellConsent && sellConsentError) {
    sellConsent.addEventListener("invalid", () => {
      sellConsentError.hidden = false;
      sellConsent.setAttribute("aria-invalid", "true");
    });
    sellConsent.addEventListener("change", () => {
      sellConsentError.hidden = sellConsent.checked;
      sellConsent.setAttribute("aria-invalid", String(!sellConsent.checked));
    });
  }

  const steps =
    document.querySelectorAll(
      ".wizard-step"
    );

  let currentStep = 1;


  function showStep(stepNumber) {

    currentStep = stepNumber;


    steps.forEach(step => {

      step.classList.toggle(
        "active",
        Number(step.dataset.step) === stepNumber
      );

    });

  }


  document
    .querySelectorAll(".next-step")
    .forEach(button => {

      button.addEventListener(
        "click",
        () => {

          const current =
            document.querySelector(
              `.wizard-step[data-step="${currentStep}"]`
            );


          const requiredInputs =
            current.querySelectorAll(
              "input[required], select[required]"
            );


          let valid = true;


          requiredInputs.forEach(input => {

            if (!input.checkValidity()) {

              input.reportValidity();

              valid = false;

            }

          });


          if (!valid) return;


          if (currentStep < 3) {

            showStep(
              currentStep + 1
            );

          }

        }
      );

    });


  document
    .querySelectorAll(".prev-step")
    .forEach(button => {

      button.addEventListener(
        "click",
        () => {

          if (currentStep > 1) {

            showStep(
              currentStep - 1
            );

          }

        }
      );

    });


  /* ================= IMAGE PREVIEW ================= */

  const imageInput =
    document.getElementById("sellImages");

  const imagePreview =
    document.getElementById("imagePreview");


  if (
    imageInput &&
    imagePreview
  ) {

    imageInput.addEventListener(
      "change",
      () => {

        imagePreview.innerHTML = "";


        [...imageInput.files]
          .slice(0, 8)
          .forEach(file => {

            if (!file.type.startsWith("image/")) {
              return;
            }


            const reader =
              new FileReader();


            reader.onload = event => {

              const img =
                document.createElement("img");

              const imageUrl = safeUrl(String(event.target.result || ""), true);
              if (!imageUrl) return;
              img.src = imageUrl;

              img.alt =
                "Aperçu de la voiture";

              imagePreview.appendChild(img);

            };


            reader.readAsDataURL(file);

          });

      }
    );

  }


  /* ================= SELL FORM → WHATSAPP ================= */

  if (sellForm) {

    sellForm.addEventListener(
      "submit",
      event => {

        event.preventDefault();

        if (sellConsent && !sellConsent.checked) {
          if (sellConsentError) sellConsentError.hidden = false;
          sellConsent.setAttribute("aria-invalid", "true");
          sellConsent.focus();
          return;
        }
        if (sellConsentError) sellConsentError.hidden = true;


        const formData =
          new FormData(sellForm);

        const sellerName = String(formData.get("sellerName") || "").trim();
        const sellerPhone = String(formData.get("sellerPhone") || "").trim();
        const sellerDescription = String(formData.get("sellDescription") || "").trim();

        if (!sellerName || !sellerPhone || sellerName.length > 120 || sellerPhone.length > 40 || sellerDescription.length > 2000) {
          window.alert(t("sell_validation"));
          return;
        }

        if (!whatsappNumber) {
          window.alert(t("contact_unavailable"));
          return;
        }

        const message = [
          t("sell_whatsapp_intro"),
          `${t("sell_message_name")}\n${formData.get("sellerName")}`,
          `${t("sell_message_phone")}\n${formData.get("sellerPhone")}`,
          `${t("sell_message_brand")}\n${formData.get("sellBrand")}`,
          `${t("sell_message_model")}\n${formData.get("sellModel")}`,
          `${t("sell_message_year")}\n${formData.get("sellYear")}`,
          `${t("sell_message_price")}\n${formData.get("sellPrice")} MAD`,
          `${t("sell_message_fuel")}\n${formData.get("sellFuel")}`,
          `${t("sell_message_transmission")}\n${formData.get("sellTransmission")}`,
          `${t("sell_message_mileage")}\n${formData.get("sellMileage")} km`,
          `${t("sell_message_city")}\n${formData.get("sellCity")}`,
          `${t("sell_message_description")}\n${formData.get("sellDescription")}`
        ].join("\n\n");


        // Save submission through the server-side message endpoint.
        try {
          (async () => {
            const payload = {
              name: formData.get("sellerName"),
              phone: formData.get("sellerPhone"),
              subject: "Vehicle sale inquiry",
              message
            };

            try {
              const res = await fetch(`${CONFIG.supabaseUrl}/functions/v1/submit-message`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  apikey: CONFIG.supabaseAnonKey,
                  Authorization: `Bearer ${CONFIG.supabaseAnonKey}`
                },
                body: JSON.stringify(payload)
              });

              if (!res.ok) {
                console.error('Failed to save sell submission to Supabase', res.status, await res.text());
              } else {
                console.log('Sell submission saved to Supabase');
              }
            } catch (err) {
              console.error('Error saving sell submission to Supabase', err);
            }
          })();
        } catch (err) {
          console.error('Error preparing sell submission', err);
        }

        window.open(
          whatsappLink(message),
          "_blank"
        );

      }
    );

  }

  const contactForm = document.getElementById("contactForm");
  const contactConsent = document.getElementById("contactConsent");
  const contactConsentError = document.getElementById("contactConsentError");
  const contactFormStatus = document.getElementById("contactFormStatus");

  if (contactForm && contactConsent && contactConsentError) {
    contactConsent.addEventListener("invalid", () => {
      contactConsentError.hidden = false;
      contactConsent.setAttribute("aria-invalid", "true");
    });
    contactConsent.addEventListener("change", () => {
      contactConsentError.hidden = contactConsent.checked;
      contactConsent.setAttribute("aria-invalid", String(!contactConsent.checked));
    });

    contactForm.addEventListener("submit", async event => {
      event.preventDefault();
      if (!contactConsent.checked) {
        contactConsentError.hidden = false;
        contactConsent.setAttribute("aria-invalid", "true");
        contactConsent.focus();
        return;
      }

      contactConsentError.hidden = true;
      contactConsent.setAttribute("aria-invalid", "false");
      const submitButton = contactForm.querySelector('button[type="submit"]');
      const formData = new FormData(contactForm);
      if (submitButton) submitButton.disabled = true;
      if (contactFormStatus) contactFormStatus.textContent = t("contact_sending");

      try {
        const response = await fetch(`${CONFIG.supabaseUrl}/functions/v1/submit-message`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: CONFIG.supabaseAnonKey,
            Authorization: `Bearer ${CONFIG.supabaseAnonKey}`
          },
          body: JSON.stringify({
            name: formData.get("name"),
            phone: formData.get("phone"),
            email: formData.get("email"),
            subject: t("contact_form_subject"),
            message: formData.get("message")
          })
        });

        if (!response.ok) {
          throw new Error(`Contact message request failed (${response.status}).`);
        }

        if (contactFormStatus) contactFormStatus.textContent = t("contact_submit_success");
        contactForm.reset();
        contactConsent.setAttribute("aria-invalid", "false");
      } catch (error) {
        console.error("Could not submit contact message:", error);
        if (contactFormStatus) contactFormStatus.textContent = t("contact_submit_error");
      } finally {
        if (submitButton) submitButton.disabled = false;
      }
    });
  }

});