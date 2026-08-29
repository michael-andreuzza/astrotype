import fs from "node:fs";
import path from "node:path";
import {
  REGISTRY_FONTS_DIR,
  REGISTRY_PAIRINGS_DIR,
} from "./paths.mjs";
import { readJson, readJsonDirectory } from "./fs-utils.mjs";
import { validateFontEntry, validatePairingEntry } from "./schema.mjs";

export function getAllFonts() {
  return readJsonDirectory(REGISTRY_FONTS_DIR);
}

export function getAllPairings() {
  return readJsonDirectory(REGISTRY_PAIRINGS_DIR);
}

export function getFontByName(name) {
  const normalized = String(name || "").replace(/^font-/, "");
  const filePath = path.join(REGISTRY_FONTS_DIR, `${normalized}.json`);
  if (fs.existsSync(filePath)) {
    try {
      return readJson(filePath);
    } catch {
      /* fall through */
    }
  }
  for (const font of getAllFonts()) {
    if (font.name === normalized) return font;
    if (Array.isArray(font.aliases) && font.aliases.includes(normalized)) {
      return font;
    }
  }
  return null;
}

function pairingFontStackKey(pairing) {
  return `${pairing.fonts.heading}+${pairing.fonts.body}`;
}

function pickCanonicalPairingForStack(pairings) {
  if (pairings.length === 0) return null;
  if (pairings.length === 1) return pairings[0];
  return [...pairings].sort((a, b) => String(a.name).localeCompare(String(b.name)))[0];
}

export function getPairingByName(name) {
  const normalized = String(name || "").replace(/^pairing-/, "").trim().toLowerCase();
  if (!normalized) return null;

  const filePath = path.join(REGISTRY_PAIRINGS_DIR, `${normalized}.json`);
  if (fs.existsSync(filePath)) {
    try {
      return readJson(filePath);
    } catch {
      /* fall through */
    }
  }

  const allPairings = getAllPairings();
  for (const pairing of allPairings) {
    if (pairing.name === normalized) return pairing;
    if (Array.isArray(pairing.aliases) && pairing.aliases.includes(normalized)) {
      return pairing;
    }
  }

  if (normalized.includes("+")) {
    const [heading, body] = normalized.split("+").map((part) => part.trim()).filter(Boolean);
    if (heading && body) {
      const stackMatches = allPairings.filter(
        (pairing) => pairing.fonts?.heading === heading && pairing.fonts?.body === body,
      );
      const picked = pickCanonicalPairingForStack(stackMatches);
      if (picked) return picked;
    }
  }

  const homogenous = allPairings.filter(
    (pairing) =>
      pairing.fonts?.heading === normalized && pairing.fonts?.body === normalized,
  );
  const homogenousPick = pickCanonicalPairingForStack(homogenous);
  if (homogenousPick) return homogenousPick;

  const headingMatches = allPairings.filter((pairing) => pairing.fonts?.heading === normalized);
  const headingPick = pickCanonicalPairingForStack(headingMatches);
  if (headingPick) return headingPick;

  return null;
}

export function validateRegistry() {
  const fontErrors = [];
  const pairingErrors = [];
  for (const font of getAllFonts()) {
    const error = validateFontEntry(font);
    if (error) fontErrors.push(`[font:${font?.name ?? "unknown"}] ${error}`);
  }
  for (const pairing of getAllPairings()) {
    const error = validatePairingEntry(pairing);
    if (error) pairingErrors.push(`[pairing:${pairing?.name ?? "unknown"}] ${error}`);
  }
  return { fontErrors, pairingErrors };
}

export function buildRegistryIndex(baseUrl) {
  const fonts = getAllFonts();
  const pairings = getAllPairings();
  return {
    generatedAt: new Date().toISOString(),
    baseUrl,
    fonts: fonts.map((font) => ({
      name: font.name,
      title: font.title,
      provider: font.font.provider,
      variable: font.font.variable,
      url: `${baseUrl}/registry/${font.name}.json`,
    })),
    pairings: pairings.map((pairing) => ({
      name: pairing.name,
      title: pairing.title,
      description: pairing.description,
      category: pairing.category ?? null,
      mood: pairing.meta?.mood ?? [],
      useCase: pairing.meta?.useCase ?? [],
      url: `${baseUrl}/registry/${pairing.name}.json`,
    })),
  };
}

