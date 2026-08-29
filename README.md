# Astrotype

The CLI and Astro dev toolbar app behind [Astrotypes](https://astrotypes.com) — ready-made font pairings and single-family picks for Astro projects. Browse, test, and install typography with one command.

## Documentation

Visit [astrotypes.com/how-it-works](https://astrotypes.com/how-it-works) for the full documentation.

## Install a pairing

```bash
npx astrotype add oyster
```

Or with your package manager:

```bash
npm exec astrotype add oyster
yarn dlx astrotype add oyster
pnpm dlx astrotype add oyster
bunx astrotype add oyster
```

Install a single font:

```bash
npx astrotype add:font inter
```

## Dev toolbar app

Preview any of the 200+ curated pairings live on your own pages, right from the Astro dev toolbar — no config edits, no reloads, nothing written to disk until you run the CLI.

```bash
npm i -D astrotype
```

```js
// astro.config.mjs
import astrotype from "astrotype/integration";

export default defineConfig({
  integrations: [astrotype()],
});
```

Open the Astrotypes app in the dev toolbar, search a pairing, click to preview it on the page you're building, and copy the matching install command when you've picked a winner. It follows your site's light/dark theme, and previews load from Bunny/Fontshare CDNs.

## Doctor

Audit your Astrotypes setup:

```bash
npx astrotype doctor
```

Apply safe fixes automatically:

```bash
npx astrotype doctor --fix
```

## Contributing

Please read the [contributing guide](./CONTRIBUTING.md).

## Sponsors

If you find Astrotypes useful, consider [sponsoring the project](https://github.com/sponsors/michael-andreuzza).

## License

Licensed under the [MIT license](./LICENSE).
