// Public configuration for Herban Forager.
//
// 1. Supabase (shared persistence across all visitors):
//    - Create a free project at https://supabase.com
//    - Run supabase/schema.sql in the SQL Editor
//    - Paste your Project URL and anon public key below.
//
// 2. Google Maps JavaScript API (real Map & Satellite views):
//    - Create an API key in Google Cloud Console with "Maps JavaScript API" enabled
//    - Restrict the key by HTTP referrer (e.g. https://yourdomain.com/*)
//    - Paste your API key below.
//
// 3. Default Map Center:
//    - Update DEFAULT_CENTER to your city/neighborhood (used when no plants are tagged yet).
window.HERBAN_CONFIG = {
  SUPABASE_URL: "https://tvmoribabryulgocdohn.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_BB6EEamY-y2_D1yFrtrHyQ_cMTx2-QJ",
  GOOGLE_MAPS_API_KEY: "",
  DEFAULT_CENTER: {
    lat: 39.8283,
    lng: -98.5795,
    zoom: 4,
  },
};
