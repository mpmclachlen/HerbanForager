// Plant taxonomy and autocomplete suggestions for Herban Forager (no placeholder locations)
(function (global) {
  const DEFAULT_VIEW = {
    lat: 39.8283,
    lng: -98.5795,
    zoom: 4,
  };

  function getDefaultCenter() {
    const cfg = global.HERBAN_CONFIG && global.HERBAN_CONFIG.DEFAULT_CENTER;
    if (
      cfg &&
      Number.isFinite(Number(cfg.lat)) &&
      Number.isFinite(Number(cfg.lng))
    ) {
      return {
        lat: Number(cfg.lat),
        lng: Number(cfg.lng),
        zoom: Number.isFinite(Number(cfg.zoom)) ? Number(cfg.zoom) : 13,
      };
    }
    return { ...DEFAULT_VIEW };
  }

  const CATEGORIES = {
    herb: {
      id: "herb",
      label: "Culinary Herbs",
      shortLabel: "Herb",
      color: "#2E7D5B",
      bg: "#E4F2EB",
      emoji: "🌿",
    },
    fruit_tree: {
      id: "fruit_tree",
      label: "Fruit Trees",
      shortLabel: "Fruit Tree",
      color: "#D96B43",
      bg: "#FBECE6",
      emoji: "🍋",
    },
    bush: {
      id: "bush",
      label: "Berries & Bushes",
      shortLabel: "Bush / Berry",
      color: "#7B4B6A",
      bg: "#F3EBF0",
      emoji: "🫐",
    },
    flower: {
      id: "flower",
      label: "Edible Flowers & Teas",
      shortLabel: "Flower / Tea",
      color: "#C48A21",
      bg: "#FBF3DF",
      emoji: "🌼",
    },
  };

  const ACCESS_TYPES = {
    public_row: {
      id: "public_row",
      label: "Public Right-of-Way",
      shortLabel: "Public ROW",
      description: "Sidewalk strip, alley, park border, or municipal easement",
      color: "#1F5E43",
      bg: "#E3F1E9",
    },
    homeowner_shared: {
      id: "homeowner_shared",
      label: "Homeowner Shared",
      shortLabel: "Homeowner Shared",
      description: "Private yard or porch explicitly shared with neighbors",
      color: "#B3532B",
      bg: "#FCECE4",
    },
  };

  const HARVEST_STATUSES = {
    abundant: {
      id: "abundant",
      label: "Ready & Abundant",
      color: "#276749",
      dot: "#38A169",
    },
    moderate: {
      id: "moderate",
      label: "Moderate / Sprouting",
      color: "#975A16",
      dot: "#D69E2E",
    },
    dormant: {
      id: "dormant",
      label: "Out of Season",
      color: "#6B7280",
      dot: "#9CA3AF",
    },
  };

  // Common plant presets for quick tagging & category auto-fill
  const PLANT_SUGGESTIONS = [
    { plantType: "Rosemary", scientificName: "Salvia rosmarinus", category: "herb" },
    { plantType: "Mint", scientificName: "Mentha × piperita", category: "herb" },
    { plantType: "Lavender", scientificName: "Lavandula angustifolia", category: "flower" },
    { plantType: "Thyme", scientificName: "Thymus vulgaris", category: "herb" },
    { plantType: "Sage", scientificName: "Salvia officinalis", category: "herb" },
    { plantType: "Bay Laurel", scientificName: "Laurus nobilis", category: "herb" },
    { plantType: "Fennel", scientificName: "Foeniculum vulgare", category: "herb" },
    { plantType: "Fig", scientificName: "Ficus carica", category: "fruit_tree" },
    { plantType: "Meyer Lemon", scientificName: "Citrus × meyeri", category: "fruit_tree" },
    { plantType: "Apple", scientificName: "Malus domestica", category: "fruit_tree" },
    { plantType: "Plum", scientificName: "Prunus domestica", category: "fruit_tree" },
    { plantType: "Loquat", scientificName: "Eriobotrya japonica", category: "fruit_tree" },
    { plantType: "Blackberry", scientificName: "Rubus armeniacus", category: "bush" },
    { plantType: "Blueberry", scientificName: "Vaccinium corymbosum", category: "bush" },
    { plantType: "Elderberry", scientificName: "Sambucus nigra", category: "bush" },
    { plantType: "Nasturtium", scientificName: "Tropaeolum majus", category: "flower" },
  ];

  // Empty by default: only real user-tagged plants are displayed.
  const INITIAL_PLANTS = [];

  const exported = {
    getDefaultCenter,
    CATEGORIES,
    ACCESS_TYPES,
    HARVEST_STATUSES,
    PLANT_SUGGESTIONS,
    INITIAL_PLANTS,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
  if (global) {
    global.HerbanData = exported;
  }
})(typeof window !== "undefined" ? window : globalThis);
