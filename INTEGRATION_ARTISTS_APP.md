# Integrating `@tapetown-audio/release-credits` into `artists.tapetownstudio.com` ("I studiet")

`@tapetown-audio/release-credits` is a pure, zero-dependency ES module with full TypeScript declarations (`src/index.d.ts`). Adding it to the project wrap-up screen in `artists.tapetownstudio.com` lets every Tapetown client leave a finished mixing or mastering project with pre-filled, verified release credits for Bandcamp, YouTube, DistroKid/TuneCore/CD Baby/Amuse, press one-sheets, MusicBrainz/Discogs, and their own website's Schema.org `MusicAlbum` JSON-LD.

---

## 1. Install / Import Options

Pick whichever fits the `artists.tapetownstudio.com` repository setup:

### Option A: Copy `packages/core/src/` directly into your app
Copy `packages/core/src/` into `src/lib/release-credits/` and import directly:

```ts
import {
  generateAllOutputs,
  serializeProject,
  type ReleaseMetadataInput,
} from "@/lib/release-credits/index.js";
```

### Option B: npm package or local workspace dependency
```json
{
  "dependencies": {
    "@tapetown-audio/release-credits": "^1.0.0"
  }
}
```
Or during local development:
```json
{
  "dependencies": {
    "@tapetown-audio/release-credits": "file:../release-credits/packages/core"
  }
}
```

---

## 2. Canonical Tapetown Studio Presets (Zero Drift)

Pre-populate the studio and engineer entities directly from Tapetown's verified URLs and identifiers so clients never have to look up links or guess spelling:

```ts
import type { CreditEntryInput, ReleaseMetadataInput } from "@tapetown-audio/release-credits";

export const TAPETOWN_STUDIO_PRESET: ReleaseMetadataInput["studio"] = {
  name: "Tapetown Studio",
  city: "Aarhus",
  country: "Denmark",
  url: "https://www.tapetownstudio.com/",
  sameAs: [
    "https://musicbrainz.org/place/3ca874cb-f20a-45b9-a1b9-62f84a5beb29",
    "https://www.wikidata.org/wiki/Q141609879",
    "https://www.discogs.com/label/1115952-Tapetown-Studio",
  ],
};

export const TAPETOWN_ENGINEER_PRESETS: Record<string, Omit<CreditEntryInput, "role">> = {
  rasmus: {
    name: "Rasmus Bredvig",
    url: "https://www.tapetownstudio.com/rasmus-bredvig",
    sameAs: ["https://orcid.org/0009-0009-3449-3097"],
  },
  gustav: {
    name: "Gustav Scheel",
    url: "https://www.tapetownstudio.com/gustav-scheel",
  },
  emil: {
    name: "Emil Thomsen",
    alias: "ET Mastering",
  },
};
```

*(Rule check: keep Rasmus on producer, recordingEngineer, and mixingEngineer roles; mastering is handled in-house by Gustav Scheel, and with Emil Thomsen at ET Mastering.)*

---

## 3. Wrap-Up Screen Helper (Pre-Filling from a Finished Project)

When a project moves to **Delivered / Approved** in `artists.tapetownstudio.com`, map the project record directly into `generateAllOutputs()`:

```ts
import {
  generateAllOutputs,
  serializeProject,
  type ReleaseMetadataInput,
} from "@tapetown-audio/release-credits";

export function buildWrapUpCreditsPack(project: {
  artistName: string;
  artistUrl?: string;
  releaseTitle: string;
  releaseType: "Album" | "EP" | "Single" | "Live Session";
  releaseDate?: string;
  upc?: string;
  mixedBy?: "rasmus" | "gustav";
  recordedAtTapetown?: boolean;
  masteredBy?: "gustav" | "emil";
  tracks: Array<{ title: string; duration?: string; isrc?: string }>;
}) {
  const credits: NonNullable<ReleaseMetadataInput["credits"]> = [];

  if (project.recordedAtTapetown) {
    credits.push({
      role: "recordingEngineer",
      ...(project.mixedBy === "gustav"
        ? TAPETOWN_ENGINEER_PRESETS.gustav
        : TAPETOWN_ENGINEER_PRESETS.rasmus),
    });
  }

  if (project.mixedBy) {
    credits.push({
      role: "mixingEngineer",
      ...TAPETOWN_ENGINEER_PRESETS[project.mixedBy],
    });
  }

  if (project.masteredBy) {
    credits.push({
      role: "masteringEngineer",
      ...TAPETOWN_ENGINEER_PRESETS[project.masteredBy],
    });
  }

  const input: ReleaseMetadataInput = {
    artistName: project.artistName,
    artistUrl: project.artistUrl,
    releaseTitle: project.releaseTitle,
    releaseType: project.releaseType,
    releaseDate: project.releaseDate,
    upc: project.upc,
    studio: TAPETOWN_STUDIO_PRESET,
    credits,
    tracks: project.tracks,
  };

  const result = generateAllOutputs(input);
  const projectJson = serializeProject(input);

  return {
    ...result,
    // Offer this as a 1-click download so the band can reopen it later at
    // https://credits.tapetownstudio.com/ when ISRCs or UPCs arrive from their distributor.
    projectJson,
  };
}
```

---

## 4. Recommended UX in the Client Delivery Tab

1. Show three quick copy buttons directly on the final delivery card:
   - **Copy Bandcamp credits** (`outputs.bandcamp`)
   - **Copy YouTube / Press credits** (`outputs.youtube` / `outputs.press`)
   - **Download `release-credits.json`** (`projectJson`) with a link to `https://credits.tapetownstudio.com/` so the artist can add ISRCs, UPC, artwork, and musicians later without retyping studio or engineer details.
2. Render `buildDistributorMatrix(input)` if you want a clean visual table of DistroKid, TuneCore, CD Baby, and Amuse role fields alongside Apple Music, Tidal, and Spotify badges.
3. All formatting and validation run client-side; zero extra backend endpoints or database migrations are required.
