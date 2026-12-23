const CONFIG = {
  dealerName: "AutoMarket Maroc",
  phone: "",
  whatsapp: "",
  email: "",
  address: "",
  city: "",
  facebook: "",
  instagram: "",
  googleMapsUrl: "",
  supabaseUrl: "https://kdnwyemjbryypyfugkia.supabase.co",
  supabaseAnonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imtkbnd5ZW1qYnJ5eXB5ZnVna2lhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODcyMjg4NjEsImV4cCI6MjEwMjgwNDg2MX0.s98Fv7HOePzcsqH-vxqHY1BDd6IGNpgspf1mg9ICdSg",
  siteUrl: "https://automarket-maroc.vercel.app",
  logoPath: "images/logo/logo-small.png",
  heroBgPath: "images/hero/hero.jpg"
};

if (typeof window !== "undefined") {
  window.CONFIG = CONFIG;
  window.SUPABASE_URL = CONFIG.supabaseUrl;
  window.SUPABASE_ANON_KEY = CONFIG.supabaseAnonKey;
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = CONFIG;
}
