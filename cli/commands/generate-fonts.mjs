import path from "node:path";
import { PAIRING_RECIPES } from "../data/pairing-recipes.mjs";
import { REGISTRY_FONTS_DIR, toKebab } from "../lib/paths.mjs";
import { ensureDir, writeJson } from "../lib/fs-utils.mjs";

const MANUAL_FONTS = [
  {
    family: "Geist",
    category: "sans-serif",
    weights: ["100", "200", "300", "400", "500", "600", "700", "800", "900"],
    subsets: ["latin", "latin-ext"],
    provider: "npm",
    npmPackage: "geist",
  },
  {
    family: "Geist Mono",
    category: "monospace",
    weights: ["100", "200", "300", "400", "500", "600", "700", "800", "900"],
    subsets: ["latin", "latin-ext"],
    provider: "npm",
    npmPackage: "geist",
  },
];

function importNameForFamily(family) {
  return family.replace(/ /g, "_");
}

function extractWeights(variants) {
  const weights = new Set();
  for (const variant of variants) {
    const match = String(variant).match(/^(\d+)/);
    if (match) weights.add(match[1]);
    if (variant === "regular" || variant === "italic") weights.add("400");
  }
  return [...weights].sort();
}

function toAstrotypesFontEntry({ family, category, weights, subsets, provider, dependency, npmPackage }) {
  const name = toKebab(family);
  const usesVariablePackage = provider === "google" && !dependency;
  return {
    name,
    type: "astrotypes:font",
    title: family,
    description: `${family} font definition for Astrotypes.`,
    category,
    font: {
      family: usesVariablePackage ? `${family} Variable` : family,
      provider,
      import: importNameForFamily(family),
      variable: `--font-${name}`,
      weight: weights,
      subsets,
      ...(dependency ? { dependency } : {}),
      ...(npmPackage ? { npmPackage } : {}),
    },
  };
}

function parseWebfontsItem(item) {
  const rawVariants = Array.isArray(item.variants) ? item.variants : ["regular"];
  return {
    family: item.family,
    category: item.category || "sans-serif",
    subsets: Array.isArray(item.subsets) && item.subsets.length > 0 ? item.subsets : ["latin"],
    variants: rawVariants,
  };
}

function parseMetadataItem(item) {
  const weights = Object.keys(item.fonts || {}).filter((key) => !key.includes("i"));
  return {
    family: item.family,
    category: item.category || "sans-serif",
    subsets: item.subsets || ["latin"],
    variants: weights.length > 0 ? weights : ["400"],
  };
}

async function loadGoogleFamilies(apiKey) {
  if (apiKey) {
    const webfontsUrl = `https://www.googleapis.com/webfonts/v1/webfonts?key=${encodeURIComponent(
      apiKey
    )}`;
    const response = await fetch(webfontsUrl);
    if (!response.ok) {
      throw new Error(`Google Webfonts API failed (${response.status}).`);
    }
    const payload = await response.json();
    return (payload.items ?? []).map(parseWebfontsItem);
  }

  const response = await fetch("https://fonts.google.com/metadata/fonts");
  const responseText = await response.text();
  const metadata = JSON.parse(responseText.replace(/^\)]\}'?\n?/, ""));
  const familyList = metadata.familyMetadataList ?? [];
  return familyList.map(parseMetadataItem);
}

export async function generateFontsCommand(options = {}) {
  ensureDir(REGISTRY_FONTS_DIR);

  const requiredByRecipes = new Set();
  for (const recipe of PAIRING_RECIPES) {
    requiredByRecipes.add(toKebab(recipe.heading));
    requiredByRecipes.add(toKebab(recipe.body));
  }

  const apiKey = options.apiKey || process.env.GOOGLE_FONTS_API_KEY;
  if (apiKey) {
    console.log("Using Google Webfonts API with key from env/flag.");
  } else {
    console.log("Using public Google metadata endpoint (no API key).");
  }

  const familyList = await loadGoogleFamilies(apiKey);
  const parsedTarget = Number(options.targetFonts);
  const targetFonts =
    Number.isFinite(parsedTarget) && parsedTarget > 0
      ? Math.floor(parsedTarget)
      : familyList.length;

  const selectedFamilyNames = new Set(requiredByRecipes);
  if (targetFonts > selectedFamilyNames.size) {
    for (const item of familyList) {
      const name = toKebab(item.family);
      selectedFamilyNames.add(name);
      if (selectedFamilyNames.size >= targetFonts) break;
    }
  }

  let generated = 0;
  for (const item of familyList) {
    const family = item.family;
    const name = toKebab(family);
    if (!selectedFamilyNames.has(name)) continue;

    const entry = toAstrotypesFontEntry({
      family,
      category: item.category || "sans-serif",
      weights: extractWeights(item.variants ?? ["400"]),
      subsets: item.subsets || ["latin"],
      provider: "google",
      dependency: undefined,
    });
    writeJson(path.join(REGISTRY_FONTS_DIR, `${entry.name}.json`), entry);
    generated++;
  }

  for (const manual of MANUAL_FONTS) {
    const entry = toAstrotypesFontEntry({
      family: manual.family,
      category: manual.category,
      weights: manual.weights,
      subsets: manual.subsets,
      provider: manual.provider,
      npmPackage: manual.npmPackage,
    });
    writeJson(path.join(REGISTRY_FONTS_DIR, `${entry.name}.json`), entry);
    generated++;
  }

  console.log(
    `Generated ${generated} Astrotypes font entries in registry/fonts (target ${targetFonts}).`,
  );
}

