import path from "node:path";
import { getFontByName } from "../lib/registry.mjs";
import {
  describeFontInstallSource,
  ensureAstroFontsApiSetup,
  fontUsesGoogleFontsCdn,
  isAstroProject,
  normalizeCdnHost,
  normalizeProviderPreference,
  resolveFontForProviderPreference,
  writeAstrotypeCss,
} from "../lib/add-utils.mjs";

function toCssRules(font) {
  const provider = font.font?.provider;
  const rawFamily =
    provider === "google"
      ? String(font.font.family || font.title).replace(/ Variable$/, "")
      : String(font.font.family || font.title);
  const family = `"${rawFamily.replace(/"/g, '\\"')}"`;
  const variable = font.font.variable || `--font-${font.name}`;
  return `:root {\n  ${variable}: ${family};\n}\n`;
}

export async function addFontCommand(fontName, options = {}) {
  const explicit = Boolean(options.providerExplicit);
  const targetDir = path.resolve(options.cwd || process.cwd());
  const installMode = options.mode === "css" ? "css" : "astro";
  let cdnHost = "google";
  if (options.cdn != null && String(options.cdn).trim() !== "") {
    const c = normalizeCdnHost(options.cdn);
    if (c === null) {
      console.error(`Invalid --cdn "${options.cdn}". Use google or bunny.`);
      process.exit(1);
    }
    cdnHost = c;
  }
  const providerPref = normalizeProviderPreference(options.provider);
  if (options.provider != null && options.provider !== "" && providerPref === null) {
    console.error(
      `Invalid --provider "${options.provider}". Use google (default) or fontshare.`,
    );
    process.exit(1);
  }
  if (!isAstroProject(targetDir)) {
    console.error(
      "astrotypes add:font can only run inside an Astro project (missing astro.config.* or Astro dependency)."
    );
    process.exit(1);
  }

  const fontRaw = getFontByName(fontName);
  if (!fontRaw) {
    console.error(`Font not found: ${fontName}`);
    process.exit(1);
  }

  const font = resolveFontForProviderPreference(fontRaw, providerPref);
  const deliveryLabel =
    providerPref === "fontshare"
      ? "--provider fontshare"
      : explicit
        ? "--provider google"
        : "registry source";
  console.log(
    `Font delivery (${deliveryLabel}): ${fontName} → ${describeFontInstallSource(font)}`,
  );
  if (fontUsesGoogleFontsCdn(font)) {
    console.log(
      `Google Fonts face → ${cdnHost === "bunny" ? "fontProviders.bunny()" : "fontProviders.google()"} (--cdn ${cdnHost})`,
    );
  }
  if (explicit) {
    if (
      providerPref === "fontshare" &&
      fontRaw.font?.provider === "google" &&
      font.font?.provider === "google"
    ) {
      console.log(
        "  Note: No Fontshare twin (`*-fontshare` or providerAlternates.fontshare); using Google entry.",
      );
    }
    if (
      providerPref === "google" &&
      fontRaw.font?.provider === "fontshare" &&
      font.font?.provider === "fontshare"
    ) {
      console.log(
        "  Note: No Google twin for this slug; using Fontshare entry.",
      );
    }
  }

  const cssText = `${toCssRules(font)}`;
  const cssPath = writeAstrotypeCss(targetDir, font.name, cssText);
  const fontsSetup =
    installMode === "astro"
      ? ensureAstroFontsApiSetup(targetDir, [font], { cdn: cdnHost })
      : { configured: false, reason: "CSS-only mode enabled." };
  console.log(`Installed font "${font.name}" -> ${path.relative(targetDir, cssPath)}`);
  if (fontsSetup.configured) {
    console.log("Wired Astro Fonts API entries for this font.");
    if (fontsSetup.manualMergeRequired) {
      console.log(
        `Heads up: existing fonts config found in ${path.relative(targetDir, fontsSetup.configPath)}. Merge astrotypeFonts there.`
      );
    }
  } else if (installMode === "astro") {
    console.log(`Skipped Astro Fonts API setup: ${fontsSetup.reason}`);
  } else {
    console.log("Skipped Astro Fonts API setup (CSS-only mode).");
  }
  console.log(`Next step: map your app classes/tokens to ${font.font.variable || `--font-${font.name}`}.`);
}
