# release-credits (`@tapetown-audio/release-credits`)

Release Credits takes one set of credits for an album, EP, single or live session and formats it for Bandcamp, YouTube descriptions, distributor forms, press sheets, MusicBrainz, Discogs and your own website. Use it at [credits.tapetownstudio.com](https://credits.tapetownstudio.com/).

Zero-dependency release credits validator, formatter, CLI, and browser app (`credits.tapetownstudio.com`) from [Tapetown Studio](https://www.tapetownstudio.com/).

Enter your album, EP, single, or live session metadata once and generate six clean, ready-to-paste outputs:

1. **Bandcamp album and track credits block** (standard English role labels + per-track overrides)
2. **YouTube video description credits block** (clickable URLs and canonical studio/engineer lines)
3. **Distributor credits checklist** tailored for **DistroKid**, **TuneCore**, **CD Baby**, and **Amuse** (showing exact UI field names and how Apple Music, Tidal, and Spotify display each role)
4. **Press Release / One-Sheet credits block** (compact fact box + single copy-paste credit line for writers)
5. **MusicBrainz and Discogs submission cheat-sheet** (`recorded at`, `produced by`, `recorded by`, `mixed by`, `mastered by`, plus `sameAs` links)
6. **Valid Schema.org `MusicAlbum` + `MusicRecording` JSON-LD** (`byArtist`, `producer`, `contributor`, `recordLabel`, `locationCreated`, `isrcCode`, `gtin12`/`gtin13`, `sameAs`, zero empty fields, and XSS-safe `<script type="application/ld+json">` output ready for Wix, Squarespace, WordPress, or Bandzoogle)

## Why this exists

In [Tapetown Studio's audit of 328 independent music press articles across 19 countries](https://www.tapetownstudio.com/post/how-music-blogs-cover-live-sessions), 8 of 214 live-session articles and 22 of 103 record articles named who recorded or mixed the audio. Distributors also hide engineering fields behind post-upload menus, and bands rarely have time to retype credits six different ways on release week.

`release-credits` solves that with one portable `release-credits.json` file that runs 100% locally with zero accounts, zero uploads, and zero tracking.

## Validation built in

- **ISRC:** Validates `CC-XXX-YY-NNNNN` (or compact 12-character form) and catches duplicate ISRCs across tracks.
- **UPC-A / EAN-13:** Validates 12-digit and 13-digit barcodes including the GS1 Modulo-10 check digit.
- **Dates:** Strict `YYYY-MM-DD` real calendar validation (catches non-existent dates like `2026-02-29`).
- **URLs:** Permits only valid `https://` and `http://` links (rejects `javascript:` and malformed URLs).
- **Durations:** Parses `M:SS`, `H:MM:SS`, or ISO 8601 (`PT3M42S`).
- **Missing engineer warnings:** Flags missing recording, mixing, or mastering engineer roles before release.

## Quick start (CLI)

```sh
# Not on npm: clone it and run it with Node.js 18+
git clone https://github.com/Tapetown-Audio/release-credits.git

# 1. Create an example release-credits.json file
node release-credits/packages/core/bin/release-credits.mjs --init release-credits.json

# 2. Print a single format to stdout
node release-credits/packages/core/bin/release-credits.mjs release-credits.json --format bandcamp
node release-credits/packages/core/bin/release-credits.mjs release-credits.json --format jsonld

# 3. Export all 6 formats into a folder
node release-credits/packages/core/bin/release-credits.mjs release-credits.json --out ./credits-export
```

## Quick start (JavaScript / TypeScript)

```ts
import {
  EXAMPLE_INDIE_EP,
  generateAllOutputs,
  validateRelease,
  serializeProject,
  parseProjectJson,
} from "@tapetown-audio/release-credits";

const { validation, outputs } = generateAllOutputs(EXAMPLE_INDIE_EP);

console.log(validation.status);       // "pass" | "warn" | "fail"
console.log(outputs.bandcamp);        // Bandcamp album & track credits
console.log(outputs.youtube);         // YouTube description credits
console.log(outputs.distributors);    // DistroKid / TuneCore / CD Baby / Amuse checklist
console.log(outputs.press);           // Compact press one-sheet credits
console.log(outputs.musicbrainzDiscogs); // MusicBrainz & Discogs cheat-sheet
console.log(outputs.jsonLdScript);    // XSS-safe <script type="application/ld+json"> block
```

## Repository layout

- `packages/core/` - Zero-dependency ESM library (`@tapetown-audio/release-credits`), TypeScript declarations (`src/index.d.ts`), CLI (`bin/release-credits.mjs`), and `node:test` unit suite.
- `site/` - Standalone static Cloudflare Workers app for `credits.tapetownstudio.com` (`npm run build` syncs `packages/core/src/` into `site/public/core/`).
- `INTEGRATION_ARTISTS_APP.md` - Integration guide for pre-filling credits inside `artists.tapetownstudio.com` ("I studiet") at project wrap-up.
- `DEPLOY_CHECKLIST.md` - Cloudflare Workers and Wix DNS deployment checklist.

## Development & testing

```sh
npm test       # Run all unit and CLI tests (zero external dependencies)
npm run build  # Sync packages/core/src -> site/public/core
npm run dev    # Build and preview locally on http://127.0.0.1:8789
```

## About Tapetown Studio

Built and maintained by [Tapetown Studio](https://www.tapetownstudio.com/): mix studio in central Aarhus (open and operating), recording studio on Djursland, and building [The Reserve](https://thereserve.dk/) at Friland on Djursland inside Mols Bjerge National Park (about 30 minutes from Aarhus, under 10 minutes from Aarhus Airport), opening in 2027.

Since 2011 (founded at Feedback in Viby), the studio team has worked with more than 200 artists. Mastering is handled in-house (Gustav Scheel), and with Emil Thomsen at ET Mastering.

- **Rasmus Bredvig** - producer and mixing engineer ([tapetownstudio.com/rasmus-bredvig](https://www.tapetownstudio.com/rasmus-bredvig) | [ORCID](https://orcid.org/0009-0009-3449-3097))
- **Gustav Scheel** - mixing and mastering engineer ([tapetownstudio.com/gustav-scheel](https://www.tapetownstudio.com/gustav-scheel))

## License

MIT License. See [LICENSE](LICENSE). For academic or press citation metadata, see [CITATION.cff](CITATION.cff).
