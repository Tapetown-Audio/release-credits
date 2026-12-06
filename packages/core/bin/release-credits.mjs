#!/usr/bin/env node
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import {
  EXAMPLE_INDIE_EP,
  EXAMPLE_LIVE_SESSION,
  PROJECT_SCHEMA_VERSION,
  generateAllOutputs,
  parseProjectJson,
  serializeProject,
} from "../src/index.js";

const VERSION = PROJECT_SCHEMA_VERSION;

const HELP_TEXT = `release-credits v${VERSION}
Format music release credits once for Bandcamp, YouTube, distributors,
press sheets, MusicBrainz/Discogs, and Schema.org MusicAlbum JSON-LD.

Usage:
  release-credits <input.json> [options]
  release-credits --init [output.json] [--live]

Options:
  --format <name>   Output format: all (default), bandcamp, youtube,
                    distributors, press, musicbrainz, jsonld, script
  --out <dir>       Write all 6 formatted files into a directory
  --init [file]     Write an example release-credits.json file (default: release-credits.json)
  --live            With --init, write the live-session example instead of the indie EP
  --strict          Exit with code 1 if any validation warnings are present
  --quiet           Suppress validation summary on stderr
  -h, --help        Show this help message
  -v, --version     Show version

Examples:
  release-credits --init release-credits.json
  release-credits release-credits.json --format bandcamp
  release-credits release-credits.json --format jsonld
  release-credits release-credits.json --out ./credits-export
  cat release-credits.json | release-credits - --format press
`;

const VALID_FORMATS = new Set([
  "all",
  "bandcamp",
  "youtube",
  "distributors",
  "press",
  "musicbrainz",
  "jsonld",
  "script",
]);

function parseArgs(argv) {
  const opts = {
    input: null,
    format: "all",
    outDir: null,
    init: false,
    initPath: "release-credits.json",
    live: false,
    strict: false,
    quiet: false,
    help: false,
    version: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      opts.help = true;
    } else if (arg === "-v" || arg === "--version") {
      opts.version = true;
    } else if (arg === "--strict") {
      opts.strict = true;
    } else if (arg === "--quiet") {
      opts.quiet = true;
    } else if (arg === "--live") {
      opts.live = true;
    } else if (arg === "--init") {
      opts.init = true;
      const next = argv[i + 1];
      if (next && !next.startsWith("-")) {
        opts.initPath = next;
        i += 1;
      }
    } else if (arg === "--format" || arg === "-f") {
      const next = argv[++i];
      if (!next || !VALID_FORMATS.has(next)) {
        throw new Error(
          `Unknown --format "${next ?? ""}". Choose one of: ${[...VALID_FORMATS].join(", ")}.`
        );
      }
      opts.format = next;
    } else if (arg === "--out" || arg === "-o") {
      const next = argv[++i];
      if (!next) throw new Error("Missing directory path after --out.");
      opts.outDir = next;
    } else if (arg.startsWith("-") && arg !== "-") {
      throw new Error(`Unknown option: ${arg}`);
    } else if (!opts.input) {
      opts.input = arg;
    } else {
      throw new Error(`Unexpected extra argument: ${arg}`);
    }
  }

  return opts;
}

function readInput(inputArg) {
  if (inputArg === "-") {
    return readFileSync(0, "utf8");
  }
  return readFileSync(resolve(process.cwd(), inputArg), "utf8");
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`Error: ${err.message}\n`);
    process.exit(1);
  }

  if (opts.help) {
    process.stdout.write(HELP_TEXT);
    return;
  }

  if (opts.version) {
    process.stdout.write(`${VERSION}\n`);
    return;
  }

  if (opts.init) {
    const sample = opts.live ? EXAMPLE_LIVE_SESSION : EXAMPLE_INDIE_EP;
    const target = resolve(process.cwd(), opts.initPath);
    writeFileSync(target, serializeProject(sample), "utf8");
    process.stdout.write(`Wrote example release project -> ${target}\n`);
    return;
  }

  if (!opts.input) {
    process.stderr.write("Error: Provide an input JSON file (or '-' for stdin), or run with --init.\n");
    process.stderr.write("Run `release-credits --help` for usage.\n");
    process.exit(1);
  }

  let raw;
  try {
    raw = readInput(opts.input);
  } catch (err) {
    process.stderr.write(`Error reading input: ${err.message}\n`);
    process.exit(1);
  }

  const parsed = parseProjectJson(raw);
  if (!parsed.ok || !parsed.release) {
    process.stderr.write(`Error: ${parsed.error}\n`);
    process.exit(1);
  }

  const result = generateAllOutputs(parsed.release);
  const { validation, outputs } = result;

  if (!opts.quiet) {
    if (validation.errors.length > 0) {
      process.stderr.write(`Validation errors (${validation.errors.length}):\n`);
      for (const e of validation.errors) {
        process.stderr.write(`  [ERROR] ${e.code} (${e.field}): ${e.message}\n`);
      }
    }
    if (validation.warnings.length > 0) {
      process.stderr.write(`Validation warnings (${validation.warnings.length}):\n`);
      for (const w of validation.warnings) {
        process.stderr.write(`  [WARN] ${w.code} (${w.field}): ${w.message}\n`);
      }
    }
  }

  if (!validation.valid) {
    process.exit(1);
  }

  if (opts.strict && validation.warnings.length > 0) {
    process.exit(1);
  }

  if (opts.outDir) {
    const outPath = resolve(process.cwd(), opts.outDir);
    mkdirSync(outPath, { recursive: true });
    writeFileSync(resolve(outPath, "bandcamp.txt"), outputs.bandcamp + "\n", "utf8");
    writeFileSync(resolve(outPath, "youtube.txt"), outputs.youtube + "\n", "utf8");
    writeFileSync(resolve(outPath, "distributors.txt"), outputs.distributors + "\n", "utf8");
    writeFileSync(resolve(outPath, "press-sheet.txt"), outputs.press + "\n", "utf8");
    writeFileSync(
      resolve(outPath, "musicbrainz-discogs.txt"),
      outputs.musicbrainzDiscogs + "\n",
      "utf8"
    );
    writeFileSync(resolve(outPath, "schema.jsonld"), outputs.jsonLd + "\n", "utf8");
    writeFileSync(resolve(outPath, "schema-embed.html"), outputs.jsonLdScript + "\n", "utf8");
    if (!opts.quiet) {
      process.stderr.write(`Wrote 7 credit export files -> ${outPath}\n`);
    }
    return;
  }

  switch (opts.format) {
    case "bandcamp":
      process.stdout.write(outputs.bandcamp + "\n");
      break;
    case "youtube":
      process.stdout.write(outputs.youtube + "\n");
      break;
    case "distributors":
      process.stdout.write(outputs.distributors + "\n");
      break;
    case "press":
      process.stdout.write(outputs.press + "\n");
      break;
    case "musicbrainz":
      process.stdout.write(outputs.musicbrainzDiscogs + "\n");
      break;
    case "jsonld":
      process.stdout.write(outputs.jsonLd + "\n");
      break;
    case "script":
      process.stdout.write(outputs.jsonLdScript + "\n");
      break;
    case "all":
    default: {
      const bundle = [
        "=== 1. BANDCAMP CREDITS ===",
        outputs.bandcamp,
        "",
        "=== 2. YOUTUBE DESCRIPTION ===",
        outputs.youtube,
        "",
        "=== 3. DISTRIBUTOR CHECKLIST ===",
        outputs.distributors,
        "",
        "=== 4. PRESS RELEASE / ONE-SHEET ===",
        outputs.press,
        "",
        "=== 5. MUSICBRAINZ & DISCOGS ===",
        outputs.musicbrainzDiscogs,
        "",
        "=== 6. SCHEMA.ORG JSON-LD ===",
        outputs.jsonLd,
      ].join("\n");
      process.stdout.write(bundle + "\n");
      break;
    }
  }
}

main();
