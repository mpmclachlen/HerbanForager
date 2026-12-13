// Dual Map Engine for Herban Forager:
// 1. Leaflet interactive street map (when Leaflet CDN loads)
// 2. Offline-ready interactive Botanical Neighborhood Sketch map (pan/zoom/flyTo/click-to-pin)
(function (global) {
  const { MAP_BOUNDS, CATEGORIES, ACCESS_TYPES } = global.HerbanData;

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function latLngToNorm(lat, lng) {
    const x =
      (lng - MAP_BOUNDS.minLng) / (MAP_BOUNDS.maxLng - MAP_BOUNDS.minLng);
    const y =
      1 - (lat - MAP_BOUNDS.minLat) / (MAP_BOUNDS.maxLat - MAP_BOUNDS.minLat);
    return { x, y };
  }

  function normToLatLng(x, y) {
    const lng =
      MAP_BOUNDS.minLng + x * (MAP_BOUNDS.maxLng - MAP_BOUNDS.minLng);
    const lat =
      MAP_BOUNDS.minLat + (1 - y) * (MAP_BOUNDS.maxLat - MAP_BOUNDS.minLat);
    return {
      lat: Number(lat.toFixed(5)),
      lng: Number(lng.toFixed(5)),
    };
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

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  class HerbanMapEngine {
    constructor(options) {
      this.leafletContainer = options.leafletContainer;
      this.sketchContainer = options.sketchContainer;
      this.onSelectPlant = options.onSelectPlant || function () {};
      this.onPickLocation = options.onPickLocation || function () {};
      this.onModeChange = options.onModeChange || function () {};

      this.plants = [];
      this.selectedId = null;
      this.isTaggingMode = false;
      this.draftLatLng = null;

      this.leafletAvailable = typeof global.L !== "undefined";
      this.mode = this.leafletAvailable ? "leaflet" : "sketch";

      this.leafletMap = null;
      this.leafletMarkers = new Map();
      this.leafletDraftMarker = null;

      // Sketch map state
      this.sketchWorldWidth = 1400;
      this.sketchWorldHeight = 960;
      this.sketchZoom = 1;
      this.sketchPanX = 0;
      this.sketchPanY = 0;
      this.sketchDragging = false;
      this.sketchMoved = false;
      this.sketchStart = { x: 0, y: 0 };

      this._initSketchMap();
      if (this.leafletAvailable) {
        this._initLeafletMap();
      }
      this.setMode(this.mode);
    }

    _initLeafletMap() {
      const L = global.L;
      this.leafletMap = L.map(this.leafletContainer, {
        center: [MAP_BOUNDS.center.lat, MAP_BOUNDS.center.lng],
        zoom: 15,
        zoomControl: false,
      });

      const tileLayer = L.tileLayer(
        "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png",
        {
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; CARTO',
          subdomains: "abcd",
          maxZoom: 19,
        }
      );

      let tileErrors = 0;
      tileLayer.on("tileerror", () => {
        tileErrors += 1;
        // Automatically switch to offline botanical sketch map if network tiles fail
        if (tileErrors >= 4 && this.mode === "leaflet") {
          this.setMode("sketch");
        }
      });

      tileLayer.addTo(this.leafletMap);

      this.leafletMap.on("click", (e) => {
        if (!this.isTaggingMode) return;
        const lat = Number(e.latlng.lat.toFixed(5));
        const lng = Number(e.latlng.lng.toFixed(5));
        this.setDraftLocation(lat, lng);
        this.onPickLocation({ lat, lng });
      });
    }

    _initSketchMap() {
      const root = this.sketchContainer;
      root.innerHTML = `
        <div class="sketch-stage" id="sketchStage">
          <svg class="sketch-svg" viewBox="0 0 1400 960" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <pattern id="gridDots" width="40" height="40" patternUnits="userSpaceOnUse">
                <circle cx="20" cy="20" r="1" fill="#D5DDD2" />
              </pattern>
              <linearGradient id="creekGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#B9DCE2" />
                <stop offset="100%" stop-color="#A4CFD8" />
              </linearGradient>
            </defs>

            <!-- Paper terrain -->
            <rect width="1400" height="960" fill="#F2EFE7" />
            <rect width="1400" height="960" fill="url(#gridDots)" />

            <!-- Laurelhurst Park (Top-Right) -->
            <path d="M 930 40 Q 1140 25 1350 65 L 1365 360 Q 1160 390 950 320 Z" fill="#DCEAD5" stroke="#BFD6B4" stroke-width="2" />
            <circle cx="1030" cy="145" r="28" fill="#C9DFBE" />
            <circle cx="1095" cy="180" r="22" fill="#C1D9B5" />
            <circle cx="1220" cy="140" r="34" fill="#C9DFBE" />
            <circle cx="1285" cy="240" r="26" fill="#C1D9B5" />
            <text x="1135" y="210" class="sketch-park-label">LAURELHURST MEADOW</text>

            <!-- Alder Creek Greenway (Right-Lower) -->
            <path d="M 1290 350 C 1220 490, 1265 650, 1145 920" fill="none" stroke="#DCEAD5" stroke-width="76" stroke-linecap="round" />
            <path d="M 1290 350 C 1220 490, 1265 650, 1145 920" fill="none" stroke="url(#creekGrad)" stroke-width="18" stroke-linecap="round" />
            <text x="1185" y="645" transform="rotate(-74 1185 645)" class="sketch-water-label">Alder Creek Greenway</text>

            <!-- Residential blocks with subtle lot outlines -->
            <g class="sketch-blocks" fill="#EAE4D7" stroke="#DFD7C6" stroke-width="1.5">
              <rect x="75" y="75" width="230" height="145" rx="8" />
              <rect x="345" y="75" width="250" height="145" rx="8" />
              <rect x="635" y="75" width="250" height="145" rx="8" />

              <rect x="75" y="265" width="230" height="165" rx="8" />
              <rect x="345" y="265" width="250" height="165" rx="8" />
              <rect x="635" y="265" width="250" height="165" rx="8" />

              <rect x="75" y="480" width="230" height="165" rx="8" />
              <rect x="345" y="480" width="250" height="165" rx="8" />
              <rect x="635" y="480" width="250" height="165" rx="8" />
              <rect x="925" y="420" width="210" height="225" rx="8" />

              <rect x="75" y="695" width="230" height="175" rx="8" />
              <rect x="345" y="695" width="250" height="175" rx="8" />
              <rect x="635" y="695" width="250" height="175" rx="8" />
              <rect x="925" y="695" width="180" height="175" rx="8" />
            </g>

            <!-- Public Right-of-Way / Sidewalk Easement Strips -->
            <g fill="none" stroke="#CFE3C8" stroke-width="8" stroke-dasharray="10 6" opacity="0.9">
              <line x1="40" y1="242" x2="910" y2="242" />
              <line x1="40" y1="455" x2="1170" y2="455" />
              <line x1="40" y1="670" x2="1130" y2="670" />
              <line x1="325" y1="45" x2="325" y2="915" />
              <line x1="615" y1="45" x2="615" y2="915" />
              <line x1="905" y1="45" x2="905" y2="915" />
            </g>

            <!-- Main Streets -->
            <g fill="none" stroke="#FFFFFF" stroke-linecap="round">
              <line x1="25" y1="242" x2="1375" y2="242" stroke-width="22" />
              <line x1="25" y1="455" x2="1375" y2="455" stroke-width="26" />
              <line x1="25" y1="670" x2="1375" y2="670" stroke-width="22" />
              <line x1="25" y1="895" x2="1375" y2="895" stroke-width="24" />

              <line x1="55" y1="25" x2="55" y2="935" stroke-width="20" />
              <line x1="325" y1="25" x2="325" y2="935" stroke-width="22" />
              <line x1="615" y1="25" x2="615" y2="935" stroke-width="24" />
              <line x1="905" y1="25" x2="905" y2="935" stroke-width="22" />
            </g>

            <!-- Pollinator Traffic Circle -->
            <circle cx="615" cy="145" r="24" fill="#DCEAD5" stroke="#FFFFFF" stroke-width="6" />
            <circle cx="615" cy="145" r="10" fill="#A9C89A" />

            <!-- Street Labels -->
            <g class="sketch-street-label">
              <text x="180" y="247">SE BELMONT ST</text>
              <text x="160" y="460">SE HAWTHORNE BLVD (PUBLIC ROW CORRIDOR)</text>
              <text x="180" y="675">SE SALMON ST</text>
              <text x="180" y="900">SE DIVISION ST</text>

              <text x="330" y="380" transform="rotate(-90 330 380)">SE 24TH AVE</text>
              <text x="620" y="380" transform="rotate(-90 620 380)">SE 30TH AVE</text>
              <text x="910" y="560" transform="rotate(-90 910 560)">SE 36TH AVE</text>
            </g>

            <!-- Compass Rose -->
            <g transform="translate(88, 845)" opacity="0.65">
              <circle cx="0" cy="0" r="22" fill="#FAF7F2" stroke="#9CAF9C" stroke-width="1.5" />
              <polygon points="0,-16 5,2 0,-2 -5,2" fill="#2E7D5B" />
              <polygon points="0,16 5,-2 0,2 -5,-2" fill="#C4B9A5" />
              <text x="0" y="-26" text-anchor="middle" font-size="10" font-weight="700" fill="#355245">N</text>
            </g>
          </svg>
        </div>
        <div class="sketch-pins-layer" id="sketchPinsLayer"></div>
        <div class="sketch-attribution">Illustrated Neighborhood Map &middot; Public ROW strips shown in soft sage</div>
      `;

      this.sketchStage = root.querySelector("#sketchStage");
      this.sketchPinsLayer = root.querySelector("#sketchPinsLayer");

      // Center initial pan based on container dimensions
      requestAnimationFrame(() => this.resetSketchView());

      root.addEventListener("pointerdown", (e) => {
        if (e.target.closest(".sketch-pin-wrapper")) return;
        this.sketchDragging = true;
        this.sketchMoved = false;
        this.sketchStart = { x: e.clientX, y: e.clientY };
        root.classList.add("is-grabbing");
      });

      window.addEventListener("pointermove", (e) => {
        if (!this.sketchDragging || this.mode !== "sketch") return;
        const dx = e.clientX - this.sketchStart.x;
        const dy = e.clientY - this.sketchStart.y;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
          this.sketchMoved = true;
        }
        this.sketchStart = { x: e.clientX, y: e.clientY };
        this.sketchPanX += dx;
        this.sketchPanY += dy;
        this._clampSketchPan();
        this._applySketchTransform();
      });

      window.addEventListener("pointerup", (e) => {
        if (!this.sketchDragging) return;
        this.sketchDragging = false;
        root.classList.remove("is-grabbing");

        if (!this.sketchMoved && this.isTaggingMode && this.mode === "sketch") {
          if (e.target.closest(".sketch-container") && !e.target.closest(".sketch-pin-wrapper")) {
            const rect = root.getBoundingClientRect();
            const px = e.clientX - rect.left;
            const py = e.clientY - rect.top;
            const normX = (px - this.sketchPanX) / (this.sketchWorldWidth * this.sketchZoom);
            const normY = (py - this.sketchPanY) / (this.sketchWorldHeight * this.sketchZoom);
            const coords = normToLatLng(clamp(normX, 0.02, 0.98), clamp(normY, 0.02, 0.98));
            this.setDraftLocation(coords.lat, coords.lng);
            this.onPickLocation(coords);
          }
        }
      });

      root.addEventListener(
        "wheel",
        (e) => {
          if (this.mode !== "sketch") return;
          e.preventDefault();
          const rect = root.getBoundingClientRect();
          const mouseX = e.clientX - rect.left;
          const mouseY = e.clientY - rect.top;
          const factor = e.deltaY < 0 ? 1.12 : 0.89;
          this._zoomSketchAt(factor, mouseX, mouseY);
        },
        { passive: false }
      );
    }

    _clampSketchPan() {
      const rect = this.sketchContainer.getBoundingClientRect();
      const w = this.sketchWorldWidth * this.sketchZoom;
      const h = this.sketchWorldHeight * this.sketchZoom;

      if (w <= rect.width) {
        this.sketchPanX = (rect.width - w) / 2;
      } else {
        this.sketchPanX = clamp(this.sketchPanX, rect.width - w - 40, 40);
      }

      if (h <= rect.height) {
        this.sketchPanY = (rect.height - h) / 2;
      } else {
        this.sketchPanY = clamp(this.sketchPanY, rect.height - h - 40, 40);
      }
    }

    _zoomSketchAt(factor, cx, cy) {
      const prevZoom = this.sketchZoom;
      const nextZoom = clamp(prevZoom * factor, 0.72, 2.6);
      const ratio = nextZoom / prevZoom;
      this.sketchPanX = cx - (cx - this.sketchPanX) * ratio;
      this.sketchPanY = cy - (cy - this.sketchPanY) * ratio;
      this.sketchZoom = nextZoom;
      this._clampSketchPan();
      this._applySketchTransform();
    }

    _applySketchTransform() {
      const w = this.sketchWorldWidth * this.sketchZoom;
      const h = this.sketchWorldHeight * this.sketchZoom;
      this.sketchStage.style.width = `${w}px`;
      this.sketchStage.style.height = `${h}px`;
      this.sketchStage.style.transform = `translate3d(${this.sketchPanX}px, ${this.sketchPanY}px, 0)`;

      // Position all pins crisply in container space
      const wrappers = this.sketchPinsLayer.querySelectorAll(".sketch-pin-wrapper");
      wrappers.forEach((el) => {
        const nx = parseFloat(el.dataset.nx);
        const ny = parseFloat(el.dataset.ny);
        const x = this.sketchPanX + nx * w;
        const y = this.sketchPanY + ny * h;
        el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      });
    }

    resetSketchView() {
      const rect = this.sketchContainer.getBoundingClientRect();
      const fitZoom = Math.max(
        rect.width / this.sketchWorldWidth,
        rect.height / this.sketchWorldHeight,
        0.92
      );
      this.sketchZoom = clamp(fitZoom, 0.85, 1.25);
      this.sketchPanX = (rect.width - this.sketchWorldWidth * this.sketchZoom) / 2;
      this.sketchPanY = (rect.height - this.sketchWorldHeight * this.sketchZoom) / 2;
      this._clampSketchPan();
      this._applySketchTransform();
    }

    setMode(mode) {
      if (mode === "leaflet" && !this.leafletAvailable) {
        mode = "sketch";
      }
      this.mode = mode;

      if (mode === "leaflet") {
        this.leafletContainer.classList.remove("is-hidden");
        this.sketchContainer.classList.add("is-hidden");
        if (this.leafletMap) {
          setTimeout(() => this.leafletMap.invalidateSize(), 60);
        }
      } else {
        this.leafletContainer.classList.add("is-hidden");
        this.sketchContainer.classList.remove("is-hidden");
        this.resetSketchView();
      }
      this.onModeChange(this.mode);
    }

    setTaggingMode(active) {
      this.isTaggingMode = active;
      this.leafletContainer.classList.toggle("is-tagging", active);
      this.sketchContainer.classList.toggle("is-tagging", active);
      if (!active) {
        this.clearDraftLocation();
      }
    }

    setDraftLocation(lat, lng) {
      this.draftLatLng = { lat, lng };
      if (this.leafletMap) {
        const L = global.L;
        if (this.leafletDraftMarker) {
          this.leafletDraftMarker.setLatLng([lat, lng]);
        } else {
          const icon = L.divIcon({
            className: "hf-leaflet-icon",
            html: `<div class="hf-draft-pin"><span>📍</span></div>`,
            iconSize: [36, 44],
            iconAnchor: [18, 42],
          });
          this.leafletDraftMarker = L.marker([lat, lng], { icon }).addTo(this.leafletMap);
        }
      }
      this._renderSketchPins();
    }

    clearDraftLocation() {
      this.draftLatLng = null;
      if (this.leafletDraftMarker && this.leafletMap) {
        this.leafletMap.removeLayer(this.leafletDraftMarker);
        this.leafletDraftMarker = null;
      }
      this._renderSketchPins();
    }

    getCenterLatLng() {
      if (this.mode === "leaflet" && this.leafletMap) {
        const c = this.leafletMap.getCenter();
        return { lat: Number(c.lat.toFixed(5)), lng: Number(c.lng.toFixed(5)) };
      }
      const rect = this.sketchContainer.getBoundingClientRect();
      const nx = (rect.width / 2 - this.sketchPanX) / (this.sketchWorldWidth * this.sketchZoom);
      const ny = (rect.height / 2 - this.sketchPanY) / (this.sketchWorldHeight * this.sketchZoom);
      return normToLatLng(clamp(nx, 0.05, 0.95), clamp(ny, 0.05, 0.95));
    }

    zoomIn() {
      if (this.mode === "leaflet" && this.leafletMap) {
        this.leafletMap.zoomIn();
      } else {
        const rect = this.sketchContainer.getBoundingClientRect();
        this._zoomSketchAt(1.22, rect.width / 2, rect.height / 2);
      }
    }

    zoomOut() {
      if (this.mode === "leaflet" && this.leafletMap) {
        this.leafletMap.zoomOut();
      } else {
        const rect = this.sketchContainer.getBoundingClientRect();
        this._zoomSketchAt(0.82, rect.width / 2, rect.height / 2);
      }
    }

    recenter() {
      if (this.mode === "leaflet" && this.leafletMap) {
        this.leafletMap.flyTo([MAP_BOUNDS.center.lat, MAP_BOUNDS.center.lng], 15, {
          duration: 0.6,
        });
      } else {
        this.resetSketchView();
      }
    }

    flyToCoords(lat, lng, zoom = 16) {
      if (this.mode === "leaflet" && this.leafletMap) {
        this.leafletMap.flyTo([lat, lng], zoom, { duration: 0.7 });
      } else {
        const rect = this.sketchContainer.getBoundingClientRect();
        const { x, y } = latLngToNorm(lat, lng);
        this.sketchZoom = Math.max(this.sketchZoom, 1.25);
        this.sketchPanX = rect.width / 2 - x * this.sketchWorldWidth * this.sketchZoom;
        this.sketchPanY = rect.height / 2 - y * this.sketchWorldHeight * this.sketchZoom;
        this._clampSketchPan();
        this._applySketchTransform();
      }
    }

    flyToPlant(plant) {
      if (!plant) return;
      this.flyToCoords(plant.lat, plant.lng, 16);
    }

    setPlants(plants, selectedId) {
      this.plants = plants;
      this.selectedId = selectedId;
      this._renderLeafletPins();
      this._renderSketchPins();
    }

    setSelected(selectedId) {
      this.selectedId = selectedId;
      this._renderLeafletPins();
      this._renderSketchPins();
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
    }

    _renderSketchPins() {
      if (!this.sketchPinsLayer) return;
      this.sketchPinsLayer.innerHTML = "";

      this.plants.forEach((plant) => {
        const { x, y } = latLngToNorm(plant.lat, plant.lng);
        if (x < -0.05 || x > 1.05 || y < -0.05 || y > 1.05) return;
        const wrapper = document.createElement("button");
        wrapper.type = "button";
        wrapper.className = `sketch-pin-wrapper ${
          plant.id === this.selectedId ? "is-selected" : ""
        }`;
        wrapper.dataset.nx = x;
        wrapper.dataset.ny = y;
        wrapper.setAttribute(
          "aria-label",
          `${plant.title} (${plant.plantType}) - ${ACCESS_TYPES[plant.accessType].label}`
        );
        wrapper.innerHTML = buildPinHTML(plant, plant.id === this.selectedId);
        wrapper.addEventListener("click", (e) => {
          e.stopPropagation();
          if (!this.isTaggingMode) {
            this.onSelectPlant(plant.id);
          }
        });
        this.sketchPinsLayer.appendChild(wrapper);
      });

      if (this.draftLatLng) {
        const { x, y } = latLngToNorm(this.draftLatLng.lat, this.draftLatLng.lng);
        const draftEl = document.createElement("div");
        draftEl.className = "sketch-pin-wrapper is-draft";
        draftEl.dataset.nx = x;
        draftEl.dataset.ny = y;
        draftEl.innerHTML = `<div class="hf-draft-pin"><span>📍</span></div>`;
        this.sketchPinsLayer.appendChild(draftEl);
      }

      this._applySketchTransform();
    }
  }

  global.HerbanMapEngine = HerbanMapEngine;
})(window);
