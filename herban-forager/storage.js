// Shared persistence adapter for Herban Forager.
// Automatically uses:
// 1. Supabase (when config.js has SUPABASE_URL & SUPABASE_ANON_KEY)
// 2. Local Node JSON API (when running via `node server.js`)
// 3. Browser localStorage fallback (when opened directly via file://)
(function (global) {
  const { INITIAL_PLANTS } = global.HerbanData;
  const STORAGE_KEY = "herban_forager_plants_v1";

  function formatRelativeTime(isoString) {
    if (!isoString) return "Recently";
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return String(isoString);
    const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
    if (diffSec < 60) return "Just now";
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    const days = Math.floor(diffSec / 86400);
    if (days === 1) return "Yesterday";
    if (days < 14) return `${days} days ago`;
    return date.toLocaleDateString();
  }

  function mapRowToPlant(row) {
    const isHomeowner = row.access_type === "homeowner_shared";
    return {
      id: row.id,
      plantType: row.plant_type,
      title: row.title,
      scientificName: row.scientific_name || "",
      category: row.category || "herb",
      accessType: row.access_type || "public_row",
      status: row.status || "abundant",
      lat: Number(row.lat),
      lng: Number(row.lng),
      addressHint: row.address_hint,
      description: row.description || "",
      harvestTips: row.harvest_tips || "",
      ownerInfo: isHomeowner
        ? {
            name: row.owner_name || "Neighborhood Host",
            rule: row.owner_rule || "Please harvest respectfully.",
          }
        : null,
      season: row.season || "Seasonal",
      verifiedCount: Number(row.verified_count || 1),
      lastVerified: formatRelativeTime(row.last_verified_at || row.created_at),
      addedBy: row.added_by || "Community Forager",
    };
  }

  function mapPlantToInsertRow(plant) {
    return {
      plant_type: plant.plantType,
      title: plant.title,
      scientific_name: plant.scientificName || "",
      category: plant.category,
      access_type: plant.accessType,
      status: plant.status,
      lat: plant.lat,
      lng: plant.lng,
      address_hint: plant.addressHint,
      description: plant.description || "",
      harvest_tips: plant.harvestTips || "",
      owner_name: plant.ownerInfo ? plant.ownerInfo.name || "" : "",
      owner_rule: plant.ownerInfo ? plant.ownerInfo.rule || "" : "",
      season: plant.season || "Seasonal",
      verified_count: 1,
      added_by: plant.addedBy || "Community Forager",
      is_approved: true,
    };
  }

  function getSupabaseConfig() {
    const cfg = global.HERBAN_CONFIG || {};
    const url = String(cfg.SUPABASE_URL || "").trim().replace(/\/+$/, "");
    const key = String(cfg.SUPABASE_ANON_KEY || "").trim();
    if (url && key) {
      return { url, key };
    }
    return null;
  }

  async function checkLocalApiAvailable() {
    if (global.location.protocol === "file:") return false;
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      return res.ok;
    } catch (_) {
      return false;
    }
  }

  function loadLocalStoragePlants() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (_) {
      // ignore
    }
    return INITIAL_PLANTS.map((p) => ({ ...p }));
  }

  function saveLocalStoragePlants(plants) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(plants));
    } catch (_) {
      // ignore
    }
  }

  class HerbanStorageAdapter {
    constructor() {
      this.mode = "browser"; // 'supabase' | 'local-api' | 'browser'
      this.supabase = getSupabaseConfig();
    }

    async init() {
      if (this.supabase) {
        this.mode = "supabase";
        return this.mode;
      }
      if (await checkLocalApiAvailable()) {
        this.mode = "local-api";
        return this.mode;
      }
      this.mode = "browser";
      return this.mode;
    }

    getModeLabel() {
      if (this.mode === "supabase") return "Live Shared DB";
      if (this.mode === "local-api") return "Local Shared Server";
      return "Browser Demo Only";
    }

    isShared() {
      return this.mode === "supabase" || this.mode === "local-api";
    }

    _supabaseHeaders(extra = {}) {
      return {
        apikey: this.supabase.key,
        Authorization: `Bearer ${this.supabase.key}`,
        "Content-Type": "application/json",
        ...extra,
      };
    }

    async getPlants() {
      if (this.mode === "supabase") {
        const endpoint = `${this.supabase.url}/rest/v1/plants?select=*&is_approved=eq.true&order=created_at.desc`;
        const res = await fetch(endpoint, {
          headers: this._supabaseHeaders(),
          cache: "no-store",
        });
        if (!res.ok) {
          throw new Error(`Database load failed (${res.status})`);
        }
        const rows = await res.json();
        return rows.map(mapRowToPlant);
      }

      if (this.mode === "local-api") {
        const res = await fetch("/api/plants", { cache: "no-store" });
        if (!res.ok) throw new Error(`Local API load failed (${res.status})`);
        return await res.json();
      }

      return loadLocalStoragePlants();
    }

    async createPlant(plantInput) {
      if (this.mode === "supabase") {
        const endpoint = `${this.supabase.url}/rest/v1/plants`;
        const payload = mapPlantToInsertRow(plantInput);
        const res = await fetch(endpoint, {
          method: "POST",
          headers: this._supabaseHeaders({ Prefer: "return=representation" }),
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          const text = await res.text();
          throw new Error(`Could not save plant tag (${res.status}): ${text}`);
        }
        const rows = await res.json();
        return mapRowToPlant(rows[0]);
      }

      if (this.mode === "local-api") {
        const res = await fetch("/api/plants", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(plantInput),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || `Could not save plant tag (${res.status})`);
        }
        return await res.json();
      }

      const plants = loadLocalStoragePlants();
      const created = {
        ...plantInput,
        id: `hf-${Date.now()}`,
        verifiedCount: 1,
        lastVerified: "Just now",
      };
      plants.unshift(created);
      saveLocalStoragePlants(plants);
      return created;
    }

    async verifyPlant(id) {
      if (this.mode === "supabase") {
        const endpoint = `${this.supabase.url}/rest/v1/rpc/verify_plant_spot`;
        const res = await fetch(endpoint, {
          method: "POST",
          headers: this._supabaseHeaders(),
          body: JSON.stringify({ target_plant_id: id }),
        });
        if (!res.ok) {
          throw new Error(`Verification failed (${res.status})`);
        }
        const row = await res.json();
        return mapRowToPlant(row);
      }

      if (this.mode === "local-api") {
        const res = await fetch(`/api/plants/${encodeURIComponent(id)}/verify`, {
          method: "POST",
        });
        if (!res.ok) throw new Error(`Verification failed (${res.status})`);
        return await res.json();
      }

      const plants = loadLocalStoragePlants();
      const target = plants.find((p) => p.id === id);
      if (target) {
        target.verifiedCount += 1;
        target.lastVerified = "Just now";
        target.status = "abundant";
        saveLocalStoragePlants(plants);
      }
      return target;
    }
  }

  global.HerbanStorage = new HerbanStorageAdapter();
})(window);
