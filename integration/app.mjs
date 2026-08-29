/**
 * Astrotypes dev toolbar app: browse curated pairings, preview one on the page
 * you are looking at, and copy the matching `npx astrotype add` command.
 *
 * Previews work by injecting the pairing's CDN stylesheets plus a <style>
 * overriding heading/body font families. Reset removes everything.
 */
import { defineToolbarApp } from "astro/toolbar";
import pairings from "./pairings.json";

const PREVIEW_ATTR = "data-astrotype-preview";

function clearPreview() {
  for (const node of document.querySelectorAll(`[${PREVIEW_ATTR}]`)) {
    node.remove();
  }
}

/**
 * Follow the host page's theme: explicit `.dark`/`.light` class or
 * `data-theme` on <html> wins, otherwise the OS preference decides.
 */
function pageIsDark() {
  const root = document.documentElement;
  const theme = (root.dataset.theme || "").toLowerCase();
  if (root.classList.contains("dark") || theme === "dark") return true;
  if (root.classList.contains("light") || theme === "light") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function applyPreview(pairing) {
  clearPreview();
  for (const href of pairing.stylesheets) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.setAttribute(PREVIEW_ATTR, "");
    document.head.appendChild(link);
  }
  const style = document.createElement("style");
  style.setAttribute(PREVIEW_ATTR, "");
  style.textContent = [
    `h1, h2, h3, h4, h5, h6 { font-family: "${pairing.headingFamily}", sans-serif !important; }`,
    `body, p, li, a, button, input, textarea, blockquote { font-family: "${pairing.bodyFamily}", sans-serif !important; }`,
  ].join("\n");
  document.head.appendChild(style);
}

export default defineToolbarApp({
  init(canvas, app) {
    const windowEl = document.createElement("astro-dev-toolbar-window");

    const style = document.createElement("style");
    // Tokens mirror the Astrotypes site palette (src/styles/colors.css).
    style.textContent = `
      :host astro-dev-toolbar-window {
        gap: 0;
      }
      astro-dev-toolbar-window {
        --at-background: oklch(0.145 0 0);
        --at-foreground: oklch(0.985 0 0);
        --at-muted: oklch(0.269 0 0);
        --at-muted-foreground: oklch(0.708 0 0);
        --at-border: oklch(1 0 0 / 10%);
        --at-input: oklch(0.269 0 0);
        --at-ring: oklch(0.556 0 0);
        --at-primary: oklch(0.985 0 0);
        --at-primary-foreground: oklch(0.205 0 0);
        font-family: "Geist", ui-sans-serif, system-ui, sans-serif;
        background: var(--at-background);
        color: var(--at-foreground);
        border-color: var(--at-border);
        max-width: 640px;
        margin-inline: auto;
        border-radius: 14px;
        padding: 8px;
        box-sizing: border-box;
      }
      astro-dev-toolbar-window[data-theme="light"] {
        --at-background: oklch(1 0 0);
        --at-foreground: oklch(0.145 0 0);
        --at-muted: oklch(0.97 0 0);
        --at-muted-foreground: oklch(0.556 0 0);
        --at-border: oklch(0.922 0 0);
        --at-input: oklch(0.922 0 0);
        --at-ring: oklch(0.708 0 0);
        --at-primary: oklch(0.205 0 0);
        --at-primary-foreground: oklch(0.985 0 0);
        box-shadow: 0 8px 24px oklch(0 0 0 / 10%);
      }
      .astrotype-button {
        border: none;
        border-radius: 9999px;
        font-family: inherit;
        font-size: 12px;
        font-weight: 500;
        line-height: 1;
        padding: 7px 14px;
        cursor: pointer;
        transition: filter 0.3s, background-color 0.15s;
      }
      .astrotype-button.secondary {
        background: var(--at-muted);
        color: var(--at-foreground);
      }
      .astrotype-button.primary {
        background: var(--at-primary);
        color: var(--at-primary-foreground);
      }
      .astrotype-button:hover {
        filter: invert(1);
      }
      .astrotype-search-shell {
        display: flex;
        align-items: center;
        gap: 10px;
        background: color-mix(in oklab, var(--at-input) 30%, transparent);
        border: 1px solid color-mix(in oklab, var(--at-input) 30%, transparent);
        border-radius: 10px;
        padding: 0 14px;
        margin-bottom: 8px;
      }
      .astrotype-search-shell svg {
        width: 16px;
        height: 16px;
        flex-shrink: 0;
        color: var(--at-muted-foreground);
      }
      .astrotype-search-shell:focus-within {
        box-shadow: 0 0 0 3px color-mix(in oklab, var(--at-ring) 30%, transparent);
      }
      .astrotype-search {
        flex: 1;
        min-width: 0;
        background: transparent;
        border: none;
        color: var(--at-foreground);
        font-family: inherit;
        font-size: 14px;
        padding: 12px 0;
        outline: none;
      }
      .astrotype-search::placeholder {
        color: var(--at-muted-foreground);
      }
      .astrotype-list {
        list-style: none;
        margin: 0;
        padding: 0;
        overflow-y: auto;
        max-height: 288px;
        scrollbar-width: thin;
        scrollbar-color: var(--at-border) transparent;
      }
      .astrotype-list::-webkit-scrollbar {
        width: 6px;
      }
      .astrotype-list::-webkit-scrollbar-track {
        background: transparent;
      }
      .astrotype-list::-webkit-scrollbar-thumb {
        background: var(--at-border);
        border-radius: 9999px;
      }
      .astrotype-list button {
        display: flex;
        width: 100%;
        align-items: baseline;
        justify-content: space-between;
        gap: 12px;
        background: none;
        border: none;
        border-radius: 10px;
        color: var(--at-foreground);
        font-family: inherit;
        font-size: 14px;
        font-weight: 500;
        text-align: left;
        padding: 10px 14px;
        cursor: pointer;
      }
      .astrotype-list button:hover,
      .astrotype-list button[aria-pressed="true"] {
        background: var(--at-muted);
      }
      .astrotype-list .fonts {
        color: var(--at-muted-foreground);
        font-size: 13px;
        font-weight: 400;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .astrotype-footer {
        display: flex;
        align-items: center;
        gap: 8px;
        /* Negative margins pull the border through the window's 8px padding. */
        margin: 8px -8px 0;
        padding: 10px 22px 4px;
        border-top: 1px solid var(--at-border);
      }
      .astrotype-command {
        flex: 1;
        min-width: 0;
        font-size: 12px;
        font-weight: 500;
        color: var(--at-muted-foreground);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .astrotype-command.has-selection {
        color: var(--at-foreground);
      }
      .astrotype-empty {
        font-size: 13px;
        color: var(--at-muted-foreground);
        padding: 8px 14px;
        margin: 0;
      }
    `;
    windowEl.appendChild(style);

    const searchShell = document.createElement("div");
    searchShell.className = "astrotype-search-shell";
    searchShell.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`;
    const search = document.createElement("input");
    search.className = "astrotype-search";
    search.type = "search";
    search.placeholder = `Find one of ${pairings.length} pairings…`;
    searchShell.appendChild(search);
    windowEl.appendChild(searchShell);

    const list = document.createElement("ul");
    list.className = "astrotype-list";
    windowEl.appendChild(list);

    const footer = document.createElement("div");
    footer.className = "astrotype-footer";
    windowEl.appendChild(footer);

    let selected = null;

    function makeResetButton() {
      const resetButton = document.createElement("button");
      resetButton.type = "button";
      resetButton.className = "astrotype-button secondary";
      resetButton.textContent = "Reset";
      resetButton.addEventListener("click", () => {
        clearPreview();
        selected = null;
        renderList(search.value);
        renderFooter();
      });
      return resetButton;
    }

    function renderFooter() {
      footer.replaceChildren();
      const command = document.createElement("span");
      command.className = "astrotype-command";
      if (!selected) {
        command.textContent = "Select a pairing to preview it on this page.";
        footer.appendChild(command);
        return;
      }
      const installCommand = `npx astrotype add ${selected.slug}`;
      command.classList.add("has-selection");
      command.textContent = installCommand;
      command.title = installCommand;
      footer.appendChild(command);

      const copyButton = document.createElement("button");
      copyButton.type = "button";
      copyButton.className = "astrotype-button primary";
      copyButton.textContent = "Copy";
      copyButton.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(installCommand);
          copyButton.textContent = "Copied!";
          setTimeout(() => {
            copyButton.textContent = "Copy";
          }, 1200);
        } catch {
          /* clipboard unavailable (e.g. insecure context) */
        }
      });
      footer.appendChild(makeResetButton());
      footer.appendChild(copyButton);
    }

    function renderList(query) {
      const q = String(query || "").trim().toLowerCase();
      const matches = q
        ? pairings.filter((pairing) =>
            `${pairing.label} ${pairing.headingFamily} ${pairing.bodyFamily} ${pairing.slug}`
              .toLowerCase()
              .includes(q),
          )
        : pairings;

      list.replaceChildren();
      if (matches.length === 0) {
        const empty = document.createElement("p");
        empty.className = "astrotype-empty";
        empty.textContent = "No pairings match.";
        list.appendChild(empty);
        return;
      }
      for (const pairing of matches) {
        const item = document.createElement("li");
        const button = document.createElement("button");
        button.type = "button";
        button.setAttribute(
          "aria-pressed",
          selected?.slug === pairing.slug ? "true" : "false",
        );

        const label = document.createElement("span");
        label.textContent = pairing.label;
        button.appendChild(label);

        const fonts = document.createElement("span");
        fonts.className = "fonts";
        fonts.textContent =
          pairing.headingFamily === pairing.bodyFamily
            ? pairing.headingFamily
            : `${pairing.headingFamily} + ${pairing.bodyFamily}`;
        button.appendChild(fonts);

        button.addEventListener("click", () => {
          selected = pairing;
          applyPreview(pairing);
          renderList(search.value);
          renderFooter();
        });
        item.appendChild(button);
        list.appendChild(item);
      }
    }

    search.addEventListener("input", () => renderList(search.value));

    const syncTheme = () => {
      windowEl.dataset.theme = pageIsDark() ? "dark" : "light";
    };
    syncTheme();
    const themeObserver = new MutationObserver(syncTheme);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme"],
    });
    window
      .matchMedia("(prefers-color-scheme: dark)")
      .addEventListener("change", syncTheme);

    renderList("");
    renderFooter();
    canvas.appendChild(windowEl);

    app.onToggled(({ state }) => {
      if (state) search.focus();
    });
  },
});
