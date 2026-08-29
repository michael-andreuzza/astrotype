import fs from "node:fs";
import path from "node:path";
import { FONTSHARE_PAIR_ALLOWLIST } from "../data/fontshare-pairs-allowlist.mjs";
import { PAIRING_RECIPES } from "../data/pairing-recipes.mjs";
import { REGISTRY_FONTS_DIR, REGISTRY_PAIRINGS_DIR } from "../lib/paths.mjs";
import { listJsonFiles, readJson, writeJson } from "../lib/fs-utils.mjs";

/** Same curated list used by `generate:candidates` (one-word pairing slugs). */
const SINGLE_WORD_POOL = (() => {
  const raw = `
    abalone acacia agate aileron alchemy alpine amber anchor anvil apex aria atlas aurora
    azimuth badger barley basil beacon birch bison blackboard blizzard bluebird briar
    bronze brook brushwood butte caldera canvas cardinal cedar chalk chisel citadel
    cobalt comet compass coral corbel cormorant crag crescent crowbar crystal cypress
    delta denim desert dune eagle eddy elm ember equinox falcon fathom fern finch fjord
    flint fogbank forge fossil frost galaxy garnet gecko glacier glen glyph granite
    graphite grebe grove gull harbor harvest haven hawthorn hazel heath heron hoarfrost
    horizon ibis inkwell iris islet ivory jade jasper jetty kestrel kiln lagoon lark
    latitude laurel ledger lichen lighthouse limestone lotus lumen lunar lynx magnet
    malachite maple marble marlin meridian meteor mica midnight millet mist mongoose
    monsoon moor mosaic moss narwhal nebula nettle nexus nickel nightshade nutmeg oak
    obsidian ocelot octagon onyx opal orbit osprey otter oxbow oyster parchment patina
    pearl pelican peridot petrel phoenix pigeon pine pivot plenum plumage polaris pollen
    porpoise prairie prism prow pulsar quarry quartz quill raven reef rhodium rialto
    ridge riptide riverbed roadrunner robin sage sandstone sapphire scoria scree seabird
    sequoia serpent shale shoal sienna signal silverfin skylark slate sleet snowdrift
    solstice sorrel sparrow spinel spruce stalactite stalagmite starling steeple
    stratus summit sundial sunstone surf swale swift talon tanager teak tempest thistle
    thorn tide timberline topaz tor tourmaline trailhead trove tundra turnstone twilight
    urchin vale valley vellum vertex viper vireo vortex wasp watershed waypoint westerly
    whimbrel wildrice willow windlass windshear winter wren yarrow zenith zircon zephyr
  `
    .trim()
    .split(/\s+/)
    .map((w) => w.toLowerCase().replace(/[^a-z]/g, ""))
    .filter(Boolean);
  return [...new Set(raw)].sort((a, b) => a.localeCompare(b));
})();

/** Recipe `name`s that are also in `SINGLE_WORD_POOL` — never assign these slugs to Fontshare API pairings. */
const RECIPE_NAMES_IN_POOL = new Set(
  PAIRING_RECIPES.map((r) => r.name).filter((n) => SINGLE_WORD_POOL.includes(n)),
);

const FONTSHARE_PAIRS_URL = "https://api.fontshare.com/v2/fonts/pairs";
const PAIRS_PAGE_URL = "https://www.fontshare.com/pairs";
const FONTSHARE_SOURCE = "fontshare-pairs";

/** Earlier hand-authored Fontshare-led pairings (single-word slugs); replaced by API sync. */
const LEGACY_FONTSHARE_LED = new Set([
  "opaline",
  "verso",
  "kinetic",
  "quarry",
  "summit",
  "velvet",
  "wisp",
  "rivulet",
  "nimbus",
  "petal",
  "trove",
  "flax",
  "quince",
  "cipher",
]);

/**
 * Map Fontshare API font slug → registry `name` (used in `fonts.heading` / `fonts.body`).
 * Prefers `*-fontshare.json` when present, otherwise any `slug.json` (e.g. Google Fonts).
 */
function resolvePairFontRegistryName(slug) {
  if (!slug) return null;
  const altPath = path.join(REGISTRY_FONTS_DIR, `${slug}-fontshare.json`);
  if (fs.existsSync(altPath)) {
    const n = readJson(altPath).name;
    return typeof n === "string" && n.trim() ? n.trim() : null;
  }
  const basePath = path.join(REGISTRY_FONTS_DIR, `${slug}.json`);
  if (!fs.existsSync(basePath)) return null;
  const n = readJson(basePath).name;
  return typeof n === "string" && n.trim() ? n.trim() : null;
}

/**
 * `{heading}-{body}` shape for optional `aliases` (install command stays single-word `name`).
 */
function descriptivePairingSlug(heading, body) {
  const s = (x) =>
    String(x || "")
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");
  const h = s(heading);
  const b = s(body);
  if (!h || !b) return "";
  return `${h}-${b}`;
}

/** One invented word per Fontshare API row (same pool as `generate:candidates`). */
function allocateFontshareSlug({ taken, availablePool, poolCursor }) {
  while (poolCursor.i < availablePool.length) {
    const w = availablePool[poolCursor.i++];
    if (!w || taken.has(w)) continue;
    return w;
  }
  throw new Error(
    "No free one-word slugs for Fontshare pairs. Add names to SINGLE_WORD_POOL or remove pairings.",
  );
}

/** Stable key so re-sync keeps slug aliases for the same heading/body. */
function tripleKey(heading, body) {
  return `${heading}|${body}`;
}

function normalizePairingCategory(raw) {
  const c = String(raw || "sans-serif")
    .toLowerCase()
    .replace(/\s+/g, "-")
    .trim();
  if (!c) return "sans-serif";
  if (c.includes("serif") && !c.includes("sans")) return "serif";
  return "sans-serif";
}

function inferCategoryFromFontName(registryFontName) {
  const file = path.join(REGISTRY_FONTS_DIR, `${registryFontName}.json`);
  if (!fs.existsSync(file)) return "sans-serif";
  try {
    const j = readJson(file);
    return normalizePairingCategory(j.category);
  } catch {
    return "sans-serif";
  }
}

function isFontshareSyncedPairing(entry) {
  if (!entry || typeof entry !== "object") return false;
  if (entry.meta?.source === FONTSHARE_SOURCE) return true;
  const d = String(entry.description || "");
  return d.includes("Official pairing from Fontshare Pairs");
}

function buildPairingRecord({
  id,
  name,
  aliases,
  heading,
  body,
  headlineTitle,
  bodyTitle,
  previewText,
}) {
  const category = inferCategoryFromFontName(heading);
  const description = `Official pairing from Fontshare Pairs — ${headlineTitle} with ${bodyTitle}. ${PAIRS_PAGE_URL}`;
  const title = `${headlineTitle} + ${bodyTitle} - ${heading} + ${body}`;
  return {
    id,
    name,
    aliases,
    type: "astrotypes:pairing",
    title,
    description,
    category,
    fonts: {
      heading,
      body,
    },
    tokens: {
      "--font-heading": `var(--font-${heading})`,
      "--font-body": `var(--font-${body})`,
    },
    typography: {
      h1: {
        "font-size": "2.25rem",
        "line-height": "1.2",
        "letter-spacing": "-0.02em",
        "font-weight": "700",
      },
      h2: {
        "font-size": "1.875rem",
        "line-height": "1.25",
        "letter-spacing": "-0.015em",
        "font-weight": "600",
      },
      h3: {
        "font-size": "1.5rem",
        "line-height": "1.3",
        "letter-spacing": "-0.01em",
        "font-weight": "600",
      },
      body: {
        "font-size": "1rem",
        "line-height": "1.65",
        "font-weight": "400",
      },
    },
    css: {
      ":root": {
        "--font-heading": `var(--font-${heading})`,
        "--font-body": `var(--font-${body})`,
      },
      "h1, h2, h3, h4, h5, h6": {
        "font-family": "var(--font-heading)",
      },
      "body, p": {
        "font-family": "var(--font-body)",
      },
    },
    meta: {
      source: FONTSHARE_SOURCE,
      mood: ["clean"],
      useCase: ["web", "branding"],
      preview: previewText || "The quick brown fox jumps over the lazy dog.",
    },
  };
}

export async function syncFontsharePairsCommand() {
  /** Heading|body key -> prior `name` slug (for aliases / old URLs) */
  const priorFontshareSlugByTriple = new Map();
  let removedPrior = 0;
  for (const fileName of listJsonFiles(REGISTRY_PAIRINGS_DIR)) {
    const filePath = path.join(REGISTRY_PAIRINGS_DIR, fileName);
    let entry;
    try {
      entry = readJson(filePath);
    } catch {
      continue;
    }
    if (!isFontshareSyncedPairing(entry)) continue;
    const h = entry?.fonts?.heading;
    const b = entry?.fonts?.body;
    const nm = typeof entry?.name === "string" ? entry.name.trim() : "";
    if (h && b && nm) {
      const key = tripleKey(h, b);
      if (!priorFontshareSlugByTriple.has(key)) priorFontshareSlugByTriple.set(key, nm);
    }
    fs.unlinkSync(filePath);
    removedPrior += 1;
  }
  if (removedPrior > 0) {
    console.log(`Removed ${removedPrior} prior Fontshare-synced pairing entr${removedPrior === 1 ? "y" : "ies"}.`);
  }

  /** Slug (registry heading/body name) -> legacy shortlink slugs to keep as aliases */
  const aliasByTriple = new Map();
  for (const slug of LEGACY_FONTSHARE_LED) {
    const file = path.join(REGISTRY_PAIRINGS_DIR, `${slug}.json`);
    if (!fs.existsSync(file)) continue;
    const prior = readJson(file);
    const h = prior?.fonts?.heading;
    const b = prior?.fonts?.body;
    if (!h || !b) continue;
    const key = tripleKey(h, b);
    if (!aliasByTriple.has(key)) aliasByTriple.set(key, new Set());
    const set = aliasByTriple.get(key);
    set.add(slug);
    for (const a of prior.aliases || []) {
      if (typeof a === "string" && a.trim()) set.add(a.trim());
    }
  }

  for (const slug of LEGACY_FONTSHARE_LED) {
    const file = path.join(REGISTRY_PAIRINGS_DIR, `${slug}.json`);
    if (fs.existsSync(file)) fs.unlinkSync(file);
  }

  const response = await fetch(FONTSHARE_PAIRS_URL);
  if (!response.ok) {
    throw new Error(`Fontshare pairs API failed (${response.status}).`);
  }
  const payload = await response.json();
  const fontPairs = payload.font_pairs ?? [];
  if (!Array.isArray(fontPairs) || fontPairs.length === 0) {
    console.log("Fontshare pairs API returned no pairs.");
    return;
  }

  const taken = new Set(
    listJsonFiles(REGISTRY_PAIRINGS_DIR).map((f) => f.slice(0, -5)),
  );
  const available = SINGLE_WORD_POOL.filter(
    (w) => !taken.has(w) && !RECIPE_NAMES_IN_POOL.has(w),
  );

  const sorted = [...fontPairs].sort((a, b) => {
    const ah = a.headline_font_family.slug;
    const bh = b.headline_font_family.slug;
    if (ah !== bh) return ah.localeCompare(bh);
    return a.body_font_family.slug.localeCompare(b.body_font_family.slug);
  });

  const allowlist =
    FONTSHARE_PAIR_ALLOWLIST instanceof Set && FONTSHARE_PAIR_ALLOWLIST.size > 0
      ? FONTSHARE_PAIR_ALLOWLIST
      : null;

  /** How many rows we will actually write (after skip-resolve). */
  let rowCount = 0;
  for (const fp of sorted) {
    const hs = fp.headline_font_family?.slug;
    const bs = fp.body_font_family?.slug;
    if (!hs || !bs) continue;
    const apiKey = `${hs}|${bs}`;
    if (allowlist && !allowlist.has(apiKey)) continue;
    const heading = resolvePairFontRegistryName(hs);
    const body = resolvePairFontRegistryName(bs);
    if (heading && body) rowCount++;
  }
  if (available.length < rowCount) {
    throw new Error(
      `Not enough free one-word slugs (${available.length}) for ${rowCount} Fontshare pairs (recipe-reserved pool words excluded). Expand SINGLE_WORD_POOL or remove pairings.`,
    );
  }

  const poolCursor = { i: 0 };
  let wrote = 0;
  for (const fp of sorted) {
    const hs = fp.headline_font_family?.slug;
    const bs = fp.body_font_family?.slug;
    if (!hs || !bs) continue;
    const apiKey = `${hs}|${bs}`;
    if (allowlist && !allowlist.has(apiKey)) continue;
    const heading = resolvePairFontRegistryName(hs);
    const body = resolvePairFontRegistryName(bs);
    if (!heading || !body) {
      console.warn(`Skipping ${hs} + ${bs}: resolve registry font names failed.`);
      continue;
    }

    const key = tripleKey(heading, body);
    const priorSlug = priorFontshareSlugByTriple.get(key);
    const aliasSet = new Set();
    for (const a of aliasByTriple.get(key) || []) {
      if (typeof a === "string" && a.trim()) aliasSet.add(a.trim());
    }
    if (priorSlug) aliasSet.add(priorSlug);

    const desc = descriptivePairingSlug(heading, body);
    if (desc && !taken.has(desc)) aliasSet.add(desc);

    const name = allocateFontshareSlug({
      taken,
      availablePool: available,
      poolCursor,
    });
    taken.add(name);
    aliasSet.delete(name);
    const legacyAliases = [...aliasSet].filter(
      (a) => a && a !== name && !taken.has(a),
    );

    const headlineTitle = fp.headline_font_family?.name || hs;
    const bodyTitle = fp.body_font_family?.name || bs;
    const preview =
      typeof fp.headline_text === "string" && fp.headline_text.trim()
        ? fp.headline_text.trim().slice(0, 140)
        : undefined;

    const record = buildPairingRecord({
      id: fp.id,
      name,
      aliases: legacyAliases,
      heading,
      body,
      headlineTitle,
      bodyTitle,
      previewText: preview,
    });

    const outPath = path.join(REGISTRY_PAIRINGS_DIR, `${name}.json`);
    if (fs.existsSync(outPath)) {
      let prior;
      try {
        prior = readJson(outPath);
      } catch {
        prior = null;
      }
      if (prior && !isFontshareSyncedPairing(prior)) {
        throw new Error(
          `Refusing to overwrite "${name}" — existing pairing is not from Fontshare sync. Pick a larger SINGLE_WORD_POOL or remove conflicting pairings.`,
        );
      }
    }

    writeJson(outPath, record);
    wrote += 1;
  }

  console.log(
    `Synced ${wrote} pairings from ${FONTSHARE_PAIRS_URL} (${PAIRS_PAGE_URL}).`,
  );
}
