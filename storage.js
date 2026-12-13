// Shared persistence & user account adapter for Herban Forager.
// Automatically uses:
// 1. Supabase Auth + PostgreSQL (when config.js has SUPABASE_URL & SUPABASE_ANON_KEY)
// 2. Local Node JSON API (when running via `node server.js`)
// 3. Browser localStorage fallback (when opened directly via file://)
(function (global) {
  const { INITIAL_PLANTS } = global.HerbanData;
  const STORAGE_KEY = "herban_forager_plants_v2";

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
      userId: row.user_id || null,
      isPaused: Boolean(row.is_paused),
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

  function mapPlantToInsertRow(plant, userId) {
    return {
      user_id: userId || null,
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
      is_paused: false,
    };
  }

  function getSupabaseConfig() {
    const cfg = global.HERBAN_CONFIG || {};
    let url = String(cfg.SUPABASE_URL || "").trim().replace(/\/+$/, "");
    if (url && !/^https?:\/\//i.test(url)) {
      url = `https://${url}`;
    }
    const key = String(
      cfg.SUPABASE_ANON_KEY || cfg.SUPABASE_PUBLISHABLE_KEY || cfg.SUPABASE_KEY || ""
    ).trim();
    if (url && key) {
      return { url, key };
    }
    return null;
  }

  function loadScriptWithTimeout(src, timeoutMs = 5000) {
    return new Promise((resolve) => {
      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(ok);
      };
      const timer = setTimeout(() => done(false), timeoutMs);
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.onload = () => done(Boolean(global.supabase && global.supabase.createClient));
      script.onerror = () => done(false);
      document.head.appendChild(script);
    });
  }

  async function loadSupabaseSdk() {
    if (global.supabase && typeof global.supabase.createClient === "function") {
      return true;
    }
    const primary = await loadScriptWithTimeout(
      "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js",
      5000
    );
    if (primary) return true;
    return await loadScriptWithTimeout(
      "https://unpkg.com/@supabase/supabase-js@2/dist/umd/supabase.js",
      5000
    );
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
        if (Array.isArray(parsed)) return parsed;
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

  function formatUser(user) {
    if (!user) return null;
    const meta = user.user_metadata || {};
    const displayName =
      String(meta.display_name || "").trim() ||
      String(user.email || "Forager").split("@")[0];
    return {
      id: user.id,
      email: user.email || "",
      displayName,
    };
  }

  class HerbanStorageAdapter {
    constructor() {
      this.supabase = getSupabaseConfig();
      this.mode = this.supabase ? "supabase" : "browser"; // 'supabase' | 'local-api' | 'browser'
      this.client = null;
      this.currentUser = null;
      this.authListeners = [];
    }

    async init() {
      this.supabase = getSupabaseConfig();
      if (this.supabase) {
        this.mode = "supabase";
        const sdkLoaded = await loadSupabaseSdk();
        if (sdkLoaded) {
          try {
            this.client = global.supabase.createClient(
              this.supabase.url,
              this.supabase.key
            );
            this.client.auth.onAuthStateChange((_event, session) => {
              this.currentUser = formatUser(session ? session.user : null);
              this.authListeners.forEach((cb) => cb(this.currentUser));
            });
            const { data } = await this.client.auth.getSession();
            this.currentUser = formatUser(data && data.session ? data.session.user : null);
          } catch (err) {
            console.warn("Supabase auth init error:", err);
          }
        }
        return this.mode;
      }
      if (await checkLocalApiAvailable()) {
        this.mode = "local-api";
        return this.mode;
      }
      this.mode = "browser";
      return this.mode;
    }

    getConfigHint() {
      const cfg = global.HERBAN_CONFIG;
      if (!cfg) return "config.js did not load (check that config.js is in your repo root).";
      const hasUrl = Boolean(String(cfg.SUPABASE_URL || "").trim());
      const hasKey = Boolean(
        String(
          cfg.SUPABASE_ANON_KEY || cfg.SUPABASE_PUBLISHABLE_KEY || cfg.SUPABASE_KEY || ""
        ).trim()
      );
      if (!hasUrl && !hasKey) {
        return "SUPABASE_URL and SUPABASE_ANON_KEY are blank in config.js.";
      }
      if (!hasUrl) return "SUPABASE_URL is blank in config.js.";
      if (!hasKey) return "SUPABASE_ANON_KEY is blank in config.js.";
      return "";
    }

    supportsAuth() {
      return this.mode === "supabase";
    }

    hasAuthClient() {
      return this.mode === "supabase" && Boolean(this.client);
    }

    getCurrentUser() {
      return this.currentUser;
    }

    onAuthChange(cb) {
      this.authListeners.push(cb);
    }

    getModeLabel() {
      if (this.mode === "supabase") return "Live Global DB";
      if (this.mode === "local-api") return "Local Shared Server";
      return "Browser Demo Only";
    }

    isShared() {
      return this.mode === "supabase" || this.mode === "local-api";
    }

    // ---------- Auth Methods (Supabase) ----------
    async signUp({ email, password, displayName }) {
      if (!this.client) throw new Error("Supabase Auth is not connected.");
      const { data, error } = await this.client.auth.signUp({
        email,
        password,
        options: {
          data: { display_name: displayName },
          emailRedirectTo: global.location.origin + global.location.pathname,
        },
      });
      if (error) throw new Error(error.message);
      this.currentUser = formatUser(data.session ? data.session.user : null);
      return {
        user: formatUser(data.user),
        needsEmailConfirmation: !data.session,
      };
    }

    async signIn({ email, password }) {
      if (!this.client) throw new Error("Supabase Auth is not connected.");
      const { data, error } = await this.client.auth.signInWithPassword({
        email,
        password,
      });
      if (error) throw new Error(error.message);
      this.currentUser = formatUser(data.user);
      return { user: this.currentUser };
    }

    async signOut() {
      if (!this.client) return;
      await this.client.auth.signOut();
      this.currentUser = null;
    }

    // ---------- Plant CRUD ----------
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
        if (this.client) {
          const { data, error } = await this.client
            .from("plants")
            .select("*")
            .eq("is_approved", true)
            .order("created_at", { ascending: false });
          if (error) throw new Error(`Database load failed: ${error.message}`);
          return (data || []).map(mapRowToPlant);
        }

        const endpoint = `${this.supabase.url}/rest/v1/plants?select=*&is_approved=eq.true&order=created_at.desc`;
        const res = await fetch(endpoint, {
          headers: this._supabaseHeaders(),
          cache: "no-store",
        });
        if (!res.ok) throw new Error(`Database load failed (${res.status})`);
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
        if (!this.client) throw new Error("Supabase client unavailable.");
        if (!this.currentUser) {
          throw new Error("Please sign in to publish a plant tag.");
        }
        const payload = mapPlantToInsertRow(plantInput, this.currentUser.id);
        const { data, error } = await this.client
          .from("plants")
          .insert(payload)
          .select()
          .single();
        if (error) throw new Error(`Could not save plant tag: ${error.message}`);
        return mapRowToPlant(data);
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
        userId: null,
        isPaused: false,
        verifiedCount: 1,
        lastVerified: "Just now",
      };
      plants.unshift(created);
      saveLocalStoragePlants(plants);
      return created;
    }

    async togglePausePlant(id, nextPaused) {
      if (this.mode === "supabase" && this.client) {
        const { data, error } = await this.client
          .from("plants")
          .update({ is_paused: Boolean(nextPaused) })
          .eq("id", id)
          .select()
          .single();
        if (error) throw new Error(`Could not update spot: ${error.message}`);
        return mapRowToPlant(data);
      }
      throw new Error("Pause/Resume requires a signed-in Supabase account.");
    }

    async deletePlant(id) {
      if (this.mode === "supabase" && this.client) {
        const { error } = await this.client.from("plants").delete().eq("id", id);
        if (error) throw new Error(`Could not delete spot: ${error.message}`);
        return true;
      }
      throw new Error("Delete requires a signed-in Supabase account.");
    }

    async verifyPlant(id) {
      if (this.mode === "supabase") {
        if (this.client) {
          const { data, error } = await this.client.rpc("verify_plant_spot", {
            target_plant_id: id,
          });
          if (error) throw new Error(`Verification failed: ${error.message}`);
          return mapRowToPlant(data);
        }

        const endpoint = `${this.supabase.url}/rest/v1/rpc/verify_plant_spot`;
        const res = await fetch(endpoint, {
          method: "POST",
          headers: this._supabaseHeaders(),
          body: JSON.stringify({ target_plant_id: id }),
        });
        if (!res.ok) throw new Error(`Verification failed (${res.status})`);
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
