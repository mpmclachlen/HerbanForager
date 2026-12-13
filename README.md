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

### 2. Configure Supabase (User Accounts & Global Plant Tags)
1. Create a free project at [supabase.com](https://supabase.com).
2. Run `supabase/schema.sql` in the Supabase **SQL Editor**. This sets up `public.profiles`, `public.plants`, Row Level Security policies, and owner controls (`Pause`/`Delete`). It is safe to re-run on an existing database without losing tagged plants.
   *(If you previously ran sample seed data and want to clear it, run `truncate table public.plants;` in the SQL Editor.)*
3. In **Authentication → URL Configuration**, set **Site URL** to `https://yourdomain.com` and add `https://yourdomain.com/**` (and `https://www.yourdomain.com/**`) to **Redirect URLs** so account confirmation emails redirect back to your site.
4. Copy your **Project URL** and **`anon` `public` key** into `config.js`.

### 3. Deploy to GitHub Pages (Node.js 24 Native Workflow)
1. Upload the project files—including `package.json` and `.github/workflows/deploy.yml`—to the root of your public GitHub repository (`main` branch).
2. In GitHub, open **Settings → Pages → Build and deployment** and set **Source** to **`GitHub Actions`** (instead of `Deploy from a branch`). This replaces GitHub's legacy Node 20 Pages build with the Node.js 24 workflow in `.github/workflows/deploy.yml`.

## Running Locally

```bash
node server.js
```

Then open `http://127.0.0.1:4173`.
