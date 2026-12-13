# Herban Forager

**Herban Forager** is an interactive community map web app for discovering and tagging edible herbs, fruit trees, berry bushes, and edible flowers growing in **public rights-of-way** (sidewalk strips, greenways, park borders) or **explicitly shared by homeowners**.

## Key Features

- **Shared Persistence Ready**:
  - **Live Cloud Mode (Supabase)**: Paste your free Supabase URL & anon key in `config.js` and run `supabase/schema.sql` so every tagged plant and check-in is persisted in PostgreSQL and visible to all visitors.
  - **Local Shared Server Mode (`node server.js`)**: Automatically persists tags and check-ins in `local-plants.json` via `/api/plants` so changes are shared across browser tabs/windows locally.
  - **Browser Fallback**: Still works if `index.html` is opened directly (`localStorage`).
- **Clear Ownership & Access Distinction**:
  - **Public Right-of-Way** (sage-green markers) — sidewalk strips, alleys, park borders, and municipal easements.
  - **Homeowner Shared** (terracotta markers) — private yards, porches, and overhanging fences shared by neighbors, complete with steward names and harvesting guidelines.
- **Easy Herb & Plant Filtering**:
  - Instant search, one-click plant chips (such as `Rosemary`, `Fig`, `Mint`, `Blackberry`), access-type toggles, category pills, and a `Ready & Abundant` filter.
- **Dual Interactive Map + Geolocation**:
  - **Street Map (Leaflet + OpenStreetMap/CARTO)** when online, with a **Jump to My Location (`◎`)** button so users anywhere can navigate to their neighborhood and tag plants.
  - **Neighborhood Sketch Map** — offline-ready interactive SVG map with public right-of-way corridors.

## Quick Setup for Free Live Hosting (Visible to All Users)

1. **Create a Free Database on Supabase**
   - Sign up at [supabase.com](https://supabase.com) and create a new project.
   - Open the **SQL Editor** and run `supabase/schema.sql` (creates the `plants` table, input validation constraints, Row Level Security policies, and the `verify_plant_spot` check-in function).
   - *(Optional)* Run `supabase/seed.sql` if you want the 16 sample Portland spots; skip it if you prefer a fresh map for your own city.
2. **Connect Your Website**
   - In Supabase **Project Settings → API**, copy your **Project URL** and **`anon` `public` key** into `config.js`.
3. **Deploy to Free Static Hosting**
   - Upload the `herban-forager` folder to **Cloudflare Pages**, **Netlify**, or **GitHub Pages** and attach your custom domain.
   - *(You don't need `server.js` or `local-plants.json` on static hosts—Supabase handles all persistence directly.)*

## Running & Testing Locally

```bash
node server.js
```

Then open `http://127.0.0.1:4173`. Tags you publish are saved to `local-plants.json` and immediately appear in any other browser tab or window.
