#!/usr/bin/env node
import { generateFontsCommand } from "../cli/commands/generate-fonts.mjs";
import { generateFontshareFontsCommand } from "../cli/commands/generate-fontshare-fonts.mjs";
import { syncFontsharePairsCommand } from "../cli/commands/sync-fontshare-pairs.mjs";
import { generateCandidatesCommand } from "../cli/commands/generate-candidates.mjs";
import { syncPairingsCommand } from "../cli/commands/sync-pairings.mjs";
import { buildRegistryCommand } from "../cli/commands/build-registry.mjs";
import { addPairingCommand } from "../cli/commands/add.mjs";
import { addFontCommand } from "../cli/commands/add-font.mjs";
import { doctorCommand } from "../cli/commands/doctor.mjs";

function printHelp() {
  console.log(`astrotypes CLI

Usage:
  astrotypes generate:fonts [--api-key <key>] [--target <n>]
  astrotypes generate:fonts --provider fontshare
  astrotypes generate:candidates [--target <n>]
  astrotypes sync:fontshare-pairs
  astrotypes sync:pairings
  astrotypes build:registry
  astrotypes add <pairing> [--cwd <path>] [--mode <astro|css>] [--css-only] [--cdn google|bunny] [--provider google|fontshare]
  astrotypes add:font <font> [--cwd <path>] [--mode <astro|css>] [--css-only] [--cdn google|bunny] [--provider google|fontshare]
  astrotypes doctor [--cwd <path>] [--fix] [--json]
`);
}

async function run() {
  const [, , command, ...args] = process.argv;
  if (!command || command === "--help" || command === "-h") {
    printHelp();
    return;
  }

  if (command === "generate:fonts") {
    const providerFlag = args.indexOf("--provider");
    const provider =
      providerFlag >= 0 ? String(args[providerFlag + 1] || "").toLowerCase() : "google";
    if (provider === "fontshare") {
      return generateFontshareFontsCommand();
    }
    if (provider !== "google") {
      console.error(
        `Unknown --provider "${provider}". Use google (default) or fontshare.`,
      );
      process.exit(1);
    }
    let apiKey;
    let targetFonts;
    const apiKeyFlag = args.indexOf("--api-key");
    if (apiKeyFlag >= 0) apiKey = args[apiKeyFlag + 1];
    const targetFlag = args.indexOf("--target");
    if (targetFlag >= 0) targetFonts = Number(args[targetFlag + 1]);
    return generateFontsCommand({ apiKey, targetFonts });
  }
  if (command === "sync:fontshare-pairs") {
    return syncFontsharePairsCommand();
  }
  if (command === "generate:candidates") {
    let targetPairings;
    const targetFlag = args.indexOf("--target");
    if (targetFlag >= 0) targetPairings = Number(args[targetFlag + 1]);
    return generateCandidatesCommand({ targetPairings });
  }
  if (command === "sync:pairings") return syncPairingsCommand();
  if (command === "build:registry") return buildRegistryCommand();
  if (command === "doctor") {
    let cwd;
    const cwdFlag = args.indexOf("--cwd");
    if (cwdFlag >= 0) cwd = args[cwdFlag + 1];
    const fix = args.includes("--fix");
    const json = args.includes("--json");
    return doctorCommand({ cwd, fix, json });
  }
  if (command === "add") {
    const pairing = args[0];
    if (!pairing) {
      console.error("Missing pairing name. Example: astrotypes add product");
      process.exit(1);
    }
    let cwd;
    const cwdFlag = args.indexOf("--cwd");
    if (cwdFlag >= 0) cwd = args[cwdFlag + 1];
    let mode;
    const modeFlag = args.indexOf("--mode");
    if (modeFlag >= 0) mode = args[modeFlag + 1];
    if (args.includes("--css-only")) mode = "css";
    let provider;
    const providerFlag = args.indexOf("--provider");
    if (providerFlag >= 0) provider = args[providerFlag + 1];
    let cdn;
    const cdnFlag = args.indexOf("--cdn");
    if (cdnFlag >= 0) cdn = args[cdnFlag + 1];
    return addPairingCommand(pairing, {
      cwd,
      mode,
      cdn,
      provider,
      providerExplicit: providerFlag >= 0,
    });
  }
  if (command === "add:font") {
    const font = args[0];
    if (!font) {
      console.error("Missing font name. Example: astrotypes add:font inter");
      process.exit(1);
    }
    let cwd;
    const cwdFlag = args.indexOf("--cwd");
    if (cwdFlag >= 0) cwd = args[cwdFlag + 1];
    let mode;
    const modeFlag = args.indexOf("--mode");
    if (modeFlag >= 0) mode = args[modeFlag + 1];
    if (args.includes("--css-only")) mode = "css";
    let provider;
    const providerFlag = args.indexOf("--provider");
    if (providerFlag >= 0) provider = args[providerFlag + 1];
    let cdn;
    const cdnFlag = args.indexOf("--cdn");
    if (cdnFlag >= 0) cdn = args[cdnFlag + 1];
    return addFontCommand(font, {
      cwd,
      mode,
      cdn,
      provider,
      providerExplicit: providerFlag >= 0,
    });
  }

  console.error(`Unknown command: ${command}`);
  printHelp();
  process.exit(1);
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});

