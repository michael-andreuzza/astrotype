import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { PAIRING_RECIPES } from "../data/pairing-recipes.mjs";
import { REGISTRY_PAIRINGS_DIR } from "../lib/paths.mjs";
import { ensureDir, listJsonFiles, readJson, writeJson } from "../lib/fs-utils.mjs";

function toKebab(value) {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

/** One-word display label from slug (no spaces). */
function slugToDisplayTitle(slug) {
  const s = String(slug);
  if (!s) return "";
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

/**
 * Real English one-word slugs only (no compounds like analogcapsule).
 * Sorted + deduped; must cover max `--target` with room to grow.
 */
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

/** One real word per pairing; if you exceed the pool, append a generation suffix (rare). */
function oneWordSlugAt(index) {
  const n = SINGLE_WORD_POOL.length;
  const base = SINGLE_WORD_POOL[index % n];
  const gen = Math.floor(index / n);
  return gen === 0 ? base : `${base}${gen + 1}`;
}

function applyHipsterNames(recipes) {
  return recipes.map((recipe, index) => {
    const name = oneWordSlugAt(index);
    return {
      ...recipe,
      name,
      title: slugToDisplayTitle(name),
    };
  });
}

/** Stable key for the same font stack across renames / regens. */
function fontPairKeyFromRecipe(recipe) {
  return `${toKebab(recipe.heading)}|${toKebab(recipe.body)}`;
}

function fontPairKeyFromPairingJson(p) {
  if (!p?.fonts?.heading || !p?.fonts?.body) return null;
  return `${p.fonts.heading}|${p.fonts.body}`;
}

/**
 * Before wiping pairings, remember ids + every slug ever used (name + aliases) per heading/body
 * so the next write can emit `aliases` for old URLs and keep the same `id`.
 */
function loadPriorPairingState(pairingsDir) {
  /** @type {Map<string, { id: string, names: Set<string> }>} */
  const byPair = new Map();
  for (const fileName of listJsonFiles(pairingsDir)) {
    let p;
    try {
      p = readJson(path.join(pairingsDir, fileName));
    } catch {
      continue;
    }
    const pairKey = fontPairKeyFromPairingJson(p);
    if (!pairKey) continue;
    const nameSet = new Set(
      [p.name, ...(Array.isArray(p.aliases) ? p.aliases : [])].filter(
        (x) => typeof x === "string" && x.trim(),
      ),
    );
    const existingId = typeof p.id === "string" && p.id.trim() ? p.id.trim() : null;
    const cur = byPair.get(pairKey);
    if (cur) {
      for (const n of nameSet) cur.names.add(n);
      if (existingId) cur.id = existingId;
    } else {
      byPair.set(pairKey, {
        id: existingId || randomUUID(),
        names: nameSet,
      });
    }
  }
  for (const v of byPair.values()) {
    if (!v.id) v.id = randomUUID();
  }
  return byPair;
}

/**
 * Reserve each slug globally: canonical names win; aliases must not collide with another pairing.
 */
function finalizePairingSlugs(pairings) {
  const taken = new Set(pairings.map((p) => p.name));
  for (const p of pairings) {
    const next = [];
    for (const a of p.aliases) {
      if (!a || a === p.name || taken.has(a)) continue;
      taken.add(a);
      next.push(a);
    }
    p.aliases = next;
  }
}

function toPairing(recipe) {
  const heading = toKebab(recipe.heading);
  const body = toKebab(recipe.body);
  const title = recipe.title || slugToDisplayTitle(recipe.name);
  const category = recipe.category || recipe.categories?.[0] || "general";
  const aliases = Array.isArray(recipe.aliases)
    ? [...new Set(recipe.aliases)].filter((x) => typeof x === "string" && x.trim())
    : [];

  return {
    id: recipe.id,
    name: recipe.name,
    aliases,
    type: "astrotypes:pairing",
    title: `${title} - ${heading} + ${body}`,
    description: recipe.description,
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
      h1: { "font-size": "2.25rem", "line-height": "1.2", "letter-spacing": "-0.02em", "font-weight": "700" },
      h2: { "font-size": "1.875rem", "line-height": "1.25", "letter-spacing": "-0.015em", "font-weight": "600" },
      h3: { "font-size": "1.5rem", "line-height": "1.3", "letter-spacing": "-0.01em", "font-weight": "600" },
      body: { "font-size": "1rem", "line-height": "1.65", "font-weight": "400" },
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
      mood: recipe.mood || [],
      useCase: recipe.useCase || [],
      preview: "The quick brown fox jumps over the lazy dog.",
    },
  };
}

function synthesizeRecipes(targetPairings) {
  const generated = [];
  const seenNames = new Set(PAIRING_RECIPES.map((r) => r.name));
  const seenPairs = new Set(
    PAIRING_RECIPES.map((r) => `${toKebab(r.heading)}|${toKebab(r.body)}`),
  );
  const seeds = [...PAIRING_RECIPES];
  const headingPool = [...new Set(seeds.map((r) => r.heading))];
  const bodyPool = [...new Set(seeds.map((r) => r.body))];
  const maxCombos = headingPool.length * bodyPool.length;

  let i = 0;
  while (
    seeds.length + generated.length < targetPairings &&
    i < maxCombos &&
    generated.length < maxCombos
  ) {
    const heading = headingPool[i % headingPool.length];
    const body = bodyPool[Math.floor(i / headingPool.length) % bodyPool.length];

    const a = seeds[i % seeds.length];
    const b = seeds[(i + 7) % seeds.length];
    const c = seeds[(i + 13) % seeds.length];
    const pairKey = `${toKebab(heading)}|${toKebab(body)}`;
    if (seenPairs.has(pairKey)) {
      i++;
      continue;
    }

    const name = `blend${String(generated.length + 1).padStart(3, "0")}`;
    if (seenNames.has(name)) {
      i++;
      continue;
    }

    generated.push({
      name,
      title: `Blend ${String(generated.length + 1).padStart(3, "0")}`,
      heading,
      body,
      description: `Auto-generated stack using ${heading} and ${body}.`,
      categories: [a.categories?.[0] || b.categories?.[0] || "sans-serif"],
      mood: [...new Set([...(a.mood || []), ...(b.mood || [])])].slice(0, 3),
      useCase: [...new Set([...(a.useCase || []), ...(b.useCase || []), ...(c.useCase || [])])].slice(0, 3),
    });
    seenNames.add(name);
    seenPairs.add(pairKey);
    i++;
  }

  return generated;
}

export async function generateCandidatesCommand(options = {}) {
  ensureDir(REGISTRY_PAIRINGS_DIR);
  const priorState = loadPriorPairingState(REGISTRY_PAIRINGS_DIR);
  for (const fileName of listJsonFiles(REGISTRY_PAIRINGS_DIR)) {
    if (fileName.endsWith(".json")) {
      // Regeneration is authoritative; remove stale pairings from prior runs.
      fs.unlinkSync(path.join(REGISTRY_PAIRINGS_DIR, fileName));
    }
  }
  const parsedTarget = Number(options.targetPairings);
  const targetPairings =
    Number.isFinite(parsedTarget) && parsedTarget > 0
      ? Math.floor(parsedTarget)
      : PAIRING_RECIPES.length;
  const recipes =
    targetPairings > PAIRING_RECIPES.length
      ? [...PAIRING_RECIPES, ...synthesizeRecipes(targetPairings)]
      : PAIRING_RECIPES;
  const namedRecipes = applyHipsterNames(recipes);

  const pairings = [];
  for (const recipe of namedRecipes) {
    const pairKey = fontPairKeyFromRecipe(recipe);
    const prev = priorState.get(pairKey);
    const id = prev?.id || randomUUID();
    const aliases = [];
    if (prev) {
      for (const n of prev.names) {
        if (n !== recipe.name) aliases.push(n);
      }
    }
    const pairing = toPairing({ ...recipe, id, aliases });
    pairings.push(pairing);
  }
  finalizePairingSlugs(pairings);

  for (const pairing of pairings) {
    writeJson(path.join(REGISTRY_PAIRINGS_DIR, `${pairing.name}.json`), pairing);
  }
  console.log(`Generated ${pairings.length} Astrotypes pairing entries in registry/pairings.`);
}
