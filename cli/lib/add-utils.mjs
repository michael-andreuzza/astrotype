import fs from "node:fs";
import path from "node:path";
import { getFontByName } from "./registry.mjs";
import { ensureDir } from "./fs-utils.mjs";

/** Which Astro `fontProviders.*()` to emit for Google Fonts catalog faces. Default `google`. */
export function normalizeCdnHost(value) {
  if (value === undefined || value === null || value === "") return "google";
  const v = String(value).toLowerCase();
  if (v === "google" || v === "bunny") return v;
  return null;
}

/** `google` = Google Fonts in registry. `fontshare` = Fontshare via alternates / *-fontshare twins. */
export function normalizeProviderPreference(value) {
  if (value === undefined || value === null || value === "") return "google";
  const v = String(value).toLowerCase();
  if (v === "google" || v === "fontshare") return v;
  return null;
}

/**
 * Apply optional per-font `providerAlternates` (see registry JSON) so installs can match site filter semantics.
 */
export function applyFontProviderPreference(font, preference) {
  if (!font?.font) return font;
  const pref = normalizeProviderPreference(preference);
  if (pref !== "fontshare") return font;
  const alt = font.providerAlternates?.fontshare;
  if (!alt || typeof alt !== "object") return font;
  const variable = alt.variable || font.font.variable;
  return {
    ...font,
    font: {
      ...alt,
      variable,
    },
  };
}

const FONTSHARE_SUFFIX = "-fontshare";

/**
 * Resolve registry font for `astrotypes add` / `add:font`:
 * - `--provider fontshare`: embedded `providerAlternates.fontshare`, else Google + `{name}-fontshare` twin (same CSS variable).
 * - `--provider google`: Fontshare + `{base}` when `name` ends with `-fontshare` and a Google twin exists.
 */
export function resolveFontForProviderPreference(font, preference) {
  const pref = normalizeProviderPreference(preference);
  if (!font?.font) return font;

  if (pref === "google") {
    if (font.font.provider === "google") return font;
    if (
      font.font.provider === "fontshare" &&
      typeof font.name === "string" &&
      font.name.endsWith(FONTSHARE_SUFFIX)
    ) {
      const baseName = font.name.slice(0, -FONTSHARE_SUFFIX.length);
      const googleTwin = getFontByName(baseName);
      if (googleTwin?.font?.provider === "google") {
        const variable = font.font.variable;
        return {
          ...font,
          font: {
            ...googleTwin.font,
            variable,
          },
        };
      }
    }
    return font;
  }

  if (pref !== "fontshare") return font;
  if (font.font.provider === "fontshare") return font;

  const fromEmbedded = applyFontProviderPreference(font, "fontshare");
  if (fromEmbedded.font?.provider === "fontshare") return fromEmbedded;

  if (font.font.provider === "google") {
    const fsTwin = getFontByName(`${font.name}${FONTSHARE_SUFFIX}`);
    if (fsTwin?.font?.provider === "fontshare") {
      const variable = font.font.variable;
      return {
        ...font,
        font: {
          family: fsTwin.font.family,
          provider: "fontshare",
          slug: fsTwin.font.slug,
          weight: fsTwin.font.weight,
          subsets: fsTwin.font.subsets,
          variable,
        },
      };
    }
  }

  return font;
}

/** True if this font is wired with `fontProviders.google()` or `fontProviders.bunny()` in Astro. */
export function fontUsesGoogleFontsCdn(font) {
  if (!font?.font) return false;
  const p = String(font.font.provider).toLowerCase();
  if (p === "google") return true;
  if (p === "npm") {
    const pkg = font.font.npmPackage || font.font.package;
    if (pkg === "geist") return true;
  }
  return false;
}

/** One-line explanation after resolving provider alternates (for CLI output). */
export function describeFontInstallSource(font) {
  if (!font?.font?.provider) return "unknown";
  const p = String(font.font.provider).toLowerCase();
  if (p === "google") return "Google Fonts";
  if (p === "fontshare") return "Fontshare";
  if (p === "npm") {
    const pkg = font.font.npmPackage || font.font.package;
    return pkg ? `npm package: ${pkg}` : "npm";
  }
  return p;
}

export function isAstroProject(targetDir) {
  const astroConfigCandidates = [
    "astro.config.mjs",
    "astro.config.js",
    "astro.config.ts",
    "astro.config.cjs",
  ];
  const hasConfig = astroConfigCandidates.some((file) =>
    fs.existsSync(path.join(targetDir, file))
  );
  if (!hasConfig) return false;

  const packageJsonPath = path.join(targetDir, "package.json");
  if (!fs.existsSync(packageJsonPath)) return false;
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, "utf-8"));
  return Boolean(
    packageJson?.dependencies?.astro || packageJson?.devDependencies?.astro
  );
}

function toAstroFontDescriptor(font) {
  if (!font?.font?.provider) return null;
  const provider = String(font.font.provider).toLowerCase();
  const cssVariable = font.font.variable || `--font-${font.name}`;
  if (provider === "google") {
    return {
      name: font.name,
      familyName: font.title,
      cssVariable,
      provider: "google",
      options: null,
    };
  }
  if (provider === "fontshare") {
    const familyName = String(font.font.family || font.title || "").trim();
    if (!familyName) return null;
    return {
      name: font.name,
      familyName,
      cssVariable,
      provider: "fontshare",
      options: null,
    };
  }
  if (provider === "npm") {
    const npmPackage = font.font.npmPackage || font.font.package;
    if (!npmPackage) return null;
    if (npmPackage === "geist") {
      return {
        name: font.name,
        familyName: font.name === "geist-mono" ? "Geist Mono" : "Geist",
        cssVariable,
        provider: "google",
        options: null,
      };
    }
    return {
      name: font.name,
      familyName: font.title,
      cssVariable,
      provider: "npm",
      options: {
        package: npmPackage,
      },
    };
  }
  return null;
}

function serializeAstroFontDescriptor(descriptor) {
  const googleCdn = descriptor.googleCdn === "bunny" ? "bunny" : "google";
  const providerCall =
    descriptor.provider === "npm"
      ? 'fontProviders.npm({ cdn: "https://cdn.jsdelivr.net/npm/" })'
      : descriptor.provider === "google"
        ? googleCdn === "bunny"
          ? "fontProviders.bunny()"
          : "fontProviders.google()"
        : `fontProviders.${descriptor.provider}()`;
  const optionsLine = descriptor.options
    ? `,\n    options: ${JSON.stringify(descriptor.options)}`
    : "";
  return `  {
    provider: ${providerCall},
    name: ${JSON.stringify(descriptor.familyName)},
    cssVariable: ${JSON.stringify(descriptor.cssVariable)}${optionsLine}
  }`;
}

function getAstroConfigPath(targetDir) {
  const astroConfigCandidates = [
    "astro.config.mjs",
    "astro.config.js",
    "astro.config.ts",
    "astro.config.cjs",
  ];
  for (const file of astroConfigCandidates) {
    const filePath = path.join(targetDir, file);
    if (fs.existsSync(filePath)) return filePath;
  }
  return null;
}

function ensureAstroConfigHasAstrotypeImport(configText) {
  const importLine = 'import { astrotypeFonts } from "./src/astrotypes/fonts.mjs";';
  if (configText.includes(importLine)) return configText;
  const defineConfigImportRegex = /import\s*\{[^}]*defineConfig[^}]*\}\s*from\s*["']astro\/config["'];?\n?/;
  const match = configText.match(defineConfigImportRegex);
  if (!match) return configText;
  return configText.replace(match[0], `${match[0]}${importLine}\n`);
}

function ensureAstroConfigHasFontsProperty(configText) {
  if (/\bfonts\s*:/.test(configText)) return { text: configText, injected: false };
  let next = configText.replace(
    /defineConfig\(\s*\{/,
    "defineConfig({\n  fonts: astrotypeFonts,"
  );
  next = next.replace(/fonts: astrotypeFonts,\s*\}\);/m, "fonts: astrotypeFonts,\n});");
  return { text: next, injected: next !== configText };
}

export function ensureAstroFontsApiSetup(targetDir, fontEntries, options = {}) {
  const cdnHost = options.cdn === "bunny" ? "bunny" : "google";

  const descriptors = fontEntries.map(toAstroFontDescriptor).filter(Boolean);
  if (descriptors.length === 0) {
    return {
      configured: false,
      reason: "No compatible providers found for Astro Fonts API.",
    };
  }

  const astrotypeDir = path.join(targetDir, "src", "astrotypes");
  ensureDir(astrotypeDir);
  const statePath = path.join(astrotypeDir, "fonts.state.json");
  const prior = fs.existsSync(statePath)
    ? JSON.parse(fs.readFileSync(statePath, "utf-8"))
    : [];
  const byVariable = new Map();
  for (const entry of prior) {
    if (!entry?.cssVariable) continue;
    const normalized = { ...entry };
    if (normalized.provider === "google" && normalized.googleCdn !== "bunny") {
      normalized.googleCdn = "google";
    }
    byVariable.set(entry.cssVariable, normalized);
  }
  for (const descriptor of descriptors) {
    const withCdn =
      descriptor.provider === "google"
        ? { ...descriptor, googleCdn: cdnHost }
        : { ...descriptor };
    byVariable.set(descriptor.cssVariable, withCdn);
  }
  const merged = [...byVariable.values()].sort((a, b) =>
    a.cssVariable.localeCompare(b.cssVariable)
  );
  fs.writeFileSync(statePath, `${JSON.stringify(merged, null, 2)}\n`);

  const modulePath = path.join(astrotypeDir, "fonts.mjs");
  const lines = merged.map((entry) => serializeAstroFontDescriptor(entry)).join(",\n");
  const moduleText = `import { fontProviders } from "astro/config";

export const astrotypeFonts = [
${lines}
];
`;
  fs.writeFileSync(modulePath, moduleText);

  const astroConfigPath = getAstroConfigPath(targetDir);
  if (!astroConfigPath) {
    return {
      configured: false,
      reason: "No astro.config.* file found.",
    };
  }

  let configText = fs.readFileSync(astroConfigPath, "utf-8");
  configText = ensureAstroConfigHasAstrotypeImport(configText);
  const result = ensureAstroConfigHasFontsProperty(configText);
  fs.writeFileSync(astroConfigPath, result.text);
  const isAlreadyWired = /\bfonts\s*:\s*astrotypeFonts\b/.test(result.text);

  return {
    configured: true,
    configPath: astroConfigPath,
    manualMergeRequired: !result.injected && !isAlreadyWired && /\bfonts\s*:/.test(configText),
  };
}

export function ensureImport(globalCssPath, importLine) {
  const css = fs.existsSync(globalCssPath) ? fs.readFileSync(globalCssPath, "utf-8") : "";
  if (css.includes(importLine)) return;
  const lines = css.split(/\r?\n/);
  let lastImportIndex = -1;
  for (let index = 0; index < lines.length; index += 1) {
    if (/^\s*@import\s+/.test(lines[index])) lastImportIndex = index;
  }
  if (lastImportIndex === -1) {
    fs.writeFileSync(globalCssPath, `${importLine}\n${css}`);
    return;
  }
  lines.splice(lastImportIndex + 1, 0, importLine);
  fs.writeFileSync(globalCssPath, `${lines.join("\n")}\n`);
}

export function writeAstrotypeCss(targetDir, slug, cssText) {
  const stylesDir = path.join(targetDir, "src", "styles", "astrotypes");
  ensureDir(stylesDir);
  const cssPath = path.join(stylesDir, `${slug}.css`);
  fs.writeFileSync(cssPath, cssText);

  const globalCssPath = path.join(targetDir, "src", "styles", "global.css");
  ensureDir(path.dirname(globalCssPath));
  ensureImport(globalCssPath, `@import "./astrotypes/${slug}.css";`);
  return cssPath;
}

export function activatePairingCssImport(targetDir, activePairingSlug, pairingSlugs) {
  const globalCssPath = path.join(targetDir, "src", "styles", "global.css");
  ensureDir(path.dirname(globalCssPath));
  const importLine = `@import "./astrotypes/${activePairingSlug}.css";`;
  const knownPairings = new Set(pairingSlugs || []);

  if (!fs.existsSync(globalCssPath)) {
    fs.writeFileSync(globalCssPath, `${importLine}\n`);
    return { removed: [], added: true };
  }

  const css = fs.readFileSync(globalCssPath, "utf-8");
  const lines = css.split(/\r?\n/);
  const keptLines = [];
  const removed = [];
  let hasActive = false;

  for (const line of lines) {
    const match = line.match(
      /^\s*@import\s+["']\.\/astrotypes\/([a-z0-9-]+)\.css["'];\s*$/
    );
    if (!match) {
      keptLines.push(line);
      continue;
    }
    const slug = match[1];
    if (slug === activePairingSlug) {
      hasActive = true;
      keptLines.push(importLine);
      continue;
    }
    if (knownPairings.has(slug)) {
      removed.push(slug);
      continue;
    }
    keptLines.push(line);
  }

  if (!hasActive) {
    let lastImportIndex = -1;
    for (let index = 0; index < keptLines.length; index += 1) {
      if (/^\s*@import\s+/.test(keptLines[index])) lastImportIndex = index;
    }
    if (lastImportIndex === -1) keptLines.unshift(importLine);
    else keptLines.splice(lastImportIndex + 1, 0, importLine);
  }
  fs.writeFileSync(globalCssPath, `${keptLines.join("\n")}\n`);
  return { removed, added: !hasActive };
}
