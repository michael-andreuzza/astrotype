import path from "node:path";
import { getAllPairings, getFontByName, getPairingByName } from "../lib/registry.mjs";
import {
  activatePairingCssImport,
  describeFontInstallSource,
  ensureAstroFontsApiSetup,
  fontUsesGoogleFontsCdn,
  isAstroProject,
  normalizeCdnHost,
  normalizeProviderPreference,
  resolveFontForProviderPreference,
  writeAstrotypeCss,
} from "../lib/add-utils.mjs";

function toCssRules(ruleMap) {
  return Object.entries(ruleMap)
    .map(([selector, declarations]) => {
      const lines = Object.entries(declarations)
        .map(([prop, value]) => `  ${prop}: ${value};`)
        .join("\n");
      return `${selector} {\n${lines}\n}`;
    })
    .join("\n\n");
}

function fontFamilyFallback(font) {
  const raw = String(font?.font?.family || font?.title || "");
  const stripped = font?.font?.provider === "google" ? raw.replace(/ Variable$/, "") : raw;
  const normalized = stripped.replace(/"/g, '\\"');
  return `"${normalized}"`;
}

function withPairingFontFallbacks(pairing, fonts) {
  const headingFont = fonts[0];
  const bodyFont = fonts[1];
  const css = JSON.parse(JSON.stringify(pairing.css || {}));
  const root = { ...css[":root"] };

  if (headingFont) {
    const variable = headingFont.font?.variable || "--font-heading";
    root["--font-heading"] = `var(${variable}, ${fontFamilyFallback(headingFont)})`;
  }
  if (bodyFont) {
    const variable = bodyFont.font?.variable || "--font-body";
    root["--font-body"] = `var(${variable}, ${fontFamilyFallback(bodyFont)})`;
  }
  css[":root"] = root;
  return css;
}

function toUtilityClassRules() {
  return `.font-heading {
  font-family: var(--font-heading);
}

.font-body {
  font-family: var(--font-body);
}`;
}

export async function addPairingCommand(pairingName, options = {}) {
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
      "astrotypes add can only run inside an Astro project (missing astro.config.* or Astro dependency)."
    );
    process.exit(1);
  }

  const pairing = getPairingByName(pairingName);
  if (!pairing) {
    console.error(`Pairing not found: ${pairingName}`);
    process.exit(1);
  }

  const fontNames = [pairing.fonts.heading, pairing.fonts.body];
  const fontsRaw = fontNames.map((name) => getFontByName(name));
  const missing = fontNames.filter((_, index) => !fontsRaw[index]);
  if (missing.length > 0) {
    console.error(`Missing font definitions: ${missing.join(", ")}`);
    process.exit(1);
  }

  const fonts = fontsRaw.map((f) => resolveFontForProviderPreference(f, providerPref));
  const providerSet = new Set(
    fonts.map((f) => String(f?.font?.provider || "").toLowerCase()).filter(Boolean),
  );
  if (providerSet.size !== 1) {
    const providerList = [...providerSet].join(", ") || "unknown";
    console.error(
      `Pairing "${pairing.name}" resolved to mixed providers (${providerList}).`,
    );
    console.error(
      "Pairings must use one provider across heading and body. Choose a matching-provider pairing or remove --provider.",
    );
    process.exit(1);
  }
  const roleLabels = ["heading", "body"];
  const explicit = Boolean(options.providerExplicit);
  const deliveryLabel =
    providerPref === "fontshare"
      ? "--provider fontshare"
      : explicit
        ? "--provider google"
        : "registry sources";
  console.log(`Font delivery (${deliveryLabel}):`);
  for (let i = 0; i < fonts.length; i += 1) {
    const raw = fontsRaw[i];
    const resolved = fonts[i];
    const switched = raw?.font?.provider !== resolved?.font?.provider;
    const note = switched ? " — install source changed for this run" : "";
    console.log(
      `  ${roleLabels[i].padEnd(7)} ${fontNames[i].padEnd(22)} → ${describeFontInstallSource(resolved)}${note}`,
    );
  }
  if (fonts.some((f) => fontUsesGoogleFontsCdn(f))) {
    console.log(
      `Google Fonts faces → ${cdnHost === "bunny" ? "fontProviders.bunny()" : "fontProviders.google()"} (--cdn ${cdnHost})`,
    );
  }

  const cssRulesWithFallbacks = withPairingFontFallbacks(pairing, fonts);
  const cssText = `${toCssRules(cssRulesWithFallbacks)}

${toUtilityClassRules()}
`;
  const pairingCssPath = writeAstrotypeCss(targetDir, pairing.name, cssText);
  const pairingSlugs = getAllPairings().map((item) => item.name).filter(Boolean);
  const importUpdate = activatePairingCssImport(targetDir, pairing.name, pairingSlugs);
  const fontsSetup =
    installMode === "astro"
      ? ensureAstroFontsApiSetup(targetDir, fonts, { cdn: cdnHost })
      : { configured: false, reason: "CSS-only mode enabled." };

  console.log(`Installed pairing "${pairing.name}" -> ${path.relative(targetDir, pairingCssPath)}`);
  if (importUpdate.removed.length > 0) {
    console.log(`Switched active pairing import (removed: ${importUpdate.removed.join(", ")}).`);
  }
  if (fontsSetup.configured) {
    console.log("Wired Astro Fonts API entries for this pairing.");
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
  console.log("Next step: map your app classes/tokens to --font-heading and --font-body.");
}

