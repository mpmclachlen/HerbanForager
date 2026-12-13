// Free OpenStreetMap geocoding (Photon + Nominatim fallback) with zero API keys
(function (global) {
  function inferZoom(type) {
    const t = String(type || "").toLowerCase();
    if (
      [
        "house",
        "building",
        "address",
        "street",
        "residential",
        "tertiary",
        "secondary",
        "primary",
        "unclassified",
        "footway",
        "path",
        "cycleway",
      ].includes(t)
    ) {
      return 17;
    }
    if (["neighbourhood", "suburb", "quarter", "hamlet", "park"].includes(t)) {
      return 15;
    }
    if (["city", "town", "village", "municipality", "borough"].includes(t)) {
      return 13;
    }
    if (["county", "district"].includes(t)) {
      return 10;
    }
    if (["state", "region", "province"].includes(t)) {
      return 7;
    }
    if (t === "country") {
      return 5;
    }
    return 14;
  }

  function formatPhotonFeature(feature) {
    const coords = feature.geometry && feature.geometry.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) return null;
    const lng = Number(coords[0]);
    const lat = Number(coords[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

    const p = feature.properties || {};
    const streetLine = [p.housenumber, p.street].filter(Boolean).join(" ").trim();
    const primary = p.name || streetLine || p.city || p.town || p.village || p.state || p.country || "Location";

    const contextParts = [];
    if (streetLine && streetLine !== primary) contextParts.push(streetLine);
    const locality = p.city || p.town || p.village || p.county;
    if (locality && locality !== primary) contextParts.push(locality);
    if (p.state && p.state !== primary) contextParts.push(p.state);
    if (p.country && p.country !== primary) contextParts.push(p.country);

    return {
      label: primary,
      subtitle: contextParts.join(", "),
      lat,
      lng,
      zoom: inferZoom(p.osm_value || p.type),
    };
  }

  function formatNominatimItem(item) {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

    const parts = String(item.display_name || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const label = parts[0] || "Location";
    const subtitle = parts.slice(1, 4).join(", ");
    return {
      label,
      subtitle,
      lat,
      lng,
      zoom: inferZoom(item.type || item.addresstype),
    };
  }

  async function fetchWithTimeout(url, timeoutMs = 6000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal });
      return res;
    } finally {
      clearTimeout(timer);
    }
  }

  async function searchPlaces(query) {
    const q = String(query || "").trim();
    if (q.length < 2) return [];

    // 1. Try Photon (OSM-based, fast & CORS-friendly)
    try {
      const res = await fetchWithTimeout(
        `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=5&lang=en`
      );
      if (res.ok) {
        const data = await res.json();
        const features = Array.isArray(data.features) ? data.features : [];
        const mapped = features.map(formatPhotonFeature).filter(Boolean);
        if (mapped.length > 0) return mapped;
      }
    } catch (_) {
      // Fall through to Nominatim
    }

    // 2. Fallback to OpenStreetMap Nominatim
    try {
      const res = await fetchWithTimeout(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
          q
        )}&limit=5&addressdetails=1`
      );
      if (res.ok) {
        const rows = await res.json();
        if (Array.isArray(rows)) {
          return rows.map(formatNominatimItem).filter(Boolean);
        }
      }
    } catch (_) {
      // Offline or rate-limited
    }

    return [];
  }

  async function reverseGeocode(lat, lng) {
    try {
      const res = await fetchWithTimeout(
        `https://photon.komoot.io/reverse?lon=${encodeURIComponent(
          lng
        )}&lat=${encodeURIComponent(lat)}&lang=en`,
        3000
      );
      if (!res.ok) return "";
      const data = await res.json();
      const first = data.features && data.features[0];
      if (!first) return "";
      const p = first.properties || {};
      const streetLine = [p.housenumber, p.street].filter(Boolean).join(" ").trim();
      const locality = p.city || p.town || p.village || p.suburb || "";
      const parts = [streetLine || p.name, locality].filter(Boolean);
      return parts.join(", ");
    } catch (_) {
      return "";
    }
  }

  global.HerbanGeocoder = {
    searchPlaces,
    reverseGeocode,
  };
})(window);
