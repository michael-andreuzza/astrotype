export function validateFontEntry(entry) {
  if (!entry || typeof entry !== "object") return "Font entry must be an object";
  if (entry.type !== "astrotypes:font") return "Font entry type must be astrotypes:font";
  if (!entry.name || typeof entry.name !== "string") return "Font entry name is required";
  if (!entry.title || typeof entry.title !== "string") return "Font entry title is required";
  if (!entry.font || typeof entry.font !== "object") return "Font entry font block is required";
  if (!entry.font.family || typeof entry.font.family !== "string") {
    return "Font family is required";
  }
  if (!entry.font.variable || typeof entry.font.variable !== "string") {
    return "Font variable is required";
  }
  if (!Array.isArray(entry.font.weight)) return "Font weight must be an array";
  if (!Array.isArray(entry.font.subsets)) return "Font subsets must be an array";
  return null;
}

export function validatePairingEntry(entry) {
  if (!entry || typeof entry !== "object") return "Pairing entry must be an object";
  if (entry.type !== "astrotypes:pairing") {
    return "Pairing entry type must be astrotypes:pairing";
  }
  if (!entry.name || typeof entry.name !== "string") return "Pairing entry name is required";
  if (!entry.title || typeof entry.title !== "string") return "Pairing title is required";
  if (!entry.fonts || typeof entry.fonts !== "object") return "Pairing fonts block is required";
  for (const key of ["heading", "body"]) {
    if (!entry.fonts[key] || typeof entry.fonts[key] !== "string") {
      return `Pairing fonts.${key} is required`;
    }
  }
  if (!entry.tokens || typeof entry.tokens !== "object") return "Pairing tokens block is required";
  if (entry.id !== undefined) {
    if (typeof entry.id !== "string" || !entry.id.trim()) return "Pairing id must be a non-empty string";
  }
  if (entry.aliases !== undefined) {
    if (!Array.isArray(entry.aliases)) return "Pairing aliases must be an array";
    for (const a of entry.aliases) {
      if (typeof a !== "string" || !a.trim()) return "Each pairing alias must be a non-empty string";
    }
  }
  return null;
}

