// Unified Map Engine for Herban Forager:
// 1. Google Maps JS API (Map & Satellite views) when GOOGLE_MAPS_API_KEY is configured
// 2. Leaflet (OpenStreetMap + Esri Satellite) fallback when no Google key is set
// 3. Neutral offline pan/zoom grid fallback when completely offline
(function (global) {
  const { getDefaultCenter, CATEGORIES, ACCESS_TYPES } = global.HerbanData;

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function buildPinHTML(plant, isSelected) {
    const cat = CATEGORIES[plant.category] || CATEGORIES.herb;
    const isHomeowner = plant.accessType === "homeowner_shared";
    return `
      <div class="hf-pin ${isSelected ? "is-selected" : ""} ${
      isHomeowner ? "is-homeowner" : "is-public"
    }" style="--pin-color: ${cat.color}; --pin-bg: ${cat.bg};">
        <div class="hf-pin-badge">
          <span class="hf-pin-emoji">${cat.emoji}</span>
        </div>
        <span class="hf-pin-access-dot" title="${
          ACCESS_TYPES[plant.accessType].label
        }"></span>
        <span class="hf-pin-label">${escapeHtml(plant.plantType)}</span>
      </div>
    `;
  }

  class HerbanMapEngine {
    constructor(options) {
      this.googleContainer = options.googleContainer;
      this.leafletContainer = options.leafletContainer;
      this.offlineContainer = options.offlineContainer;
      this.onSelectPlant = options.onSelectPlant || function () {};
      this.onPickLocation = options.onPickLocation || function () {};
      this.onViewChange = options.onViewChange || function () {};

      this.plants = [];
      this.selectedId = null;
      this.isTaggingMode = false;
      this.draftLatLng = null;

      // Active provider: 'google' | 'leaflet' | 'offline'
      this.provider = "offline";
      // Active visual style: 'roadmap' (Map) | 'hybrid' (Satellite)
      this.viewType = "roadmap";

      // Google Maps state
      this.googleMap = null;
      this.googleOverlays = [];
      this.googleDraftOverlay = null;

      // Leaflet state
      this.leafletMap = null;
      this.leafletBaseLayers = null;
      this.leafletMarkers = new Map();
      this.leafletDraftMarker = null;

      // Offline fallback canvas state
      this.offlineWorldW = 1400;
      this.offlineWorldH = 900;
      this.offlineZoom = 1;
      this.offlinePanX = 0;
      this.offlinePanY = 0;
      this.offlineDragging = false;
      this.offlineMoved = false;
      this.offlineStart = { x: 0, y: 0 };

      this._initOfflineCanvas();
      this._activateProvider("offline");
    }

    _activateProvider(provider) {
      this.provider = provider;
      this.googleContainer.classList.toggle("is-hidden", provider !== "google");
      this.leafletContainer.classList.toggle("is-hidden", provider !== "leaflet");
      this.offlineContainer.classList.toggle("is-hidden", provider !== "offline");

      if (provider === "leaflet" && this.leafletMap) {
        setTimeout(() => this.leafletMap.invalidateSize(), 60);
      } else if (provider === "offline") {
        this._resetOfflineView();
      }
      this._renderPins();
    }

    hasLiveMap() {
      return this.provider === "google" || this.provider === "leaflet";
    }

    setViewType(viewType) {
      this.viewType = viewType === "hybrid" ? "hybrid" : "roadmap";

      if (this.provider === "google" && this.googleMap) {
        this.googleMap.setMapTypeId(
          this.viewType === "hybrid"
            ? global.google.maps.MapTypeId.HYBRID
            : global.google.maps.MapTypeId.ROADMAP
        );
      } else if (this.provider === "leaflet" && this.leafletMap && this.leafletBaseLayers) {
        if (this.viewType === "hybrid") {
          this.leafletMap.removeLayer(this.leafletBaseLayers.roadmap);
          this.leafletBaseLayers.hybrid.addTo(this.leafletMap);
          this.leafletBaseLayers.hybridRoads.addTo(this.leafletMap);
          this.leafletBaseLayers.hybridLabels.addTo(this.leafletMap);
        } else {
          this.leafletMap.removeLayer(this.leafletBaseLayers.hybrid);
          this.leafletMap.removeLayer(this.leafletBaseLayers.hybridRoads);
          this.leafletMap.removeLayer(this.leafletBaseLayers.hybridLabels);
          this.leafletBaseLayers.roadmap.addTo(this.leafletMap);
        }
      }

      this.onViewChange(this.viewType, this.provider);
    }

    // ---------- Google Maps Provider ----------
    initGoogleMaps() {
      if (!global.google || !global.google.maps) return false;
      const gmaps = global.google.maps;
      const def = getDefaultCenter();

      this.googleMap = new gmaps.Map(this.googleContainer, {
        center: { lat: def.lat, lng: def.lng },
        zoom: def.zoom,
        mapTypeId:
          this.viewType === "hybrid" ? gmaps.MapTypeId.HYBRID : gmaps.MapTypeId.ROADMAP,
        disableDefaultUI: true,
        clickableIcons: false,
        gestureHandling: "greedy",
      });

      this.googleMap.addListener("click", (e) => {
        if (!this.isTaggingMode || !e.latLng) return;
        const lat = Number(e.latLng.lat().toFixed(5));
        const lng = Number(e.latLng.lng().toFixed(5));
        this.setDraftLocation(lat, lng);
        this.onPickLocation({ lat, lng });
      });

      this._activateProvider("google");
      this.onViewChange(this.viewType, this.provider);
      return true;
    }

    _createGooglePinOverlay({ lat, lng, html, zIndex, onClick, isDraft }) {
      const gmaps = global.google.maps;
      const map = this.googleMap;

      class PinOverlay extends gmaps.OverlayView {
        constructor() {
          super();
          this.div = null;
        }
        onAdd() {
          const div = document.createElement("div");
          div.className = isDraft ? "gmap-pin-wrap is-draft" : "gmap-pin-wrap";
          div.style.position = "absolute";
          div.style.zIndex = String(zIndex);
          div.innerHTML = html;

          if (onClick) {
            div.style.cursor = "pointer";
            div.addEventListener("click", (e) => {
              e.stopPropagation();
              onClick();
            });
            div.addEventListener("pointerdown", (e) => e.stopPropagation());
          }

          this.div = div;
          const panes = this.getPanes();
          if (panes && panes.overlayMouseTarget) {
            panes.overlayMouseTarget.appendChild(div);
          }
        }
        draw() {
          const proj = this.getProjection();
          if (!proj || !this.div) return;
          const pt = proj.fromLatLngToDivPixel(new gmaps.LatLng(lat, lng));
          if (!pt) return;
          this.div.style.left = `${pt.x}px`;
          this.div.style.top = `${pt.y}px`;
        }
        onRemove() {
          if (this.div && this.div.parentNode) {
            this.div.parentNode.removeChild(this.div);
          }
          this.div = null;
        }
      }

      const overlay = new PinOverlay();
      overlay.setMap(map);
      return overlay;
    }

    _renderGooglePins() {
      if (!this.googleMap) return;
      this.googleOverlays.forEach((ov) => ov.setMap(null));
      this.googleOverlays = [];

      this.plants.forEach((plant) => {
        const isSelected = plant.id === this.selectedId;
        const overlay = this._createGooglePinOverlay({
          lat: plant.lat,
          lng: plant.lng,
          html: buildPinHTML(plant, isSelected),
          zIndex: isSelected ? 1000 : 10,
          isDraft: false,
          onClick: () => {
            if (!this.isTaggingMode) {
              this.onSelectPlant(plant.id);
            }
          },
        });
        this.googleOverlays.push(overlay);
      });

      this._renderGoogleDraftPin();
    }

    _renderGoogleDraftPin() {
      if (this.googleDraftOverlay) {
        this.googleDraftOverlay.setMap(null);
        this.googleDraftOverlay = null;
      }
      if (!this.googleMap || !this.draftLatLng) return;

      this.googleDraftOverlay = this._createGooglePinOverlay({
        lat: this.draftLatLng.lat,
        lng: this.draftLatLng.lng,
        html: `<div class="hf-draft-pin"><span>📍</span></div>`,
        zIndex: 1200,
        isDraft: true,
      });
    }

    // ---------- Leaflet Fallback Provider ----------
    initLeafletMaps() {
      if (this.provider === "google" || typeof global.L === "undefined") return false;
      const L = global.L;
      const def = getDefaultCenter();

      this.leafletMap = L.map(this.leafletContainer, {
        center: [def.lat, def.lng],
        zoom: def.zoom,
        zoomControl: false,
      });

      const roadmap = L.tileLayer(
        "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
          maxZoom: 19,
        }
      );

      const hybrid = L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        {
          attribution: "Tiles &copy; Esri",
          maxZoom: 19,
        }
      );

      const hybridRoads = L.tileLayer(
        "https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}",
        {
          maxZoom: 19,
          pane: "overlayPane",
        }
      );

      const hybridLabels = L.tileLayer(
        "https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
        {
          attribution: "Labels &copy; Esri",
          maxZoom: 19,
          pane: "overlayPane",
        }
      );

      this.leafletBaseLayers = { roadmap, hybrid, hybridRoads, hybridLabels };

      let tileErrors = 0;
      roadmap.on("tileerror", () => {
        tileErrors += 1;
        if (tileErrors >= 6 && this.provider === "leaflet") {
          this._activateProvider("offline");
        }
      });

      if (this.viewType === "hybrid") {
        hybrid.addTo(this.leafletMap);
        hybridRoads.addTo(this.leafletMap);
        hybridLabels.addTo(this.leafletMap);
      } else {
        roadmap.addTo(this.leafletMap);
      }

      this.leafletMap.on("click", (e) => {
        if (!this.isTaggingMode) return;
        const lat = Number(e.latlng.lat.toFixed(5));
        const lng = Number(e.latlng.lng.toFixed(5));
        this.setDraftLocation(lat, lng);
        this.onPickLocation({ lat, lng });
      });

      this._activateProvider("leaflet");
      this.onViewChange(this.viewType, this.provider);
      return true;
    }

    _renderLeafletPins() {
      if (!this.leafletMap) return;
      const L = global.L;

      this.leafletMarkers.forEach((marker) => this.leafletMap.removeLayer(marker));
      this.leafletMarkers.clear();

      this.plants.forEach((plant) => {
        const isSelected = plant.id === this.selectedId;
        const icon = L.divIcon({
          className: "hf-leaflet-icon",
          html: buildPinHTML(plant, isSelected),
          iconSize: [44, 52],
          iconAnchor: [22, 34],
        });

        const marker = L.marker([plant.lat, plant.lng], {
          icon,
          zIndexOffset: isSelected ? 1000 : 0,
        }).addTo(this.leafletMap);

        marker.on("click", () => {
          if (!this.isTaggingMode) {
            this.onSelectPlant(plant.id);
          }
        });

        this.leafletMarkers.set(plant.id, marker);
      });

      this._renderLeafletDraftPin();
    }

    _renderLeafletDraftPin() {
      if (!this.leafletMap) return;
      const L = global.L;
      if (this.leafletDraftMarker) {
        this.leafletMap.removeLayer(this.leafletDraftMarker);
        this.leafletDraftMarker = null;
      }
      if (!this.draftLatLng) return;

      const icon = L.divIcon({
        className: "hf-leaflet-icon",
        html: `<div class="hf-draft-pin"><span>📍</span></div>`,
        iconSize: [36, 44],
        iconAnchor: [18, 42],
      });
      this.leafletDraftMarker = L.marker(
        [this.draftLatLng.lat, this.draftLatLng.lng],
        { icon }
      ).addTo(this.leafletMap);
    }

    // ---------- Neutral Offline Grid Fallback ----------
    _initOfflineCanvas() {
      const root = this.offlineContainer;
      root.innerHTML = `
        <div class="sketch-stage" id="offlineStage">
          <svg class="sketch-svg" viewBox="0 0 1400 900" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <pattern id="offlineGrid" width="50" height="50" patternUnits="userSpaceOnUse">
                <path d="M 50 0 L 0 0 0 50" fill="none" stroke="#E2DDD1" stroke-width="1" />
              </pattern>
            </defs>
            <rect width="1400" height="900" fill="#F2EFE7" />
            <rect width="1400" height="900" fill="url(#offlineGrid)" />
          </svg>
        </div>
        <div class="sketch-pins-layer" id="offlinePinsLayer"></div>
        <div class="sketch-attribution">Offline fallback view &middot; Connect to internet for live Google Maps</div>
      `;

      this.offlineStage = root.querySelector("#offlineStage");
      this.offlinePinsLayer = root.querySelector("#offlinePinsLayer");

      root.addEventListener("pointerdown", (e) => {
        if (e.target.closest(".sketch-pin-wrapper")) return;
        this.offlineDragging = true;
        this.offlineMoved = false;
        this.offlineStart = { x: e.clientX, y: e.clientY };
        root.classList.add("is-grabbing");
      });

      window.addEventListener("pointermove", (e) => {
        if (!this.offlineDragging || this.provider !== "offline") return;
        const dx = e.clientX - this.offlineStart.x;
        const dy = e.clientY - this.offlineStart.y;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) this.offlineMoved = true;
        this.offlineStart = { x: e.clientX, y: e.clientY };
        this.offlinePanX += dx;
        this.offlinePanY += dy;
        this._applyOfflineTransform();
      });

      window.addEventListener("pointerup", (e) => {
        if (!this.offlineDragging) return;
        this.offlineDragging = false;
        root.classList.remove("is-grabbing");

        if (!this.offlineMoved && this.isTaggingMode && this.provider === "offline") {
          if (e.target.closest(".sketch-container") && !e.target.closest(".sketch-pin-wrapper")) {
            const def = getDefaultCenter();
            const rect = root.getBoundingClientRect();
            const nx = (e.clientX - rect.left - this.offlinePanX) / (this.offlineWorldW * this.offlineZoom);
            const ny = (e.clientY - rect.top - this.offlinePanY) / (this.offlineWorldH * this.offlineZoom);
            const lat = Number((def.lat + (0.5 - ny) * 0.04).toFixed(5));
            const lng = Number((def.lng + (nx - 0.5) * 0.06).toFixed(5));
            this.setDraftLocation(lat, lng);
            this.onPickLocation({ lat, lng });
          }
        }
      });
    }

    _resetOfflineView() {
      const rect = this.offlineContainer.getBoundingClientRect();
      this.offlineZoom = 1;
      this.offlinePanX = (rect.width - this.offlineWorldW) / 2;
      this.offlinePanY = (rect.height - this.offlineWorldH) / 2;
      this._applyOfflineTransform();
    }

    _applyOfflineTransform() {
      if (!this.offlineStage) return;
      const w = this.offlineWorldW * this.offlineZoom;
      const h = this.offlineWorldH * this.offlineZoom;
      this.offlineStage.style.width = `${w}px`;
      this.offlineStage.style.height = `${h}px`;
      this.offlineStage.style.transform = `translate3d(${this.offlinePanX}px, ${this.offlinePanY}px, 0)`;

      const wrappers = this.offlinePinsLayer.querySelectorAll(".sketch-pin-wrapper");
      wrappers.forEach((el) => {
        const nx = parseFloat(el.dataset.nx);
        const ny = parseFloat(el.dataset.ny);
        const x = this.offlinePanX + nx * w;
        const y = this.offlinePanY + ny * h;
        el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      });
    }

    _renderOfflinePins() {
      if (!this.offlinePinsLayer) return;
      const def = getDefaultCenter();
      this.offlinePinsLayer.innerHTML = "";

      const toNorm = (lat, lng) => ({
        x: clamp(0.5 + (lng - def.lng) / 0.06, 0.05, 0.95),
        y: clamp(0.5 - (lat - def.lat) / 0.04, 0.05, 0.95),
      });

      this.plants.forEach((plant) => {
        const { x, y } = toNorm(plant.lat, plant.lng);
        const wrapper = document.createElement("button");
        wrapper.type = "button";
        wrapper.className = `sketch-pin-wrapper ${
          plant.id === this.selectedId ? "is-selected" : ""
        }`;
        wrapper.dataset.nx = x;
        wrapper.dataset.ny = y;
        wrapper.innerHTML = buildPinHTML(plant, plant.id === this.selectedId);
        wrapper.addEventListener("click", (e) => {
          e.stopPropagation();
          if (!this.isTaggingMode) this.onSelectPlant(plant.id);
        });
        this.offlinePinsLayer.appendChild(wrapper);
      });

      if (this.draftLatLng) {
        const { x, y } = toNorm(this.draftLatLng.lat, this.draftLatLng.lng);
        const draftEl = document.createElement("div");
        draftEl.className = "sketch-pin-wrapper is-draft";
        draftEl.dataset.nx = x;
        draftEl.dataset.ny = y;
        draftEl.innerHTML = `<div class="hf-draft-pin"><span>📍</span></div>`;
        this.offlinePinsLayer.appendChild(draftEl);
      }

      this._applyOfflineTransform();
    }

    // ---------- Shared Public Controls ----------
    setTaggingMode(active) {
      this.isTaggingMode = active;
      this.googleContainer.classList.toggle("is-tagging", active);
      this.leafletContainer.classList.toggle("is-tagging", active);
      this.offlineContainer.classList.toggle("is-tagging", active);
      if (this.googleMap) {
        this.googleMap.setOptions({ draggableCursor: active ? "crosshair" : null });
      }
      if (!active) {
        this.clearDraftLocation();
      }
    }

    setDraftLocation(lat, lng) {
      this.draftLatLng = { lat, lng };
      if (this.provider === "google") this._renderGoogleDraftPin();
      else if (this.provider === "leaflet") this._renderLeafletDraftPin();
      else this._renderOfflinePins();
    }

    clearDraftLocation() {
      this.draftLatLng = null;
      if (this.provider === "google") this._renderGoogleDraftPin();
      else if (this.provider === "leaflet") this._renderLeafletDraftPin();
      else this._renderOfflinePins();
    }

    getCenterLatLng() {
      if (this.provider === "google" && this.googleMap) {
        const c = this.googleMap.getCenter();
        return { lat: Number(c.lat().toFixed(5)), lng: Number(c.lng().toFixed(5)) };
      }
      if (this.provider === "leaflet" && this.leafletMap) {
        const c = this.leafletMap.getCenter();
        return { lat: Number(c.lat.toFixed(5)), lng: Number(c.lng.toFixed(5)) };
      }
      const def = getDefaultCenter();
      return { lat: def.lat, lng: def.lng };
    }

    zoomIn() {
      if (this.provider === "google" && this.googleMap) {
        this.googleMap.setZoom((this.googleMap.getZoom() || 12) + 1);
      } else if (this.provider === "leaflet" && this.leafletMap) {
        this.leafletMap.zoomIn();
      } else {
        this.offlineZoom = clamp(this.offlineZoom * 1.2, 0.7, 2.5);
        this._applyOfflineTransform();
      }
    }

    zoomOut() {
      if (this.provider === "google" && this.googleMap) {
        this.googleMap.setZoom(Math.max(2, (this.googleMap.getZoom() || 12) - 1));
      } else if (this.provider === "leaflet" && this.leafletMap) {
        this.leafletMap.zoomOut();
      } else {
        this.offlineZoom = clamp(this.offlineZoom * 0.85, 0.7, 2.5);
        this._applyOfflineTransform();
      }
    }

    recenter() {
      if (this.plants.length > 0) {
        this.fitToPlants(this.plants);
        return;
      }
      const def = getDefaultCenter();
      this.flyToCoords(def.lat, def.lng, def.zoom);
    }

    fitToPlants(plants) {
      if (!plants || plants.length === 0) return;
      if (plants.length === 1) {
        this.flyToCoords(plants[0].lat, plants[0].lng, 16);
        return;
      }
      if (this.provider === "google" && this.googleMap) {
        const bounds = new global.google.maps.LatLngBounds();
        plants.forEach((p) => bounds.extend({ lat: p.lat, lng: p.lng }));
        this.googleMap.fitBounds(bounds, 60);
      } else if (this.provider === "leaflet" && this.leafletMap) {
        const L = global.L;
        const bounds = L.latLngBounds(plants.map((p) => [p.lat, p.lng]));
        this.leafletMap.fitBounds(bounds, { padding: [50, 50], maxZoom: 16 });
      }
    }

    flyToCoords(lat, lng, zoom = 16) {
      if (this.provider === "google" && this.googleMap) {
        this.googleMap.panTo({ lat, lng });
        if (zoom) this.googleMap.setZoom(zoom);
      } else if (this.provider === "leaflet" && this.leafletMap) {
        this.leafletMap.flyTo([lat, lng], zoom, { duration: 0.65 });
      } else {
        this._resetOfflineView();
      }
    }

    flyToPlant(plant) {
      if (!plant) return;
      this.flyToCoords(plant.lat, plant.lng, 17);
    }

    setPlants(plants, selectedId) {
      this.plants = plants;
      this.selectedId = selectedId;
      this._renderPins();
    }

    setSelected(selectedId) {
      this.selectedId = selectedId;
      this._renderPins();
    }

    _renderPins() {
      if (this.provider === "google") this._renderGooglePins();
      else if (this.provider === "leaflet") this._renderLeafletPins();
      else this._renderOfflinePins();
    }
  }

  global.HerbanMapEngine = HerbanMapEngine;
})(window);
