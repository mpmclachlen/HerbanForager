// Application state, filtering, tagging workflow, and UI rendering for Herban Forager
(function () {
  const {
    CATEGORIES,
    ACCESS_TYPES,
    HARVEST_STATUSES,
    PLANT_SUGGESTIONS,
    INITIAL_PLANTS,
  } = window.HerbanData;
  const storage = window.HerbanStorage;

  const DEFAULT_RADIUS_MILES = 10;

  const state = {
    plants: INITIAL_PLANTS.map((p) => ({ ...p })),
    filters: {
      search: "",
      access: "all",
      category: "all",
      plantType: "all",
      readyOnly: false,
      mySpots: false,
      radiusMiles: DEFAULT_RADIUS_MILES,
    },
    userLocation: null,
    locationUnavailable: false,
    selectedId: null,
    isTagging: false,
    pickedCoords: null,
    userMovedMap: false,
    autoLocated: false,
    isSubmitting: false,
    currentUser: null,
    authMode: "signin",
    pendingTagAfterAuth: false,
  };

  // DOM References
  const els = {
    searchInput: document.getElementById("searchInput"),
    clearSearchBtn: document.getElementById("clearSearchBtn"),
    resetFiltersBtn: document.getElementById("resetFiltersBtn"),
    resultsCount: document.getElementById("resultsCount"),
    syncBadge: document.getElementById("syncBadge"),
    refreshSpotsBtn: document.getElementById("refreshSpotsBtn"),
    mobileCount: document.getElementById("mobileCount"),
    distanceHint: document.getElementById("distanceHint"),
    herbChips: document.getElementById("herbChips"),
    plantList: document.getElementById("plantList"),
    readyOnlyToggle: document.getElementById("readyOnlyToggle"),
    mySpotsWrap: document.getElementById("mySpotsWrap"),
    mySpotsToggle: document.getElementById("mySpotsToggle"),
    sidebar: document.getElementById("sidebar"),
    sidebarBackdrop: document.getElementById("sidebarBackdrop"),
    closeSidebarBtn: document.getElementById("closeSidebarBtn"),
    mobileDrawerToggle: document.getElementById("mobileDrawerToggle"),

    authBtn: document.getElementById("authBtn"),
    userAccountWrap: document.getElementById("userAccountWrap"),
    userDisplayName: document.getElementById("userDisplayName"),
    signOutBtn: document.getElementById("signOutBtn"),
    authModalBackdrop: document.getElementById("authModalBackdrop"),
    authModalSubtitle: document.getElementById("authModalSubtitle"),
    closeAuthModalBtn: document.getElementById("closeAuthModalBtn"),
    cancelAuthModalBtn: document.getElementById("cancelAuthModalBtn"),
    authTabSignIn: document.getElementById("authTabSignIn"),
    authTabSignUp: document.getElementById("authTabSignUp"),
    authForm: document.getElementById("authForm"),
    authDisplayNameRow: document.getElementById("authDisplayNameRow"),
    authDisplayNameInput: document.getElementById("authDisplayNameInput"),
    authEmailInput: document.getElementById("authEmailInput"),
    authPasswordInput: document.getElementById("authPasswordInput"),
    authFeedback: document.getElementById("authFeedback"),
    authSubmitBtn: document.getElementById("authSubmitBtn"),

    detailDrawer: document.getElementById("detailDrawer"),
    taggingBanner: document.getElementById("taggingBanner"),
    useCenterBtn: document.getElementById("useCenterBtn"),
    cancelTaggingBtn: document.getElementById("cancelTaggingBtn"),

    tagPlantBtn: document.getElementById("tagPlantBtn"),
    tagModalBackdrop: document.getElementById("tagModalBackdrop"),
    closeTagModalBtn: document.getElementById("closeTagModalBtn"),
    cancelTagModalBtn: document.getElementById("cancelTagModalBtn"),
    repickLocationBtn: document.getElementById("repickLocationBtn"),
    tagPlantForm: document.getElementById("tagPlantForm"),
    publishTagBtn: document.getElementById("publishTagBtn"),
    pickedCoordsDisplay: document.getElementById("pickedCoordsDisplay"),
    plantTypeInput: document.getElementById("plantTypeInput"),
    plantSuggestionsList: document.getElementById("plantSuggestionsList"),
    categoryInput: document.getElementById("categoryInput"),
    homeownerFields: document.getElementById("homeownerFields"),
    addedByInput: document.getElementById("addedByInput"),

    etiquetteBtn: document.getElementById("etiquetteBtn"),
    etiquetteModalBackdrop: document.getElementById("etiquetteModalBackdrop"),
    closeEtiquetteBtn: document.getElementById("closeEtiquetteBtn"),
    gotItEtiquetteBtn: document.getElementById("gotItEtiquetteBtn"),

    viewRoadmapBtn: document.getElementById("viewRoadmapBtn"),
    viewSatelliteBtn: document.getElementById("viewSatelliteBtn"),
    locationJumpForm: document.getElementById("locationJumpForm"),
    locationJumpInput: document.getElementById("locationJumpInput"),
    locationJumpBtn: document.getElementById("locationJumpBtn"),
    locationResults: document.getElementById("locationResults"),
    addressHintInput: document.getElementById("addressHintInput"),
    zoomInBtn: document.getElementById("zoomInBtn"),
    zoomOutBtn: document.getElementById("zoomOutBtn"),
    locateMeBtn: document.getElementById("locateMeBtn"),
    recenterBtn: document.getElementById("recenterBtn"),
    toast: document.getElementById("toast"),
  };

  function updateSyncBadge() {
    els.syncBadge.textContent = storage.getModeLabel();
    els.syncBadge.classList.toggle("is-shared", storage.isShared());
    const hint = storage.getConfigHint();
    els.syncBadge.title = storage.isShared()
      ? "Tagged spots persist in the shared database for all users"
      : `Demo mode: ${hint || "Supabase not configured"}`;
  }

  els.syncBadge.addEventListener("click", () => {
    if (!storage.isShared()) {
      showToast(storage.getConfigHint() || "Add SUPABASE_URL & SUPABASE_ANON_KEY to config.js");
    }
  });

  function updateAuthUI() {
    const supportsAuth = storage.supportsAuth();
    const user = state.currentUser;

    if (!supportsAuth) {
      els.authBtn.classList.add("is-hidden");
      els.userAccountWrap.classList.add("is-hidden");
      els.mySpotsWrap.classList.add("is-hidden");
      return;
    }

    if (user) {
      els.authBtn.classList.add("is-hidden");
      els.userAccountWrap.classList.remove("is-hidden");
      els.userDisplayName.textContent = `👤 ${user.displayName}`;
      els.mySpotsWrap.classList.remove("is-hidden");
    } else {
      els.authBtn.classList.remove("is-hidden");
      els.userAccountWrap.classList.add("is-hidden");
      els.mySpotsWrap.classList.add("is-hidden");
      if (state.filters.mySpots) {
        state.filters.mySpots = false;
        els.mySpotsToggle.checked = false;
      }
    }
  }

  async function refreshPlantsFromStore({ quiet = false } = {}) {
    try {
      const loaded = await storage.getPlants();
      state.plants = loaded;
      render();
      if (!quiet) {
        showToast("Updated map with latest community tags.");
      }
    } catch (err) {
      showToast(err.message || "Could not load shared plant spots.");
    }
  }

  function distanceMiles(lat1, lng1, lat2, lng2) {
    const R = 3958.7613;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) *
        Math.cos(toRad(lat2)) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function formatDistance(miles) {
    if (!Number.isFinite(miles)) return "";
    if (miles < 0.1) {
      const feet = Math.max(50, Math.round((miles * 5280) / 50) * 50);
      return `${feet} ft`;
    }
    if (miles < 10) return `${miles.toFixed(1)} mi`;
    return `${Math.round(miles)} mi`;
  }

  function setUserLocation(lat, lng, source) {
    state.userLocation = { lat, lng, source };
    state.locationUnavailable = false;
    render();
  }

  async function centerOnUserLocationOnLoad() {
    if (state.autoLocated) return;
    state.autoLocated = true;

    const tryIpFallback = async () => {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3000);
        const res = await fetch("https://get.geojs.io/v1/ip/geo.json", {
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (!res.ok) throw new Error("IP geo failed");
        const geo = await res.json();
        const lat = Number(geo.latitude);
        const lng = Number(geo.longitude);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          setUserLocation(lat, lng, "ip");
          if (!state.userMovedMap && mapEngine.hasLiveMap()) {
            mapEngine.flyToCoords(lat, lng, 12);
          }
          return;
        }
      } catch (_) {
        // Stay on default view if offline or blocked
      }
      if (!state.userLocation) {
        state.locationUnavailable = true;
        render();
      }
    };

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          setUserLocation(lat, lng, "gps");
          if (!state.userMovedMap && mapEngine.hasLiveMap()) {
            mapEngine.flyToCoords(lat, lng, 14);
          }
        },
        () => {
          tryIpFallback();
        },
        { enableHighAccuracy: false, timeout: 5500, maximumAge: 300000 }
      );
    } else {
      tryIpFallback();
    }
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  let toastTimer = null;
  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.remove("is-hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.classList.add("is-hidden");
    }, 3000);
  }

  // Initialize Map Engine (Google Maps if configured, else Leaflet, else offline grid)
  const mapEngine = new window.HerbanMapEngine({
    googleContainer: document.getElementById("googleMap"),
    leafletContainer: document.getElementById("leafletMap"),
    offlineContainer: document.getElementById("offlineMap"),
    onSelectPlant: (id) => {
      selectPlant(id, { fly: false });
    },
    onPickLocation: (coords) => {
      openTagModal(coords);
    },
    onViewChange: (viewType, provider) => {
      els.viewRoadmapBtn.classList.toggle("is-active", viewType === "roadmap");
      els.viewSatelliteBtn.classList.toggle("is-active", viewType === "hybrid");
      const live = provider === "google" || provider === "leaflet";
      els.viewRoadmapBtn.disabled = !live;
      els.viewSatelliteBtn.disabled = !live;
    },
  });

  els.viewRoadmapBtn.disabled = true;
  els.viewSatelliteBtn.disabled = true;

  function initMapProvider() {
    const cfg = window.HERBAN_CONFIG || {};
    const gmapsKey = String(cfg.GOOGLE_MAPS_API_KEY || "").trim();
    if (gmapsKey) {
      loadGoogleMapsAsync(gmapsKey);
    } else {
      loadLeafletAsync();
    }
  }

  function loadGoogleMapsAsync(apiKey) {
    window.gm_authFailure = () => {
      showToast("Google Maps key rejected — check key/referrer settings. Falling back to OpenStreetMap.");
      loadLeafletAsync();
    };

    window.__herbanGmapsReady = () => {
      if (mapEngine.initGoogleMaps()) {
        mapEngine.setPlants(getFilteredPlants({ ignoreRadius: true }), state.selectedId);
        centerOnUserLocationOnLoad();
      } else {
        loadLeafletAsync();
      }
    };

    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      apiKey
    )}&callback=__herbanGmapsReady`;
    script.async = true;
    script.onerror = () => {
      loadLeafletAsync();
    };
    document.head.appendChild(script);
  }

  function loadLeafletAsync() {
    if (mapEngine.provider === "google") return;

    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
    document.head.appendChild(css);

    const script = document.createElement("script");
    script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    script.async = true;
    script.onload = () => {
      if (mapEngine.initLeafletMaps()) {
        mapEngine.setPlants(getFilteredPlants({ ignoreRadius: true }), state.selectedId);
        centerOnUserLocationOnLoad();
      }
    };
    script.onerror = () => {
      els.viewRoadmapBtn.disabled = true;
      els.viewSatelliteBtn.disabled = true;
    };
    document.head.appendChild(script);
  }

  initMapProvider();

  // Populate plant autocomplete datalist
  PLANT_SUGGESTIONS.forEach((item) => {
    const opt = document.createElement("option");
    opt.value = item.plantType;
    els.plantSuggestionsList.appendChild(opt);
  });

  function getPlantDistance(plant) {
    if (!state.userLocation) return null;
    return distanceMiles(
      state.userLocation.lat,
      state.userLocation.lng,
      plant.lat,
      plant.lng
    );
  }

  function getFilteredPlants(
    options = { ignorePlantType: false, ignoreRadius: false }
  ) {
    const q = state.filters.search.trim().toLowerCase();
    const applyRadius =
      !options.ignoreRadius &&
      state.userLocation &&
      state.filters.radiusMiles !== "all";
    const maxMiles = Number(state.filters.radiusMiles);

    const matched = state.plants.filter((p) => {
      if (
        state.filters.mySpots &&
        (!state.currentUser || p.userId !== state.currentUser.id)
      ) {
        return false;
      }
      if (state.filters.access !== "all" && p.accessType !== state.filters.access) {
        return false;
      }
      if (state.filters.category !== "all" && p.category !== state.filters.category) {
        return false;
      }
      if (
        !options.ignorePlantType &&
        state.filters.plantType !== "all" &&
        p.plantType.toLowerCase() !== state.filters.plantType.toLowerCase()
      ) {
        return false;
      }
      if (state.filters.readyOnly && p.status !== "abundant") {
        return false;
      }
      if (q) {
        const haystack = [
          p.plantType,
          p.title,
          p.scientificName,
          p.addressHint,
          p.description,
          p.addedBy,
          p.ownerInfo ? p.ownerInfo.name : "",
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      if (applyRadius) {
        const dist = getPlantDistance(p);
        if (dist === null || dist > maxMiles) return false;
      }
      return true;
    });

    if (state.userLocation) {
      return matched
        .map((p) => ({ ...p, _distanceMiles: getPlantDistance(p) }))
        .sort((a, b) => a._distanceMiles - b._distanceMiles);
    }

    return matched;
  }

  function hasActiveFilters() {
    const f = state.filters;
    return (
      f.search.trim() !== "" ||
      f.access !== "all" ||
      f.category !== "all" ||
      f.plantType !== "all" ||
      f.readyOnly ||
      f.mySpots ||
      f.radiusMiles !== DEFAULT_RADIUS_MILES
    );
  }

  function renderHerbChips() {
    // Count available plant types given current access/category/search/ready/radius filters
    const base = getFilteredPlants({ ignorePlantType: true });
    const counts = new Map();
    base.forEach((p) => {
      counts.set(p.plantType, (counts.get(p.plantType) || 0) + 1);
    });

    const sortedTypes = Array.from(counts.entries()).sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      return a[0].localeCompare(b[0]);
    });

    const frag = document.createDocumentFragment();

    const allChip = document.createElement("button");
    allChip.type = "button";
    allChip.className = `herb-chip ${state.filters.plantType === "all" ? "is-active" : ""}`;
    allChip.innerHTML = `All Plants <span class="herb-chip-count">${base.length}</span>`;
    allChip.addEventListener("click", () => {
      state.filters.plantType = "all";
      render();
    });
    frag.appendChild(allChip);

    sortedTypes.forEach(([type, count]) => {
      const chip = document.createElement("button");
      chip.type = "button";
      const active = state.filters.plantType.toLowerCase() === type.toLowerCase();
      chip.className = `herb-chip ${active ? "is-active" : ""}`;
      chip.innerHTML = `${escapeHtml(type)} <span class="herb-chip-count">${count}</span>`;
      chip.addEventListener("click", () => {
        state.filters.plantType = active ? "all" : type;
        render();
      });
      frag.appendChild(chip);
    });

    els.herbChips.innerHTML = "";
    els.herbChips.appendChild(frag);
  }

  function renderPlantList(filtered, allMatchingBeyondRadius) {
    if (filtered.length === 0) {
      if (state.plants.length === 0) {
        els.plantList.innerHTML = `
          <div class="empty-state">
            <div style="font-size: 2rem;">🌱</div>
            <h3>No plants tagged yet</h3>
            <p>Be the first to map a public right-of-way herb, fruit tree, or neighbor-shared harvest in your area.</p>
            <button type="button" class="btn btn-sm btn-primary" id="emptyTagBtn">+ Tag First Plant</button>
          </div>
        `;
        const tagBtn = document.getElementById("emptyTagBtn");
        if (tagBtn) tagBtn.addEventListener("click", enterTaggingMode);
        return;
      }

      if (
        state.userLocation &&
        state.filters.radiusMiles !== "all" &&
        allMatchingBeyondRadius.length > 0
      ) {
        const radiusLabel = `${state.filters.radiusMiles} mi`;
        const nextRadius = Number(state.filters.radiusMiles) < 25 ? 25 : "all";
        const expandLabel = nextRadius === 25 ? "Expand to 25 mi" : "Show All Distances";
        els.plantList.innerHTML = `
          <div class="empty-state">
            <div style="font-size: 2rem;">📍</div>
            <h3>No spots within ${escapeHtml(radiusLabel)}</h3>
            <p>${allMatchingBeyondRadius.length} matching ${
          allMatchingBeyondRadius.length === 1 ? "spot is" : "spots are"
        } tagged farther away.</p>
            <div class="empty-actions">
              <button type="button" class="btn btn-sm btn-secondary" id="emptyExpandBtn">${expandLabel}</button>
              <button type="button" class="btn btn-sm btn-primary" id="emptyNearbyTagBtn">+ Tag Nearby</button>
            </div>
          </div>
        `;
        const expandBtn = document.getElementById("emptyExpandBtn");
        if (expandBtn) {
          expandBtn.addEventListener("click", () => {
            state.filters.radiusMiles = nextRadius;
            render();
          });
        }
        const tagBtn = document.getElementById("emptyNearbyTagBtn");
        if (tagBtn) tagBtn.addEventListener("click", enterTaggingMode);
        return;
      }

      els.plantList.innerHTML = `
        <div class="empty-state">
          <div style="font-size: 2rem;">🌿</div>
          <h3>No matching plants here</h3>
          <p>Try clearing a filter or tag a new herb or fruit tree you spotted in this area.</p>
          <button type="button" class="btn btn-sm btn-secondary" id="emptyResetBtn">Clear Filters</button>
        </div>
      `;
      const btn = document.getElementById("emptyResetBtn");
      if (btn) btn.addEventListener("click", resetFilters);
      return;
    }

    const frag = document.createDocumentFragment();
    filtered.forEach((plant) => {
      const cat = CATEGORIES[plant.category] || CATEGORIES.herb;
      const access = ACCESS_TYPES[plant.accessType];
      const status = HARVEST_STATUSES[plant.status] || HARVEST_STATUSES.abundant;
      const isSelected = plant.id === state.selectedId;
      const distLabel =
        typeof plant._distanceMiles === "number"
          ? formatDistance(plant._distanceMiles)
          : "";

      const card = document.createElement("button");
      card.type = "button";
      card.className = `plant-card ${isSelected ? "is-selected" : ""}`;
      card.dataset.id = plant.id;
      card.innerHTML = `
        <div class="plant-card-top">
          <div class="plant-card-title-wrap">
            <span class="plant-emoji-pill" style="background: ${cat.bg};">${cat.emoji}</span>
            <div>
              <h3 class="plant-card-title">${escapeHtml(plant.title)}</h3>
              <span class="plant-card-type">${escapeHtml(plant.plantType)} &middot; ${cat.shortLabel}</span>
            </div>
          </div>
          <span class="access-badge ${
            plant.isPaused
              ? "paused-badge"
              : plant.accessType === "homeowner_shared"
              ? "is-homeowner"
              : "is-public"
          }">
            ${plant.isPaused ? "Paused" : escapeHtml(access.shortLabel)}
          </span>
        </div>
        <p class="plant-card-address">${escapeHtml(plant.addressHint)}</p>
        <div class="plant-card-meta">
          <span class="status-pill" style="color: ${status.color};">
            <span class="status-dot" style="background: ${status.dot};"></span>
            ${escapeHtml(status.label)}
          </span>
          ${
            distLabel
              ? `<span class="distance-badge">${escapeHtml(distLabel)}</span>`
              : `<span>✓ ${plant.verifiedCount} verified</span>`
          }
        </div>
      `;

      card.addEventListener("click", () => {
        selectPlant(plant.id, { fly: true });
        setMobileSidebarOpen(false);
      });

      frag.appendChild(card);
    });

    els.plantList.innerHTML = "";
    els.plantList.appendChild(frag);
  }

  function renderDetailDrawer() {
    const plant = state.plants.find((p) => p.id === state.selectedId);
    if (!plant) {
      els.detailDrawer.classList.add("is-hidden");
      els.detailDrawer.innerHTML = "";
      return;
    }

    const cat = CATEGORIES[plant.category] || CATEGORIES.herb;
    const access = ACCESS_TYPES[plant.accessType];
    const status = HARVEST_STATUSES[plant.status] || HARVEST_STATUSES.abundant;
    const isOwner = Boolean(
      state.currentUser && plant.userId && plant.userId === state.currentUser.id
    );

    const ownerSection =
      plant.accessType === "homeowner_shared" && plant.ownerInfo
        ? `
        <div class="owner-banner">
          <strong>🏡 Shared by ${escapeHtml(plant.ownerInfo.name || "Neighbor Host")}</strong>
          <span>${escapeHtml(plant.ownerInfo.rule || "Please harvest respectfully.")}</span>
        </div>
      `
        : "";

    const ownerControls = isOwner
      ? `
        <div class="owner-actions-bar">
          <span class="verify-meta">Tagged by you</span>
          <div class="owner-actions-btns">
            <button type="button" class="btn btn-sm btn-ghost" id="togglePauseSpotBtn">
              ${plant.isPaused ? "Resume Sharing" : "Pause Sharing"}
            </button>
            <button type="button" class="btn btn-sm btn-danger-ghost" id="deleteSpotBtn">
              Delete
            </button>
          </div>
        </div>
      `
      : "";

    els.detailDrawer.innerHTML = `
      <div class="detail-header">
        <div class="detail-title-group">
          <div class="detail-icon" style="background: ${cat.bg};">${cat.emoji}</div>
          <div>
            <h3 class="detail-title">${escapeHtml(plant.title)}</h3>
            <div class="detail-sci">
              ${escapeHtml(plant.plantType)}${
      plant.scientificName ? ` &middot; ${escapeHtml(plant.scientificName)}` : ""
    }
            </div>
          </div>
        </div>
        <button type="button" class="icon-close" id="closeDetailBtn" aria-label="Close details">&times;</button>
      </div>

      <div class="detail-badges">
        <span class="access-badge ${
          plant.accessType === "homeowner_shared" ? "is-homeowner" : "is-public"
        }">
          ${escapeHtml(access.label)}
        </span>
        ${
          plant.isPaused
            ? `<span class="access-badge paused-badge">Paused (only visible to you)</span>`
            : ""
        }
        <span class="access-badge" style="background: #F4F1EA; color: ${status.color};">
          <span class="status-dot" style="background: ${status.dot};"></span>
          ${escapeHtml(status.label)}
        </span>
        <button type="button" class="herb-chip" id="filterSamePlantBtn" title="Show all ${escapeHtml(
          plant.plantType
        )} spots">
          Filter all ${escapeHtml(plant.plantType)}
        </button>
      </div>

      <div class="detail-location">📍 ${escapeHtml(plant.addressHint)}${
        state.userLocation
          ? ` &middot; <strong>${escapeHtml(
              formatDistance(getPlantDistance(plant))
            )} away</strong>`
          : ""
      }</div>

      ${ownerSection}

      <div class="detail-section">
        <h4>About This Spot</h4>
        <p>${escapeHtml(plant.description || "Community-tagged edible plant.")}</p>
      </div>

      ${
        plant.harvestTips
          ? `
        <div class="detail-section">
          <h4>Harvesting Tips</h4>
          <p>${escapeHtml(plant.harvestTips)}</p>
        </div>
      `
          : ""
      }

      <div class="detail-section">
        <h4>Seasonality</h4>
        <p>${escapeHtml(plant.season || "Seasonal")}</p>
      </div>

      <div class="detail-footer">
        <div class="verify-meta">
          <strong>${plant.verifiedCount}</strong> check-ins &middot; ${escapeHtml(
      plant.lastVerified || "Recently"
    )}<br />
          <span>Tagged by ${escapeHtml(plant.addedBy || "Community Forager")}</span>
        </div>
        <button type="button" class="btn btn-sm btn-secondary" id="verifySpotBtn">
          ✓ Still Abundant
        </button>
      </div>
      ${ownerControls}
    `;

    els.detailDrawer.classList.remove("is-hidden");

    document.getElementById("closeDetailBtn").addEventListener("click", () => {
      state.selectedId = null;
      mapEngine.setSelected(null);
      render();
    });

    document.getElementById("filterSamePlantBtn").addEventListener("click", () => {
      state.filters.plantType = plant.plantType;
      render();
      showToast(`Filtered map to ${plant.plantType}`);
    });

    const verifyBtn = document.getElementById("verifySpotBtn");
    verifyBtn.addEventListener("click", async () => {
      verifyBtn.disabled = true;
      verifyBtn.textContent = "Saving...";
      try {
        const updated = await storage.verifyPlant(plant.id);
        if (updated) {
          const idx = state.plants.findIndex((p) => p.id === plant.id);
          if (idx !== -1) state.plants[idx] = updated;
        }
        render();
        showToast(`Thanks! Checked in on ${plant.title}.`);
      } catch (err) {
        verifyBtn.disabled = false;
        verifyBtn.textContent = "✓ Still Abundant";
        showToast(err.message || "Could not save check-in.");
      }
    });

    if (isOwner) {
      const pauseBtn = document.getElementById("togglePauseSpotBtn");
      pauseBtn.addEventListener("click", async () => {
        pauseBtn.disabled = true;
        try {
          const updated = await storage.togglePausePlant(plant.id, !plant.isPaused);
          const idx = state.plants.findIndex((p) => p.id === plant.id);
          if (idx !== -1) state.plants[idx] = updated;
          render();
          showToast(
            updated.isPaused
              ? `"${plant.title}" paused (hidden from public map).`
              : `"${plant.title}" is live on the public map again!`
          );
        } catch (err) {
          pauseBtn.disabled = false;
          showToast(err.message || "Could not update spot.");
        }
      });

      const deleteBtn = document.getElementById("deleteSpotBtn");
      deleteBtn.addEventListener("click", async () => {
        if (!window.confirm(`Delete "${plant.title}" from the map?`)) return;
        deleteBtn.disabled = true;
        try {
          await storage.deletePlant(plant.id);
          state.plants = state.plants.filter((p) => p.id !== plant.id);
          state.selectedId = null;
          render();
          showToast(`Removed "${plant.title}".`);
        } catch (err) {
          deleteBtn.disabled = false;
          showToast(err.message || "Could not delete spot.");
        }
      });
    }
  }

  function selectPlant(id, { fly = true } = {}) {
    state.selectedId = id;
    if (fly) state.userMovedMap = true;
    const plant = state.plants.find((p) => p.id === id);
    mapEngine.setSelected(id);
    if (fly && plant) {
      mapEngine.flyToPlant(plant);
    }
    renderDetailDrawer();

    // Update active state on cards without losing scroll unnecessarily
    document.querySelectorAll(".plant-card").forEach((card) => {
      card.classList.toggle("is-selected", card.dataset.id === id);
    });
  }

  function resetFilters() {
    state.filters = {
      search: "",
      access: "all",
      category: "all",
      plantType: "all",
      readyOnly: false,
      mySpots: false,
      radiusMiles: DEFAULT_RADIUS_MILES,
    };
    els.searchInput.value = "";
    els.readyOnlyToggle.checked = false;
    els.mySpotsToggle.checked = false;
    syncFilterButtons();
    render();
  }

  function syncFilterButtons() {
    els.clearSearchBtn.classList.toggle("is-hidden", !state.filters.search);
    els.resetFiltersBtn.classList.toggle("is-hidden", !hasActiveFilters());

    document.querySelectorAll(".seg-btn").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.access === state.filters.access);
    });
    document.querySelectorAll(".cat-pill").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.category === state.filters.category);
    });
    document.querySelectorAll(".radius-pill").forEach((btn) => {
      btn.classList.toggle(
        "is-active",
        String(btn.dataset.radius) === String(state.filters.radiusMiles)
      );
    });

    if (els.distanceHint) {
      if (state.userLocation) {
        els.distanceHint.textContent =
          state.filters.radiusMiles === "all"
            ? "Sorted nearest first"
            : `Nearest within ${state.filters.radiusMiles} mi`;
      } else if (state.locationUnavailable) {
        els.distanceHint.textContent = "Location off — showing all";
      } else {
        els.distanceHint.textContent = "Detecting location...";
      }
    }
  }

  function render() {
    syncFilterButtons();
    renderHerbChips();

    const listFiltered = getFilteredPlants();
    const mapFiltered = getFilteredPlants({ ignoreRadius: true });

    const label = `${listFiltered.length} ${
      listFiltered.length === 1 ? "spot" : "spots"
    }`;
    els.resultsCount.textContent = label;
    els.mobileCount.textContent = String(listFiltered.length);

    if (
      state.selectedId &&
      !mapFiltered.some((p) => p.id === state.selectedId)
    ) {
      state.selectedId = null;
    }

    renderPlantList(listFiltered, mapFiltered);
    mapEngine.setPlants(mapFiltered, state.selectedId);
    renderDetailDrawer();
  }

  function setMobileSidebarOpen(open) {
    els.sidebar.classList.toggle("is-open", open);
    els.sidebarBackdrop.classList.toggle("is-hidden", !open);
  }

  // Tagging Workflow
  function enterTaggingMode() {
    if (storage.supportsAuth() && !state.currentUser) {
      state.pendingTagAfterAuth = true;
      openAuthModal({
        mode: "signin",
        subtitle: "Sign in or create a free account to tag plants globally.",
      });
      return;
    }

    state.isTagging = true;
    state.selectedId = null;
    renderDetailDrawer();
    mapEngine.setTaggingMode(true);
    els.taggingBanner.classList.remove("is-hidden");
    setMobileSidebarOpen(false);
  }

  function exitTaggingMode() {
    state.isTagging = false;
    mapEngine.setTaggingMode(false);
    els.taggingBanner.classList.add("is-hidden");
  }

  function openTagModal(coords) {
    state.pickedCoords = coords;
    els.pickedCoordsDisplay.textContent = `📍 Pin placed at ${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`;
    if (state.currentUser && !els.addedByInput.value.trim()) {
      els.addedByInput.value = state.currentUser.displayName;
    }
    els.tagModalBackdrop.classList.remove("is-hidden");
    els.plantTypeInput.focus();

    if (window.HerbanGeocoder && !els.addressHintInput.value.trim()) {
      window.HerbanGeocoder.reverseGeocode(coords.lat, coords.lng).then((hint) => {
        if (hint && !els.addressHintInput.value.trim()) {
          els.addressHintInput.value = hint;
        }
      });
    }
  }

  function closeTagModal({ keepTagging = false } = {}) {
    els.tagModalBackdrop.classList.add("is-hidden");
    if (!keepTagging) {
      exitTaggingMode();
    }
  }

  // Event Listeners: Search & Filters
  els.searchInput.addEventListener("input", (e) => {
    state.filters.search = e.target.value;
    render();
  });

  els.clearSearchBtn.addEventListener("click", () => {
    state.filters.search = "";
    els.searchInput.value = "";
    render();
    els.searchInput.focus();
  });

  els.resetFiltersBtn.addEventListener("click", resetFilters);

  document.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.filters.access = btn.dataset.access;
      render();
    });
  });

  document.querySelectorAll(".cat-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.filters.category = btn.dataset.category;
      // Clear specific herb filter if it doesn't belong to the newly chosen category
      if (state.filters.category !== "all" && state.filters.plantType !== "all") {
        const stillExists = getFilteredPlants({ ignorePlantType: true }).some(
          (p) => p.plantType.toLowerCase() === state.filters.plantType.toLowerCase()
        );
        if (!stillExists) {
          state.filters.plantType = "all";
        }
      }
      render();
    });
  });

  document.querySelectorAll(".radius-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      const val = btn.dataset.radius;
      state.filters.radiusMiles = val === "all" ? "all" : Number(val);
      render();
    });
  });

  els.readyOnlyToggle.addEventListener("change", (e) => {
    state.filters.readyOnly = e.target.checked;
    render();
  });

  els.mySpotsToggle.addEventListener("change", (e) => {
    state.filters.mySpots = e.target.checked;
    render();
  });

  // Event Listeners: Map Controls & Free City/Street Jump Search
  function hideLocationResults() {
    els.locationResults.classList.add("is-hidden");
    els.locationResults.innerHTML = "";
  }

  function jumpToPlace(place) {
    state.userMovedMap = true;
    mapEngine.flyToCoords(place.lat, place.lng, place.zoom || 15);
    hideLocationResults();
    showToast(`Moved map to ${place.label}`);
  }

  els.locationJumpForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const query = els.locationJumpInput.value.trim();
    if (query.length < 2) {
      showToast("Enter a city, street, or postal code.");
      return;
    }

    els.locationJumpBtn.disabled = true;
    els.locationJumpBtn.textContent = "...";
    try {
      const results = await window.HerbanGeocoder.searchPlaces(query);
      if (results.length === 0) {
        hideLocationResults();
        showToast("No matching places found. Try adding a city or state.");
        return;
      }
      if (results.length === 1) {
        jumpToPlace(results[0]);
        return;
      }

      const frag = document.createDocumentFragment();
      results.forEach((place) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "location-result-item";
        btn.setAttribute("role", "option");
        btn.innerHTML = `
          <span class="location-result-title">${escapeHtml(place.label)}</span>
          ${
            place.subtitle
              ? `<span class="location-result-sub">${escapeHtml(place.subtitle)}</span>`
              : ""
          }
        `;
        btn.addEventListener("click", () => jumpToPlace(place));
        frag.appendChild(btn);
      });
      els.locationResults.innerHTML = "";
      els.locationResults.appendChild(frag);
      els.locationResults.classList.remove("is-hidden");
    } finally {
      els.locationJumpBtn.disabled = false;
      els.locationJumpBtn.textContent = "Go";
    }
  });

  els.locationJumpInput.addEventListener("input", () => {
    if (!els.locationJumpInput.value.trim()) {
      hideLocationResults();
    }
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".location-jump-wrap")) {
      hideLocationResults();
    }
  });

  els.viewRoadmapBtn.addEventListener("click", () => {
    mapEngine.setViewType("roadmap");
  });

  els.viewSatelliteBtn.addEventListener("click", () => {
    mapEngine.setViewType("hybrid");
  });

  els.zoomInBtn.addEventListener("click", () => mapEngine.zoomIn());
  els.zoomOutBtn.addEventListener("click", () => mapEngine.zoomOut());
  els.recenterBtn.addEventListener("click", () => {
    state.userMovedMap = true;
    mapEngine.recenter();
  });

  els.locateMeBtn.addEventListener("click", () => {
    state.userMovedMap = true;
    if (!navigator.geolocation) {
      showToast("Geolocation is not supported by your browser.");
      return;
    }
    if (!mapEngine.hasLiveMap()) {
      showToast("Live map is still loading or offline.");
      return;
    }
    showToast("Finding your neighborhood...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation(pos.coords.latitude, pos.coords.longitude, "gps");
        mapEngine.flyToCoords(pos.coords.latitude, pos.coords.longitude, 16);
        showToast("Centered on your location! Click '+ Tag a Plant' to add a spot nearby.");
      },
      () => {
        showToast("Could not access location. Check browser location permissions.");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  });

  els.refreshSpotsBtn.addEventListener("click", () => {
    refreshPlantsFromStore({ quiet: false });
  });

  els.mobileDrawerToggle.addEventListener("click", () => {
    setMobileSidebarOpen(!els.sidebar.classList.contains("is-open"));
  });
  els.closeSidebarBtn.addEventListener("click", () => setMobileSidebarOpen(false));
  els.sidebarBackdrop.addEventListener("click", () => setMobileSidebarOpen(false));

  // Event Listeners: Tagging & Modals
  els.tagPlantBtn.addEventListener("click", () => {
    if (state.isTagging) {
      exitTaggingMode();
    } else {
      enterTaggingMode();
    }
  });

  els.useCenterBtn.addEventListener("click", () => {
    const center = mapEngine.getCenterLatLng();
    mapEngine.setDraftLocation(center.lat, center.lng);
    openTagModal(center);
  });

  els.cancelTaggingBtn.addEventListener("click", exitTaggingMode);
  els.closeTagModalBtn.addEventListener("click", () => closeTagModal());
  els.cancelTagModalBtn.addEventListener("click", () => closeTagModal());

  els.repickLocationBtn.addEventListener("click", () => {
    closeTagModal({ keepTagging: true });
    showToast("Click anywhere on the map to move your pin.");
  });

  // Auto-match category when picking a known plant name
  els.plantTypeInput.addEventListener("input", (e) => {
    const val = e.target.value.trim().toLowerCase();
    const match = PLANT_SUGGESTIONS.find((s) => s.plantType.toLowerCase() === val);
    if (match) {
      els.categoryInput.value = match.category;
    }
  });

  // Show/hide Homeowner fields
  document.querySelectorAll('input[name="accessType"]').forEach((radio) => {
    radio.addEventListener("change", (e) => {
      const isHomeowner = e.target.value === "homeowner_shared";
      els.homeownerFields.classList.toggle("is-hidden", !isHomeowner);
    });
  });

  els.tagPlantForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (state.isSubmitting) return;

    const formData = new FormData(els.tagPlantForm);
    // Honeypot check: silently ignore automated bot submissions
    if (String(formData.get("websiteUrl") || "").trim() !== "") {
      closeTagModal();
      return;
    }

    const plantType = String(formData.get("plantType") || "").trim();
    const title = String(formData.get("title") || "").trim();
    const category = String(formData.get("category") || "herb");
    const status = String(formData.get("status") || "abundant");
    const accessType = String(formData.get("accessType") || "public_row");
    const addressHint = String(formData.get("addressHint") || "").trim();
    const description = String(formData.get("description") || "").trim();
    const ownerName = String(formData.get("ownerName") || "").trim();
    const ownerRule = String(formData.get("ownerRule") || "").trim();
    const addedBy = String(formData.get("addedBy") || "").trim();

    if (!plantType || !title || !addressHint || !state.pickedCoords) return;

    const suggestion = PLANT_SUGGESTIONS.find(
      (s) => s.plantType.toLowerCase() === plantType.toLowerCase()
    );

    const plantPayload = {
      plantType: plantType.charAt(0).toUpperCase() + plantType.slice(1),
      title,
      scientificName: suggestion ? suggestion.scientificName : "",
      category,
      accessType,
      status,
      lat: state.pickedCoords.lat,
      lng: state.pickedCoords.lng,
      addressHint,
      description: description || "Tagged by a community forager.",
      harvestTips: "Use clean snips and take no more than 1/3 of available growth.",
      ownerInfo:
        accessType === "homeowner_shared"
          ? {
              name: ownerName || "Neighborhood Host",
              rule: ownerRule || "Please harvest respectfully from accessible area.",
            }
          : null,
      season: "Seasonal",
      addedBy: addedBy || ownerName || "Community Forager",
    };

    state.isSubmitting = true;
    els.publishTagBtn.disabled = true;
    els.publishTagBtn.textContent = "Publishing...";

    try {
      const createdPlant = await storage.createPlant(plantPayload);
      state.plants.unshift(createdPlant);

      // Reset form & close modal
      els.tagPlantForm.reset();
      els.homeownerFields.classList.add("is-hidden");
      closeTagModal();

      // Ensure new plant is visible under current filters
      state.filters.search = "";
      els.searchInput.value = "";
      state.filters.plantType = "all";
      if (state.filters.access !== "all" && state.filters.access !== createdPlant.accessType) {
        state.filters.access = "all";
      }
      if (state.filters.category !== "all" && state.filters.category !== createdPlant.category) {
        state.filters.category = "all";
      }

      state.selectedId = createdPlant.id;
      render();
      mapEngine.flyToPlant(createdPlant);
      showToast(
        storage.isShared()
          ? `Published "${createdPlant.title}" for everyone!`
          : `Tagged "${createdPlant.title}" (saved to this browser).`
      );
    } catch (err) {
      showToast(err.message || "Could not publish plant tag.");
    } finally {
      state.isSubmitting = false;
      els.publishTagBtn.disabled = false;
      els.publishTagBtn.textContent = "Publish Plant Tag";
    }
  });

  // Auth Modal
  function setAuthMode(mode) {
    state.authMode = mode === "signup" ? "signup" : "signin";
    const isSignUp = state.authMode === "signup";
    els.authTabSignIn.classList.toggle("is-active", !isSignUp);
    els.authTabSignUp.classList.toggle("is-active", isSignUp);
    els.authTabSignIn.setAttribute("aria-selected", String(!isSignUp));
    els.authTabSignUp.setAttribute("aria-selected", String(isSignUp));
    els.authDisplayNameRow.classList.toggle("is-hidden", !isSignUp);
    els.authDisplayNameInput.required = isSignUp;
    els.authSubmitBtn.textContent = isSignUp ? "Create Account" : "Sign In";
    els.authFeedback.classList.add("is-hidden");
    els.authFeedback.classList.remove("is-success");
  }

  function openAuthModal({ mode = "signin", subtitle } = {}) {
    if (storage.supportsAuth() && !storage.hasAuthClient()) {
      showToast(
        "Account service could not load from CDN. Check tracker blocker or connection and reload."
      );
      return;
    }
    setAuthMode(mode);
    els.authModalSubtitle.textContent =
      subtitle || "Sign in to tag plants and manage your shared listings.";
    els.authModalBackdrop.classList.remove("is-hidden");
    if (mode === "signup") {
      els.authDisplayNameInput.focus();
    } else {
      els.authEmailInput.focus();
    }
  }

  function closeAuthModal({ clearPendingTag = true } = {}) {
    els.authModalBackdrop.classList.add("is-hidden");
    if (clearPendingTag) {
      state.pendingTagAfterAuth = false;
    }
  }

  els.authBtn.addEventListener("click", () => openAuthModal({ mode: "signin" }));
  els.closeAuthModalBtn.addEventListener("click", () => closeAuthModal());
  els.cancelAuthModalBtn.addEventListener("click", () => closeAuthModal());
  els.authTabSignIn.addEventListener("click", () => setAuthMode("signin"));
  els.authTabSignUp.addEventListener("click", () => setAuthMode("signup"));

  els.signOutBtn.addEventListener("click", async () => {
    await storage.signOut();
    state.currentUser = null;
    updateAuthUI();
    await refreshPlantsFromStore({ quiet: true });
    showToast("Signed out.");
  });

  els.authForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = els.authEmailInput.value.trim();
    const password = els.authPasswordInput.value;
    const displayName = els.authDisplayNameInput.value.trim();

    els.authFeedback.classList.add("is-hidden");
    els.authFeedback.classList.remove("is-success");
    els.authSubmitBtn.disabled = true;
    els.authSubmitBtn.textContent =
      state.authMode === "signup" ? "Creating..." : "Signing in...";

    try {
      if (state.authMode === "signup") {
        const res = await storage.signUp({ email, password, displayName });
        if (res.needsEmailConfirmation) {
          setAuthMode("signin");
          els.authEmailInput.value = email;
          els.authFeedback.textContent =
            "Account created! Check your email for a confirmation link, then sign in.";
          els.authFeedback.classList.add("is-success");
          els.authFeedback.classList.remove("is-hidden");
          return;
        }
        state.currentUser = res.user;
      } else {
        const res = await storage.signIn({ email, password });
        state.currentUser = res.user;
      }

      const shouldTag = state.pendingTagAfterAuth;
      els.authForm.reset();
      closeAuthModal({ clearPendingTag: true });
      updateAuthUI();
      await refreshPlantsFromStore({ quiet: true });
      showToast(`Welcome, ${state.currentUser.displayName}!`);
      if (shouldTag) {
        enterTaggingMode();
      }
    } catch (err) {
      els.authFeedback.textContent = err.message || "Authentication failed.";
      els.authFeedback.classList.remove("is-hidden");
    } finally {
      els.authSubmitBtn.disabled = false;
      els.authSubmitBtn.textContent =
        state.authMode === "signup" ? "Create Account" : "Sign In";
    }
  });

  // Etiquette Modal
  function toggleEtiquette(open) {
    els.etiquetteModalBackdrop.classList.toggle("is-hidden", !open);
  }
  els.etiquetteBtn.addEventListener("click", () => toggleEtiquette(true));
  els.closeEtiquetteBtn.addEventListener("click", () => toggleEtiquette(false));
  els.gotItEtiquetteBtn.addEventListener("click", () => toggleEtiquette(false));

  // Close modals on backdrop click or Escape key
  [els.tagModalBackdrop, els.etiquetteModalBackdrop, els.authModalBackdrop].forEach(
    (backdrop) => {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) {
          if (backdrop === els.tagModalBackdrop) closeTagModal();
          else if (backdrop === els.authModalBackdrop) closeAuthModal();
          else toggleEtiquette(false);
        }
      });
    }
  );

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!els.locationResults.classList.contains("is-hidden")) hideLocationResults();
      else if (els.sidebar.classList.contains("is-open")) setMobileSidebarOpen(false);
      else if (!els.authModalBackdrop.classList.contains("is-hidden")) closeAuthModal();
      else if (!els.tagModalBackdrop.classList.contains("is-hidden")) closeTagModal();
      else if (!els.etiquetteModalBackdrop.classList.contains("is-hidden")) toggleEtiquette(false);
      else if (state.isTagging) exitTaggingMode();
    }
  });

  // Initial Render + Shared Storage Initialization
  render();
  (async function bootstrapStorage() {
    // Load public plant tags immediately without waiting on Auth SDK download
    const fastSupabaseFetch =
      storage.mode === "supabase"
        ? refreshPlantsFromStore({ quiet: true })
        : Promise.resolve();

    if (storage.mode === "supabase") {
      updateSyncBadge();
      updateAuthUI();
    }

    await storage.init();
    state.currentUser = storage.getCurrentUser();
    updateSyncBadge();
    updateAuthUI();

    storage.onAuthChange(async (user) => {
      state.currentUser = user;
      updateAuthUI();
      await refreshPlantsFromStore({ quiet: true });
    });

    await fastSupabaseFetch;
    if (storage.mode !== "supabase" || state.currentUser) {
      await refreshPlantsFromStore({ quiet: true });
    }
  })();
})();
