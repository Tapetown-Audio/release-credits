import { sanitizeSingleLine } from "./escape.js";

export const PROJECT_FORMAT_ID = "tapetown-release-credits";
export const PROJECT_SCHEMA_VERSION = "1.0.0";

export const RELEASE_TYPES = Object.freeze([
  "Album",
  "EP",
  "Single",
  "Live Session",
]);

export const CREDIT_ROLES = Object.freeze([
  {
    id: "producer",
    label: "Producer",
    bandcampLabel: "Produced by",
    youtubeLabel: "Produced by",
    musicBrainzRel: "produced by",
    discogsRole: "Producer",
    schemaRoleName: "Producer",
  },
  {
    id: "recordingEngineer",
    label: "Recording Engineer",
    bandcampLabel: "Recorded by",
    youtubeLabel: "Recorded by",
    musicBrainzRel: "recorded by",
    discogsRole: "Recorded By",
    schemaRoleName: "Recording Engineer",
  },
  {
    id: "mixingEngineer",
    label: "Mixing Engineer",
    bandcampLabel: "Mixed by",
    youtubeLabel: "Mixed by",
    musicBrainzRel: "mixed by",
    discogsRole: "Mixed By",
    schemaRoleName: "Mixing Engineer",
  },
  {
    id: "masteringEngineer",
    label: "Mastering Engineer",
    bandcampLabel: "Mastered by",
    youtubeLabel: "Mastered by",
    musicBrainzRel: "mastered by",
    discogsRole: "Mastered By",
    schemaRoleName: "Mastering Engineer",
  },
  {
    id: "assistantEngineer",
    label: "Assistant Engineer",
    bandcampLabel: "Assistant engineer",
    youtubeLabel: "Assistant engineer",
    musicBrainzRel: "assistant engineer",
    discogsRole: "Engineer [Assistant]",
    schemaRoleName: "Assistant Engineer",
  },
  {
    id: "artwork",
    label: "Artwork / Photo",
    bandcampLabel: "Artwork / photography",
    youtubeLabel: "Artwork / photography",
    musicBrainzRel: "cover art / design",
    discogsRole: "Artwork",
    schemaRoleName: "Artwork / Photography",
  },
  {
    id: "musician",
    label: "Musician",
    bandcampLabel: "Performed by",
    youtubeLabel: "Performers",
    musicBrainzRel: "performer",
    discogsRole: "Performer",
    schemaRoleName: "Musician",
  },
]);

export const CREDIT_ROLE_MAP = Object.freeze(
  Object.fromEntries(CREDIT_ROLES.map((r) => [r.id, r]))
);

/**
 * Normalize a list of sameAs URLs from either an array or a comma/newline string.
 * @param {unknown} input
 * @returns {string[]}
 */
export function normalizeSameAs(input) {
  let raw = [];
  if (Array.isArray(input)) {
    raw = input;
  } else if (typeof input === "string") {
    raw = input.split(/[\n,]+/);
  }
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    const cleaned = sanitizeSingleLine(item);
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    out.push(cleaned);
  }
  return out;
}

/**
 * Normalize a single credit entry.
 * @param {any} credit
 * @returns {object}
 */
export function normalizeCredit(credit = {}) {
  const role = CREDIT_ROLE_MAP[credit?.role] ? credit.role : "musician";
  return {
    role,
    name: sanitizeSingleLine(credit?.name ?? ""),
    alias: sanitizeSingleLine(credit?.alias ?? ""),
    instrument: sanitizeSingleLine(credit?.instrument ?? ""),
    url: sanitizeSingleLine(credit?.url ?? ""),
    sameAs: normalizeSameAs(credit?.sameAs),
  };
}

/**
 * Normalize a single track entry (including optional per-track credit overrides).
 * @param {any} track
 * @param {number} index
 * @returns {object}
 */
export function normalizeTrack(track = {}, index = 0) {
  const overrides = Array.isArray(track?.credits)
    ? track.credits.map(normalizeCredit).filter((c) => c.name !== "")
    : [];
  const position =
    Number.isInteger(track?.position) && track.position > 0
      ? track.position
      : index + 1;

  return {
    position,
    title: sanitizeSingleLine(track?.title ?? ""),
    duration: sanitizeSingleLine(track?.duration ?? ""),
    isrc: sanitizeSingleLine(track?.isrc ?? "").toUpperCase(),
    note: sanitizeSingleLine(track?.note ?? ""),
    credits: overrides,
  };
}

/**
 * Normalize any raw release input into a complete, predictable ReleaseMetadata object.
 * @param {any} input
 * @returns {object}
 */
export function normalizeRelease(input = {}) {
  const src = input && typeof input === "object" ? input : {};
  const releaseType = RELEASE_TYPES.includes(src.releaseType)
    ? src.releaseType
    : "Album";

  const studioSrc = src.studio && typeof src.studio === "object" ? src.studio : {};
  const labelSrc = src.label && typeof src.label === "object" ? src.label : {};

  const credits = Array.isArray(src.credits)
    ? src.credits.map(normalizeCredit).filter((c) => c.name !== "")
    : [];

  const tracks = Array.isArray(src.tracks)
    ? src.tracks
        .map((t, i) => normalizeTrack(t, i))
        .filter((t) => t.title !== "" || t.isrc !== "" || t.duration !== "" || t.credits.length > 0)
        .map((t, i) => ({ ...t, position: i + 1 }))
    : [];

  return {
    artistName: sanitizeSingleLine(src.artistName ?? ""),
    artistUrl: sanitizeSingleLine(src.artistUrl ?? ""),
    artistSameAs: normalizeSameAs(src.artistSameAs),
    releaseTitle: sanitizeSingleLine(src.releaseTitle ?? ""),
    releaseType,
    releaseDate: sanitizeSingleLine(src.releaseDate ?? ""),
    releaseUrl: sanitizeSingleLine(src.releaseUrl ?? ""),
    catalogNumber: sanitizeSingleLine(src.catalogNumber ?? ""),
    upc: sanitizeSingleLine(src.upc ?? ""),
    label: {
      name: sanitizeSingleLine(labelSrc.name ?? src.labelName ?? ""),
      url: sanitizeSingleLine(labelSrc.url ?? src.labelUrl ?? ""),
    },
    studio: {
      name: sanitizeSingleLine(studioSrc.name ?? src.studioName ?? ""),
      city: sanitizeSingleLine(studioSrc.city ?? src.studioCity ?? ""),
      country: sanitizeSingleLine(studioSrc.country ?? src.studioCountry ?? ""),
      url: sanitizeSingleLine(studioSrc.url ?? src.studioUrl ?? ""),
      sameAs: normalizeSameAs(studioSrc.sameAs ?? src.studioSameAs),
    },
    credits,
    tracks,
  };
}

/**
 * Create an empty release template ready to edit.
 * @returns {object}
 */
export function createEmptyRelease() {
  return normalizeRelease({
    releaseType: "Album",
    credits: [],
    tracks: [],
  });
}

/**
 * Serialize release metadata into a portable `release-credits.json` project string.
 * @param {any} input
 * @returns {string}
 */
export function serializeProject(input) {
  const release = normalizeRelease(input);
  const payload = {
    format: PROJECT_FORMAT_ID,
    schemaVersion: PROJECT_SCHEMA_VERSION,
    release,
  };
  return JSON.stringify(payload, null, 2) + "\n";
}

/**
 * Parse a `release-credits.json` file (either wrapped project format or bare release object).
 * @param {string} jsonText
 * @returns {{ ok: boolean, release?: object, error?: string, schemaVersion?: string }}
 */
export function parseProjectJson(jsonText) {
  if (typeof jsonText !== "string" || !jsonText.trim()) {
    return { ok: false, error: "Input JSON is empty." };
  }
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    return {
      ok: false,
      error: `Invalid JSON: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, error: "Project file must contain a JSON object." };
  }

  const rawRelease =
    parsed.format === PROJECT_FORMAT_ID && parsed.release && typeof parsed.release === "object"
      ? parsed.release
      : parsed.release && typeof parsed.release === "object"
        ? parsed.release
        : parsed;

  return {
    ok: true,
    schemaVersion:
      typeof parsed.schemaVersion === "string"
        ? parsed.schemaVersion
        : PROJECT_SCHEMA_VERSION,
    release: normalizeRelease(rawRelease),
  };
}

/**
 * Fictional indie EP fixture for demos, quick-start UI, and tests.
 * Uses verified Tapetown Studio entity URLs and mathematically valid example codes.
 */
export const EXAMPLE_INDIE_EP = Object.freeze(
  normalizeRelease({
    artistName: "Paper Harbour",
    artistUrl: "https://paperharbour.bandcamp.com/",
    artistSameAs: [
      "https://paperharbour.bandcamp.com/",
    ],
    releaseTitle: "Harbour Lights (Example EP)",
    releaseType: "EP",
    releaseDate: "2026-10-16",
    releaseUrl: "https://paperharbour.bandcamp.com/album/harbour-lights",
    catalogNumber: "PH-004",
    upc: "198026410238",
    label: {
      name: "Harbour Tapes",
      url: "https://paperharbour.bandcamp.com/",
    },
    studio: {
      name: "Tapetown Studio",
      city: "Aarhus",
      country: "Denmark",
      url: "https://www.tapetownstudio.com/",
      sameAs: [
        "https://musicbrainz.org/place/3ca874cb-f20a-45b9-a1b9-62f84a5beb29",
        "https://www.wikidata.org/wiki/Q141609879",
        "https://www.discogs.com/label/1115952-Tapetown-Studio",
      ],
    },
    credits: [
      {
        role: "producer",
        name: "Rasmus Bredvig",
        url: "https://www.tapetownstudio.com/rasmus-bredvig",
        sameAs: ["https://orcid.org/0009-0009-3449-3097"],
      },
      {
        role: "recordingEngineer",
        name: "Rasmus Bredvig",
        url: "https://www.tapetownstudio.com/rasmus-bredvig",
        sameAs: ["https://orcid.org/0009-0009-3449-3097"],
      },
      {
        role: "mixingEngineer",
        name: "Rasmus Bredvig",
        url: "https://www.tapetownstudio.com/rasmus-bredvig",
        sameAs: ["https://orcid.org/0009-0009-3449-3097"],
      },
      {
        role: "masteringEngineer",
        name: "Gustav Scheel",
        url: "https://www.tapetownstudio.com/gustav-scheel",
      },
      {
        role: "assistantEngineer",
        name: "Maja Holm",
      },
      {
        role: "artwork",
        name: "Signe Krogh",
        alias: "Photography & sleeve layout",
      },
      {
        role: "musician",
        name: "Freja Lind",
        instrument: "Vocals, electric guitar",
      },
      {
        role: "musician",
        name: "Kasper Nissen",
        instrument: "Bass, backing vocals",
      },
      {
        role: "musician",
        name: "Jonas Vester",
        instrument: "Drums, percussion",
      },
    ],
    tracks: [
      {
        title: "Cold Pier",
        duration: "3:42",
        isrc: "DK-ZZ9-26-00101",
      },
      {
        title: "Sodium Lamps",
        duration: "4:15",
        isrc: "DK-ZZ9-26-00102",
      },
      {
        title: "East Wind",
        duration: "3:18",
        isrc: "DK-ZZ9-26-00103",
        note: "Guest pedal steel recorded in Aarhus",
        credits: [
          {
            role: "mixingEngineer",
            name: "Gustav Scheel",
            url: "https://www.tapetownstudio.com/gustav-scheel",
          },
          {
            role: "musician",
            name: "Lukas Dalgaard",
            instrument: "Pedal steel",
          },
        ],
      },
      {
        title: "Low Tide",
        duration: "5:04",
        isrc: "DK-ZZ9-26-00104",
      },
    ],
  })
);

/**
 * Fictional Live Session fixture demonstrating one-take live session metadata.
 */
export const EXAMPLE_LIVE_SESSION = Object.freeze(
  normalizeRelease({
    artistName: "Paper Harbour",
    artistUrl: "https://paperharbour.bandcamp.com/",
    releaseTitle: "Cold Pier (Live at Tapetown Studio)",
    releaseType: "Live Session",
    releaseDate: "2026-11-06",
    releaseUrl: "https://sessions.tapetownstudio.com/",
    upc: "5709876543219",
    label: {
      name: "Tapetown Sessions",
      url: "https://sessions.tapetownstudio.com/",
    },
    studio: {
      name: "Tapetown Studio",
      city: "Aarhus",
      country: "Denmark",
      url: "https://www.tapetownstudio.com/",
      sameAs: [
        "https://musicbrainz.org/place/3ca874cb-f20a-45b9-a1b9-62f84a5beb29",
        "https://www.wikidata.org/wiki/Q141609879",
      ],
    },
    credits: [
      {
        role: "recordingEngineer",
        name: "Rasmus Bredvig",
        url: "https://www.tapetownstudio.com/rasmus-bredvig",
        sameAs: ["https://orcid.org/0009-0009-3449-3097"],
      },
      {
        role: "mixingEngineer",
        name: "Rasmus Bredvig",
        url: "https://www.tapetownstudio.com/rasmus-bredvig",
        sameAs: ["https://orcid.org/0009-0009-3449-3097"],
      },
      {
        role: "masteringEngineer",
        name: "Gustav Scheel",
        url: "https://www.tapetownstudio.com/gustav-scheel",
      },
      {
        role: "musician",
        name: "Freja Lind",
        instrument: "Vocals, electric guitar",
      },
      {
        role: "musician",
        name: "Kasper Nissen",
        instrument: "Bass",
      },
      {
        role: "musician",
        name: "Jonas Vester",
        instrument: "Drums",
      },
    ],
    tracks: [
      {
        title: "Cold Pier (Live Session)",
        duration: "3:51",
        isrc: "DK-ZZ9-26-00201",
      },
    ],
  })
);
