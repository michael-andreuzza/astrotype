/**
 * Astro integration exposing the Astrotypes dev toolbar app.
 *
 * Usage in astro.config.mjs:
 *   import astrotype from "astrotype/integration";
 *   export default defineConfig({ integrations: [astrotype()] });
 */
export default function astrotypeIntegration() {
  return {
    name: "astrotype",
    hooks: {
      "astro:config:setup"({ addDevToolbarApp }) {
        addDevToolbarApp({
          id: "astrotype",
          name: "Astrotypes",
          // Astrotypes logo (interlocking circles), thicker strokes for legibility at toolbar size.
          icon: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 452 484" fill="none" stroke="currentColor" stroke-width="28" stroke-miterlimit="10"><path d="M225.812 475.891C290.534 475.891 343.003 423.423 343.003 358.701C343.003 293.978 290.534 241.51 225.812 241.51C161.089 241.51 108.621 293.978 108.621 358.701C108.621 423.423 161.089 475.891 225.812 475.891Z"/><path d="M225.812 241.875C290.534 241.875 343.003 189.407 343.003 124.685C343.003 59.9624 290.534 7.49438 225.812 7.49438C161.089 7.49438 108.621 59.9624 108.621 124.685C108.621 189.407 161.089 241.875 225.812 241.875Z"/><path d="M327.304 300.288C392.027 300.288 444.494 247.82 444.494 183.098C444.494 118.375 392.027 65.9071 327.304 65.9071C262.581 65.9071 210.114 118.375 210.114 183.098C210.114 247.82 262.581 300.288 327.304 300.288Z"/><path d="M124.685 417.479C189.407 417.479 241.875 365.01 241.875 300.288C241.875 235.565 189.407 183.098 124.685 183.098C59.9623 183.098 7.49438 235.565 7.49438 300.288C7.49438 365.01 59.9623 417.479 124.685 417.479Z"/><path d="M124.685 300.288C189.407 300.288 241.875 247.82 241.875 183.098C241.875 118.375 189.407 65.9071 124.685 65.9071C59.9623 65.9071 7.49438 118.375 7.49438 183.098C7.49438 247.82 59.9623 300.288 124.685 300.288Z"/><path d="M327.304 417.479C392.027 417.479 444.494 365.01 444.494 300.288C444.494 235.565 392.027 183.098 327.304 183.098C262.581 183.098 210.114 235.565 210.114 300.288C210.114 365.01 262.581 417.479 327.304 417.479Z"/></svg>`,
          entrypoint: new URL("./app.mjs", import.meta.url),
        });
      },
    },
  };
}
