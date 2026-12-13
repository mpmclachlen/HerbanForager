# Herban Forager

**Herban Forager** is an interactive community map web app for discovering and tagging edible herbs, fruit trees, berry bushes, and edible flowers growing in **public rights-of-way** (sidewalk strips, greenways, park borders) or **explicitly shared by homeowners**.

## Features

- **Zero Placeholder Data**: Starts completely clean—only real community-tagged plants are displayed.
- **Free Map & Satellite Views + City/Street Jump Search**: Works for free out of the box with Leaflet (OpenStreetMap `Map` + Esri `Satellite` imagery) and OpenStreetMap Photon/Nominatim city/street search—zero API keys or credit cards required. Optionally supports Google Maps JS API if `GOOGLE_MAPS_API_KEY` is provided in `config.js`.
- **Shared Persistence (Supabase)**: Tagged locations and `"Still Abundant"` check-ins save to PostgreSQL and appear for all visitors.
- **Clear Ownership & Access Distinction**: Separates **Public Right-of-Way** spots from **Homeowner Shared** gardens (with steward names and sharing rules).
- **Herb & Plant Filtering**: Search by plant or street, filter by access type, category, availability, or specific plant chips (e.g. `Rosemary`, `Fig`, `Mint`).

## Setup

### 1. Configure Google Maps API (Real Map & Satellite Views)
1. Open [Google Cloud Console](https://console.cloud.google.com/) and create or select a project.
2. Enable **Maps JavaScript API** under **APIs & Services → Library**.
3. Go to **APIs & Services → Credentials → Create Credentials → API key**.
4. **Restrict the key** (recommended for public websites):
   - **Application restrictions:** `Websites (HTTP referrers)` → add `https://yourdomain.com/*` and `https://www.yourdomain.com/*` (plus `http://127.0.0.1:4173/*` if testing locally).
   - **API restrictions:** `Restrict key` → select **Maps JavaScript API**.
5. Paste the key into `GOOGLE_MAPS_API_KEY` inside `config.js`, and optionally set `DEFAULT_CENTER` to your city/neighborhood.

### 2. Configure Supabase (Shared Multi-User Database)
1. Create a free project at [supabase.com](https://supabase.com).
2. Run `supabase/schema.sql` in the Supabase **SQL Editor**.
   *(If you previously ran sample seed data and want to clear it, run `truncate table public.plants;` in the SQL Editor.)*
3. Copy your **Project URL** and **`anon` `public` key** into `config.js`.

### 3. Deploy to GitHub Pages
Upload all files (`index.html`, `styles.css`, `config.js`, `data.js`, `storage.js`, `map-engine.js`, `app.js`) to the root of your public GitHub repository so GitHub Pages serves your custom domain directly.

## Running Locally

```bash
node server.js
```

Then open `http://127.0.0.1:4173`.
