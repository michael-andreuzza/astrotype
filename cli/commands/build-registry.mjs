import fs from "node:fs";
import path from "node:path";
import {
  PACKAGE_ROOT,
  PUBLIC_REGISTRY_DIR,
  PROJECT_ROOT,
  REGISTRY_FONTS_DIR,
  REGISTRY_PAIRINGS_DIR,
} from "../lib/paths.mjs";
import { ensureDir, listJsonFiles, writeJson } from "../lib/fs-utils.mjs";
import {
  buildRegistryIndex,
  getAllFonts,
  getAllPairings,
  validateRegistry,
} from "../lib/registry.mjs";
import { buildToolbarPairings } from "../lib/toolbar-data.mjs";

function copyRegistryItems(sourceDir) {
  const files = listJsonFiles(sourceDir);
  for (const fileName of files) {
    fs.copyFileSync(path.join(sourceDir, fileName), path.join(PUBLIC_REGISTRY_DIR, fileName));
  }
  return files.length;
}

/** Drop JSON blobs removed from `registry/fonts` or `registry/pairings` so CDN paths stay in sync. */
function pruneStalePublicRegistryJson(validBasenames) {
  for (const fileName of fs.readdirSync(PUBLIC_REGISTRY_DIR)) {
    if (!fileName.endsWith(".json") || fileName === "index.json") continue;
    if (validBasenames.has(fileName)) continue;
    fs.unlinkSync(path.join(PUBLIC_REGISTRY_DIR, fileName));
  }
}

export async function buildRegistryCommand() {
  ensureDir(PUBLIC_REGISTRY_DIR);
  const { fontErrors, pairingErrors } = validateRegistry();
  if (fontErrors.length || pairingErrors.length) {
    for (const error of [...fontErrors, ...pairingErrors]) {
      console.error(error);
    }
    process.exit(1);
  }

  const fontFiles = listJsonFiles(REGISTRY_FONTS_DIR);
  const pairingFiles = listJsonFiles(REGISTRY_PAIRINGS_DIR);
  const valid = new Set([...fontFiles, ...pairingFiles]);
  const fontCount = copyRegistryItems(REGISTRY_FONTS_DIR);
  const pairingCount = copyRegistryItems(REGISTRY_PAIRINGS_DIR);
  pruneStalePublicRegistryJson(valid);
  const baseUrl = process.env.BASE_URL || "https://astrotypes.com";
  const index = buildRegistryIndex(baseUrl);

  writeJson(path.join(PROJECT_ROOT, "registry.json"), index);
  writeJson(path.join(PUBLIC_REGISTRY_DIR, "index.json"), index);

  const toolbarPairings = buildToolbarPairings(getAllFonts(), getAllPairings());
  writeJson(
    path.join(PACKAGE_ROOT, "integration", "pairings.json"),
    toolbarPairings,
  );
  console.log(
    `Registry built: ${fontCount} fonts, ${pairingCount} pairings (${toolbarPairings.length} in toolbar data).`,
  );
}

