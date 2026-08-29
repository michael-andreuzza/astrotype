import path from "node:path";

/**
 * Fontshare’s public catalog exposes a small set of monospace families.
 * We rotate among them per pairing (stable hash from heading + body).
 */
export const FONTSHARE_MONO_REGISTRY_NAMES = [
  "jet-brains-mono",
  "azeret-mono-fontshare",
];

export function pickFontshareMono(heading, body) {
  const h = String(heading || "").trim();
  const b = String(body || "").trim();
  const s = `${h}|${b}`;
  let x = 0;
  for (let i = 0; i < s.length; i++) x = (Math.imul(31, x) + s.charCodeAt(i)) | 0;
  const idx = Math.abs(x) % FONTSHARE_MONO_REGISTRY_NAMES.length;
  return FONTSHARE_MONO_REGISTRY_NAMES[idx];
}

export function assertFontshareMonoFontsPresent(registryFontsDir, existsSync) {
  for (const name of FONTSHARE_MONO_REGISTRY_NAMES) {
    if (!existsSync(path.join(registryFontsDir, `${name}.json`))) {
      throw new Error(
        `Missing Fontshare mono font registry file "${name}.json". Run generate:fonts --provider fontshare.`,
      );
    }
  }
}
