import fs from "node:fs";
import path from "node:path";
import { getAllPairings } from "./registry.mjs";
import { isAstroProject } from "./add-utils.mjs";

const IMPORT_ASTROTYPE_REGEX =
  /^\s*@import\s+["']\.\/astrotypes\/([a-z0-9-]+)\.css["'];\s*$/;
const ASTRO_CONFIG_CANDIDATES = [
  "astro.config.mjs",
  "astro.config.js",
  "astro.config.ts",
  "astro.config.cjs",
];
const ASTROTYPE_IMPORT_LINE =
  'import { astrotypeFonts } from "./src/astrotypes/fonts.mjs";';

function makeResult(id, title, status, message, details = []) {
  return { id, title, status, message, details };
}

function formatList(values) {
  return values.length === 0 ? "none" : values.join(", ");
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function getAstroConfigPath(targetDir) {
  for (const fileName of ASTRO_CONFIG_CANDIDATES) {
    const filePath = path.join(targetDir, fileName);
    if (fs.existsSync(filePath)) return filePath;
  }
  return null;
}

function ensureAstroConfigHasAstrotypeImport(configText) {
  if (configText.includes(ASTROTYPE_IMPORT_LINE)) {
    return { text: configText, changed: false, reason: null };
  }
  const defineConfigImportRegex =
    /import\s*\{[^}]*defineConfig[^}]*\}\s*from\s*["']astro\/config["'];?\n?/;
  const match = configText.match(defineConfigImportRegex);
  if (!match) {
    return {
      text: configText,
      changed: false,
      reason:
        "Could not find `defineConfig` import from astro/config, so import was not added.",
    };
  }
  const next = configText.replace(match[0], `${match[0]}${ASTROTYPE_IMPORT_LINE}\n`);
  return { text: next, changed: true, reason: null };
}

function ensureAstroConfigHasFontsProperty(configText) {
  if (/\bfonts\s*:\s*astrotypeFonts\b/.test(configText)) {
    return { text: configText, changed: false, reason: null };
  }
  if (/\bfonts\s*:/.test(configText)) {
    return {
      text: configText,
      changed: false,
      reason:
        "Existing `fonts:` config found with custom value. Merge `fonts: astrotypeFonts` manually.",
    };
  }
  const replaced = configText.replace(
    /defineConfig\(\s*\{/,
    "defineConfig({\n  fonts: astrotypeFonts,"
  );
  if (replaced === configText) {
    return {
      text: configText,
      changed: false,
      reason: "Could not safely inject `fonts: astrotypeFonts` into astro config.",
    };
  }
  return { text: replaced, changed: true, reason: null };
}

function readLines(filePath) {
  return fs.readFileSync(filePath, "utf-8").split(/\r?\n/);
}

function writeLines(filePath, lines) {
  fs.writeFileSync(filePath, `${lines.join("\n")}\n`);
}

function evaluateCssImports(globalCssPath, stylesDirPath) {
  const lines = readLines(globalCssPath);
  const importEntries = [];
  lines.forEach((line, index) => {
    const match = line.match(IMPORT_ASTROTYPE_REGEX);
    if (!match) return;
    const slug = match[1];
    importEntries.push({
      slug,
      lineIndex: index,
      fileExists: fs.existsSync(path.join(stylesDirPath, `${slug}.css`)),
    });
  });
  const importedSlugs = new Set(importEntries.map((entry) => entry.slug));
  const cssFiles = fs.existsSync(stylesDirPath)
    ? fs
        .readdirSync(stylesDirPath)
        .filter((name) => name.endsWith(".css"))
        .map((name) => name.replace(/\.css$/, ""))
        .sort()
    : [];
  const orphanFiles = cssFiles.filter((slug) => !importedSlugs.has(slug));
  return { lines, importEntries, orphanFiles, cssFiles };
}

function removeImportLines(lines, lineIndexes) {
  const toRemove = new Set(lineIndexes);
  return lines.filter((_, index) => !toRemove.has(index));
}

function removeExtraKnownPairingImports(lines, importEntries, knownPairings) {
  const known = importEntries.filter((entry) => knownPairings.has(entry.slug));
  if (known.length <= 1) return { lines, removed: [] };
  const toKeep = known[0].slug;
  const toRemoveIndexes = [];
  const removed = [];
  for (const entry of known) {
    if (entry.slug === toKeep) continue;
    toRemoveIndexes.push(entry.lineIndex);
    removed.push(entry.slug);
  }
  return {
    lines: removeImportLines(lines, toRemoveIndexes),
    removed,
  };
}

export function runDoctorChecks({ targetDir, fix = false }) {
  const results = [];
  const fixesApplied = [];
  const knownPairings = new Set(
    getAllPairings()
      .map((pairing) => pairing?.name)
      .filter(Boolean)
  );

  if (!isAstroProject(targetDir)) {
    results.push(
      makeResult(
        "astro-project",
        "Astro project detection",
        "fail",
        "Target directory is not a valid Astro project.",
        [
          "Expected an `astro.config.*` file and an `astro` dependency in package.json.",
          "Run with `--cwd <path>` if your Astro project is in another folder.",
        ]
      )
    );
    return { results, fixesApplied };
  }

  results.push(
    makeResult(
      "astro-project",
      "Astro project detection",
      "pass",
      "Astro project detected."
    )
  );

  const globalCssPath = path.join(targetDir, "src", "styles", "global.css");
  const stylesDirPath = path.join(targetDir, "src", "styles", "astrotypes");
  let hasGlobalCss = fs.existsSync(globalCssPath);
  if (!hasGlobalCss && fix) {
    ensureDir(path.dirname(globalCssPath));
    fs.writeFileSync(globalCssPath, "");
    hasGlobalCss = true;
    fixesApplied.push("Created missing src/styles/global.css.");
  }
  if (!hasGlobalCss) {
    results.push(
      makeResult(
        "global-css",
        "Global CSS presence",
        "fail",
        "Missing `src/styles/global.css`.",
        ["Create the file or run `astrotypes doctor --fix` to create an empty file."]
      )
    );
  } else {
    const globalCssMessage = fix
      ? "Global CSS file exists (created if missing)."
      : "Global CSS file exists.";
    results.push(makeResult("global-css", "Global CSS presence", "pass", globalCssMessage));
  }

  if (hasGlobalCss) {
    let { lines, importEntries, orphanFiles } = evaluateCssImports(
      globalCssPath,
      stylesDirPath
    );

    const missingImports = importEntries.filter((entry) => !entry.fileExists);
    if (missingImports.length > 0 && fix) {
      lines = removeImportLines(
        lines,
        missingImports.map((entry) => entry.lineIndex)
      );
      writeLines(globalCssPath, lines);
      fixesApplied.push(
        `Removed broken astrotypes imports: ${missingImports
          .map((entry) => entry.slug)
          .join(", ")}.`
      );
      ({ importEntries, orphanFiles } = evaluateCssImports(globalCssPath, stylesDirPath));
    }

    if (missingImports.length > 0 && !fix) {
      results.push(
        makeResult(
          "astrotypes-import-consistency",
          "Astrotypes CSS imports consistency",
          "fail",
          "Found imports pointing to missing CSS files.",
          [
            `Broken imports: ${missingImports.map((entry) => entry.slug).join(", ")}.`,
            "Remove stale imports or regenerate the missing CSS files.",
          ]
        )
      );
    } else if (missingImports.length > 0 && fix) {
      results.push(
        makeResult(
          "astrotypes-import-consistency",
          "Astrotypes CSS imports consistency",
          "warn",
          "Removed broken imports automatically.",
          [
            "Re-run `astrotypes add <pairing>` if you still need those pairings.",
          ]
        )
      );
    } else {
      results.push(
        makeResult(
          "astrotypes-import-consistency",
          "Astrotypes CSS imports consistency",
          "pass",
          "All astrotypes imports resolve to existing files."
        )
      );
    }

    if (orphanFiles.length > 0) {
      results.push(
        makeResult(
          "orphan-astrotypes-css",
          "Orphan astrotypes CSS files",
          "warn",
          "Found generated CSS files not imported in global.css.",
          [`Orphan files: ${orphanFiles.join(", ")}.`]
        )
      );
    } else {
      results.push(
        makeResult(
          "orphan-astrotypes-css",
          "Orphan astrotypes CSS files",
          "pass",
          "No orphan astrotypes CSS files found."
        )
      );
    }

    const knownImports = importEntries.filter((entry) => knownPairings.has(entry.slug));
    if (knownImports.length > 1 && fix) {
      const cleaned = removeExtraKnownPairingImports(lines, importEntries, knownPairings);
      if (cleaned.removed.length > 0) {
        writeLines(globalCssPath, cleaned.lines);
        fixesApplied.push(
          `Kept one active pairing import and removed extras: ${cleaned.removed.join(", ")}.`
        );
        ({ importEntries } = evaluateCssImports(globalCssPath, stylesDirPath));
      }
    }

    const knownAfterFix = importEntries.filter((entry) => knownPairings.has(entry.slug));
    if (knownAfterFix.length > 1) {
      results.push(
        makeResult(
          "active-pairing-import",
          "Active pairing import sanity",
          "warn",
          "Multiple known pairing imports are active in global.css.",
          [
            `Active pairings: ${knownAfterFix.map((entry) => entry.slug).join(", ")}.`,
            "Keep a single active pairing import to avoid conflicting tokens.",
          ]
        )
      );
    } else {
      results.push(
        makeResult(
          "active-pairing-import",
          "Active pairing import sanity",
          "pass",
          `Known active pairing import count is ${knownAfterFix.length}.`
        )
      );
    }
  }

  const astroConfigPath = getAstroConfigPath(targetDir);
  if (!astroConfigPath) {
    results.push(
      makeResult(
        "astro-config-wiring",
        "Astro Fonts API wiring",
        "fail",
        "Missing astro.config.* file."
      )
    );
  } else {
    let configText = fs.readFileSync(astroConfigPath, "utf-8");
    const modulePath = path.join(targetDir, "src", "astrotypes", "fonts.mjs");
    const statePath = path.join(targetDir, "src", "astrotypes", "fonts.state.json");
    const hasModule = fs.existsSync(modulePath);
    const hasState = fs.existsSync(statePath);
    const hasImport = /\bastrotypeFonts\b/.test(configText);
    const hasFontsProperty = /\bfonts\s*:\s*astrotypeFonts\b/.test(configText);

    const details = [];
    if (!hasModule || !hasState) {
      details.push(
        `fonts.mjs: ${hasModule ? "present" : "missing"}, fonts.state.json: ${
          hasState ? "present" : "missing"
        }.`
      );
    }

    if (fix) {
      let changed = false;
      if (!hasImport) {
        const importInjection = ensureAstroConfigHasAstrotypeImport(configText);
        if (importInjection.changed) {
          configText = importInjection.text;
          changed = true;
          fixesApplied.push("Added `astrotypeFonts` import to astro config.");
        } else if (importInjection.reason) {
          details.push(importInjection.reason);
        }
      }
      if (!hasFontsProperty) {
        const fontsInjection = ensureAstroConfigHasFontsProperty(configText);
        if (fontsInjection.changed) {
          configText = fontsInjection.text;
          changed = true;
          fixesApplied.push("Added `fonts: astrotypeFonts` to Astro config.");
        } else if (fontsInjection.reason) {
          details.push(fontsInjection.reason);
        }
      }
      if (changed) {
        fs.writeFileSync(astroConfigPath, configText);
      }
    }

    const finalText = fs.readFileSync(astroConfigPath, "utf-8");
    const finalHasImport = /\bastrotypeFonts\b/.test(finalText);
    const finalHasFontsProperty = /\bfonts\s*:\s*astrotypeFonts\b/.test(finalText);
    const hasBothRegistryFiles = hasModule && hasState;

    if (finalHasImport && finalHasFontsProperty && hasBothRegistryFiles) {
      results.push(
        makeResult(
          "astro-config-wiring",
          "Astro Fonts API wiring",
          "pass",
          "Astro config and astrotypes font files are wired correctly."
        )
      );
    } else {
      const message =
        finalHasImport && finalHasFontsProperty
          ? "Astro config is wired, but astrotypes font files are incomplete."
          : "Astro config is missing some astrotype font wiring.";
      results.push(
        makeResult("astro-config-wiring", "Astro Fonts API wiring", "warn", message, details)
      );
    }
  }

  return { results, fixesApplied };
}

export function summarizeResults(results) {
  const summary = { pass: 0, warn: 0, fail: 0 };
  for (const result of results) {
    if (result.status === "pass") summary.pass += 1;
    if (result.status === "warn") summary.warn += 1;
    if (result.status === "fail") summary.fail += 1;
  }
  summary.hasFailures = summary.fail > 0;
  summary.line = `PASS ${summary.pass} | WARN ${summary.warn} | FAIL ${summary.fail}`;
  summary.recommendation = summary.hasFailures
    ? "Fix FAIL checks and re-run `astrotypes doctor`."
    : summary.warn > 0
      ? "Doctor completed with warnings. Review suggestions above."
      : "Everything looks healthy.";
  return summary;
}

export function toJsonPayload({ targetDir, fix, results, fixesApplied }) {
  return {
    targetDir,
    fix,
    summary: summarizeResults(results),
    fixesApplied,
    results,
  };
}

export function formatInlineDetails(result) {
  if (!result.details || result.details.length === 0) return "";
  return ` (${formatList(result.details)})`;
}
