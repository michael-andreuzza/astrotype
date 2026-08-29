/**
 * Compact pairing data for the Astro dev toolbar app (`integration/`).
 * Mirrors the preview logic in `src/lib/pairingGridHelpers.ts`: only pairings
 * whose fonts can be loaded from a CDN stylesheet (Google-compat via Bunny,
 * or Fontshare) are included, deduped by heading+body stack.
 */

const GOOGLE_COMPAT_FONT_CSS_ORIGIN = "https://fonts.bunny.net";

function googleFontStylesheetHref(family) {
  const q = encodeURIComponent(family).replace(/%20/g, "+");
  return `${GOOGLE_COMPAT_FONT_CSS_ORIGIN}/css2?family=${q}:wght@400;500;600;700&display=swap`;
}

function fontshareStylesheetHref(slug) {
  return `https://api.fontshare.com/v2/css?f[]=${encodeURIComponent(`${slug}@400,500,600,700`)}&display=swap`;
}

function toTitle(value) {
  return String(value)
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/** CSS family name matching the loaded stylesheet, or null if not CDN-loadable. */
function fontPreviewInfo(font) {
  if (!font) return null;
  if (font.font?.provider === "google") {
    const family = String(font.font.family || font.title).replace(
      / Variable$/,
      "",
    );
    return { family, stylesheet: googleFontStylesheetHref(family) };
  }
  if (font.font?.provider === "fontshare") {
    const slug = String(font.font.slug || font.name).trim();
    if (!slug) return null;
    return {
      family: String(font.font.family || font.title),
      stylesheet: fontshareStylesheetHref(slug),
    };
  }
  return null;
}

function pairingDisplayLabel(pairing) {
  const t = pairing.title?.trim();
  if (t && t.includes(" - ")) return t.split(" - ")[0].trim();
  return toTitle(pairing.name).replace(/ /g, "");
}

function pairingInstallSlug(pairing) {
  const { heading, body } = pairing.fonts;
  if (heading === body) return heading;
  return `${heading}+${body}`;
}

export function buildToolbarPairings(fonts, pairings) {
  const fontByName = new Map(fonts.map((font) => [font.name, font]));
  const seenStacks = new Set();
  const items = [];

  for (const pairing of pairings) {
    const stackKey = `${pairing.fonts.heading}+${pairing.fonts.body}`;
    if (seenStacks.has(stackKey)) continue;

    const heading = fontPreviewInfo(fontByName.get(pairing.fonts.heading));
    const body = fontPreviewInfo(fontByName.get(pairing.fonts.body));
    if (!heading || !body) continue;

    seenStacks.add(stackKey);
    items.push({
      label: pairingDisplayLabel(pairing),
      slug: pairingInstallSlug(pairing),
      headingFamily: heading.family,
      bodyFamily: body.family,
      stylesheets: [...new Set([heading.stylesheet, body.stylesheet])],
    });
  }

  items.sort((a, b) => a.label.localeCompare(b.label));
  return items;
}
