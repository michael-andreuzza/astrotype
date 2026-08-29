import path from "node:path";
import { fileURLToPath } from "node:url";

const CURRENT_FILE = fileURLToPath(import.meta.url);
const CURRENT_DIR = path.dirname(CURRENT_FILE);

export const PACKAGE_ROOT = path.resolve(CURRENT_DIR, "..", "..");
export const PROJECT_ROOT = process.cwd();
export const REGISTRY_DIR = path.join(PACKAGE_ROOT, "registry");
export const REGISTRY_FONTS_DIR = path.join(REGISTRY_DIR, "fonts");
export const REGISTRY_PAIRINGS_DIR = path.join(REGISTRY_DIR, "pairings");
export const PUBLIC_DIR = path.join(PROJECT_ROOT, "public");
export const PUBLIC_REGISTRY_DIR = path.join(PUBLIC_DIR, "registry");
export const GENERATED_DATA_DIR = path.join(PROJECT_ROOT, "src", "data");

export function toKebab(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

