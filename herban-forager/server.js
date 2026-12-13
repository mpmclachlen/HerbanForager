const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { INITIAL_PLANTS } = require("./data.js");

const PORT = process.env.PORT || 4173;
const ROOT = __dirname;
const DATA_FILE = path.join(ROOT, "local-plants.json");

const ALLOWED_CATEGORIES = new Set(["herb", "fruit_tree", "bush", "flower"]);
const ALLOWED_ACCESS = new Set(["public_row", "homeowner_shared"]);
const ALLOWED_STATUSES = new Set(["abundant", "moderate", "dormant"]);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

function readPlantsStore() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, "utf8");
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.error("Failed reading local-plants.json, reinitializing:", err.message);
  }
  const seeded = INITIAL_PLANTS.map((p) => ({ ...p }));
  writePlantsStore(seeded);
  return seeded;
}

function writePlantsStore(plants) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(plants, null, 2), "utf8");
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(payload));
}

function readRequestBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error("Payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

function sanitizePlantPayload(body) {
  const plantType = String(body.plantType || "").trim().slice(0, 80);
  const title = String(body.title || "").trim().slice(0, 120);
  const addressHint = String(body.addressHint || "").trim().slice(0, 160);
  const lat = Number(body.lat);
  const lng = Number(body.lng);

  if (!plantType || !title || !addressHint) {
    return { error: "plantType, title, and addressHint are required." };
  }
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return { error: "Valid latitude (-90 to 90) is required." };
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    return { error: "Valid longitude (-180 to 180) is required." };
  }

  const category = ALLOWED_CATEGORIES.has(body.category) ? body.category : "herb";
  const accessType = ALLOWED_ACCESS.has(body.accessType) ? body.accessType : "public_row";
  const status = ALLOWED_STATUSES.has(body.status) ? body.status : "abundant";

  const isHomeowner = accessType === "homeowner_shared";
  const ownerInfo =
    isHomeowner && body.ownerInfo
      ? {
          name: String(body.ownerInfo.name || "Neighborhood Host").trim().slice(0, 80),
          rule: String(
            body.ownerInfo.rule || "Please harvest respectfully from accessible area."
          )
            .trim()
            .slice(0, 240),
        }
      : null;

  return {
    plant: {
      id: `hf-${randomUUID()}`,
      plantType: plantType.charAt(0).toUpperCase() + plantType.slice(1),
      title,
      scientificName: String(body.scientificName || "").trim().slice(0, 120),
      category,
      accessType,
      status,
      lat: Number(lat.toFixed(5)),
      lng: Number(lng.toFixed(5)),
      addressHint,
      description: String(body.description || "Tagged by a community forager.")
        .trim()
        .slice(0, 1000),
      harvestTips: String(
        body.harvestTips || "Use clean snips and take no more than 1/3 of available growth."
      )
        .trim()
        .slice(0, 500),
      ownerInfo,
      season: String(body.season || "Seasonal").trim().slice(0, 80),
      verifiedCount: 1,
      lastVerified: "Just now",
      addedBy: String(body.addedBy || "Community Forager").trim().slice(0, 80),
      createdAt: new Date().toISOString(),
    },
  };
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || "/").split("?")[0];
  const method = (req.method || "GET").toUpperCase();

  // API Routes
  if (urlPath === "/api/health" && method === "GET") {
    return sendJson(res, 200, { ok: true });
  }

  if (urlPath === "/api/plants" && method === "GET") {
    return sendJson(res, 200, readPlantsStore());
  }

  if (urlPath === "/api/plants" && method === "POST") {
    try {
      const body = await readRequestBody(req);
      const { plant, error } = sanitizePlantPayload(body);
      if (error) return sendJson(res, 400, { error });

      const plants = readPlantsStore();
      plants.unshift(plant);
      writePlantsStore(plants);
      return sendJson(res, 201, plant);
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  const verifyMatch = urlPath.match(/^\/api\/plants\/([^/]+)\/verify$/);
  if (verifyMatch && method === "POST") {
    const id = decodeURIComponent(verifyMatch[1]);
    const plants = readPlantsStore();
    const plant = plants.find((p) => p.id === id);
    if (!plant) return sendJson(res, 404, { error: "Plant spot not found" });

    plant.verifiedCount = Number(plant.verifiedCount || 0) + 1;
    plant.lastVerified = "Just now";
    plant.status = "abundant";
    writePlantsStore(plants);
    return sendJson(res, 200, plant);
  }

  // Static File Serving
  const relPath = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
  const filePath = path.resolve(ROOT, relPath);

  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  // Prevent exposing local-plants.json directly as a static file if someone guesses the path
  if (path.basename(filePath) === "local-plants.json") {
    res.writeHead(404);
    res.end("Not Found");
    return;
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(err.code === "ENOENT" ? 404 : 500);
      res.end(err.code === "ENOENT" ? "Not Found" : "Server Error");
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
    res.end(content);
  });
});

// Seed local-plants.json on startup if not present
readPlantsStore();

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Herban Forager running at http://127.0.0.1:${PORT}`);
});
