import fs from "node:fs";
import path from "node:path";
import { GENERATED_DATA_DIR, REGISTRY_PAIRINGS_DIR } from "../lib/paths.mjs";
import { ensureDir, listJsonFiles, readJson } from "../lib/fs-utils.mjs";

export async function syncPairingsCommand() {
  ensureDir(GENERATED_DATA_DIR);
  const files = listJsonFiles(REGISTRY_PAIRINGS_DIR);
  const entries = files.map((fileName) =>
    readJson(path.join(REGISTRY_PAIRINGS_DIR, fileName))
  );

  const output = `// AUTO-GENERATED FILE. DO NOT EDIT.
// Source: registry/pairings/*.json

export const PAIRINGS_DATA = ${JSON.stringify(entries, null, 2)};
`;

  fs.writeFileSync(path.join(GENERATED_DATA_DIR, "pairings.generated.mjs"), output);
  console.log(`Synced ${entries.length} pairings to src/data/pairings.generated.mjs`);
}

