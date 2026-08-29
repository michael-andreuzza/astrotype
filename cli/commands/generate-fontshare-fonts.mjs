import fs from "node:fs";
import path from "node:path";
import { REGISTRY_FONTS_DIR } from "../lib/paths.mjs";
import { ensureDir, writeJson } from "../lib/fs-utils.mjs";

/**
 * Pulled via `astrotypes generate:fonts --provider fontshare` (same entry as Google fonts).
 * Official JSON listing — full catalog (~100 families) in one response.
 */
const FONTSHARE_LIST_URL = "https://api.fontshare.com/v2/fonts";

function weightsFromApiFont(item) {
  const nums = new Set();
  for (const style of item.styles ?? []) {
    const w = style.weight?.weight ?? style.weight?.number;
    if (typeof w === "number" && w > 0 && w !== 0) nums.add(String(Math.trunc(w)));
  }
  if (nums.size === 0 && Array.isArray(item.axes) && item.axes.length > 0) {
    return ["300", "400", "500", "600", "700"];
  }
  if (nums.size === 0) return ["400"];
  return [...nums].sort((a, b) => Number(a) - Number(b));
}

function normalizeCategory(raw) {
  const c = String(raw || "Sans").trim();
  if (!c) return "Sans Serif";
  if (c.toLowerCase() === "sans") return "Sans Serif";
  return c;
}

function readJsonSafe(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch {
    return null;
  }
}

/**
 * Prefer `slug.json` when missing or already Fontshare for this slug.
 * If `slug.json` is taken by Google (etc.), use `{slug}-fontshare.json`.
 */
function resolveRegistryTarget(slug, displayName) {
  const basePath = path.join(REGISTRY_FONTS_DIR, `${slug}.json`);
  if (!fs.existsSync(basePath)) {
    return { filePath: basePath, name: slug };
  }
  const existing = readJsonSafe(basePath);
  if (existing?.font?.provider === "fontshare") {
    const sameSlug = existing.font.slug === slug || existing.name === slug;
    const sameFamily = String(existing.font.family || existing.title) === displayName;
    if (sameSlug || sameFamily) {
      return { filePath: basePath, name: existing.name || slug };
    }
  }
  return {
    filePath: path.join(REGISTRY_FONTS_DIR, `${slug}-fontshare.json`),
    name: `${slug}-fontshare`,
  };
}

function toRegistryEntry(slug, item, registryName) {
  const title = String(item.name || slug).trim() || slug;
  const family = title;
  const publisher = item.publisher?.name;
  const description = publisher
    ? `${title} on Fontshare (${publisher}).`
    : `${title} on Fontshare.`;
  return {
    name: registryName,
    type: "astrotypes:font",
    title,
    description,
    category: normalizeCategory(item.category),
    font: {
      family,
      provider: "fontshare",
      slug,
      variable: `--font-${registryName}`,
      weight: weightsFromApiFont(item),
      subsets: ["latin"],
    },
  };
}

export async function generateFontshareFontsCommand() {
  ensureDir(REGISTRY_FONTS_DIR);

  const response = await fetch(FONTSHARE_LIST_URL);
  if (!response.ok) {
    throw new Error(`Fontshare API failed (${response.status}).`);
  }
  const payload = await response.json();
  const fonts = payload.fonts ?? [];
  if (!Array.isArray(fonts) || fonts.length === 0) {
    console.log("Fontshare API returned no fonts.");
    return;
  }

  let wrote = 0;
  let unchanged = 0;

  for (const item of fonts) {
    const slug = String(item.slug || "").trim();
    if (!slug) continue;
    const title = String(item.name || slug).trim() || slug;
    const { filePath, name: registryName } = resolveRegistryTarget(slug, title);
    const next = toRegistryEntry(slug, item, registryName);

    if (fs.existsSync(filePath)) {
      const prev = readJsonSafe(filePath);
      if (prev && JSON.stringify(prev) === JSON.stringify(next)) {
        unchanged += 1;
        continue;
      }
    }

    writeJson(filePath, next);
    wrote += 1;
  }

  console.log(
    `Fontshare registry: ${fonts.length} families from ${FONTSHARE_LIST_URL}. ${wrote} written/updated, ${unchanged} unchanged.`,
  );
}
