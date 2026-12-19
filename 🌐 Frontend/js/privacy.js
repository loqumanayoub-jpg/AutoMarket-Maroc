document.addEventListener("DOMContentLoaded", async () => {
  if (typeof window.initI18n === "function") await window.initI18n();
  const settings = typeof window.getPublicSettings === "function"
    ? await window.getPublicSettings()
    : null;
  const t = (key) => window.t(key);
  const values = {
    privacyDealerHeader: settings ? CONFIG.dealerName : "",
    privacyDealerFooter: settings ? CONFIG.dealerName : "",
    privacyDealerName: settings ? CONFIG.dealerName : "",
    privacyAddress: settings
      ? [CONFIG.address, CONFIG.city].map((part) => String(part || "").trim()).filter(Boolean).join(", ")
      : "",
    privacyEmail: settings ? String(CONFIG.email || "").trim() : "",
    privacyPhone: settings ? String(CONFIG.phone || "").trim() : ""
  };

  Object.entries(values).forEach(([id, value]) => {
    const element = document.getElementById(id);
    if (element) element.textContent = value || t("privacy_not_provided");
  });
});
