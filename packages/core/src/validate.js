import { normalizeRelease } from "./schema.js";

export const PRESS_CREDIT_STUDY_URL =
  "https://www.tapetownstudio.com/post/how-music-blogs-cover-live-sessions";

const ISRC_CLEAN_REGEX = /^([A-Z]{2})([A-Z0-9]{3})(\d{2})(\d{5})$/;
const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DURATION_REGEX = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i;
const CLOCK_DURATION_REGEX = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})$/;

/**
 * Validate and normalize an ISRC (`CC-XXX-YY-NNNNN` or `CCXXXYYNNNNN`).
 * @param {string} raw
 * @returns {{ valid: boolean, empty?: boolean, formatted?: string, compact?: string, error?: string }}
 */
export function validateISRC(raw) {
  const value = String(raw ?? "").trim().toUpperCase();
  if (!value) return { valid: true, empty: true };

  // Only allow optional single hyphens in standard positions or no hyphens at all
  const hyphenatedOk = /^[A-Z]{2}-[A-Z0-9]{3}-\d{2}-\d{5}$/.test(value);
  const compact = value.replace(/-/g, "");
  const match = ISRC_CLEAN_REGEX.exec(compact);

  if (!match || (value.includes("-") && !hyphenatedOk)) {
    return {
      valid: false,
      error: `Invalid ISRC "${value}". Expected CC-XXX-YY-NNNNN (2-letter country, 3-char registrant, 2-digit year, 5-digit designation).`,
    };
  }

  const formatted = `${match[1]}-${match[2]}-${match[3]}-${match[4]}`;
  return {
    valid: true,
    empty: false,
    formatted,
    compact,
  };
}

/**
 * Compute GS1 Modulo-10 check digit for UPC-A (11 payload digits) or EAN-13 (12 payload digits).
 * @param {string} payloadDigits
 * @returns {number}
 */
export function computeGs1CheckDigit(payloadDigits) {
  let sum = 0;
  for (let i = payloadDigits.length - 1, posFromRight = 0; i >= 0; i--, posFromRight++) {
    const digit = Number(payloadDigits[i]);
    const weight = posFromRight % 2 === 0 ? 3 : 1;
    sum += digit * weight;
  }
  return (10 - (sum % 10)) % 10;
}

/**
 * Validate a 12-digit UPC-A or 13-digit EAN-13 barcode including GS1 check digit.
 * @param {string} raw
 * @returns {{ valid: boolean, empty?: boolean, digits?: string, type?: "UPC-A" | "EAN-13", expectedCheckDigit?: number, error?: string }}
 */
export function validateUPC(raw) {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return { valid: true, empty: true };

  if (!/^[\d\s-]+$/.test(trimmed)) {
    return {
      valid: false,
      error: `Invalid UPC/EAN "${trimmed}". Use digits only (12 digits for UPC-A or 13 digits for EAN-13).`,
    };
  }

  const digits = trimmed.replace(/[\s-]+/g, "");
  if (digits.length !== 12 && digits.length !== 13) {
    return {
      valid: false,
      error: `Invalid UPC/EAN length (${digits.length} digits). Expected 12 digits (UPC-A) or 13 digits (EAN-13).`,
    };
  }

  const payload = digits.slice(0, -1);
  const actualCheck = Number(digits[digits.length - 1]);
  const expectedCheck = computeGs1CheckDigit(payload);

  if (actualCheck !== expectedCheck) {
    return {
      valid: false,
      digits,
      type: digits.length === 12 ? "UPC-A" : "EAN-13",
      expectedCheckDigit: expectedCheck,
      error: `Invalid ${digits.length === 12 ? "UPC-A" : "EAN-13"} check digit for "${digits}". Expected final digit ${expectedCheck}, got ${actualCheck}.`,
    };
  }

  return {
    valid: true,
    empty: false,
    digits,
    type: digits.length === 12 ? "UPC-A" : "EAN-13",
    expectedCheckDigit: expectedCheck,
  };
}

/**
 * Validate a calendar date in strict `YYYY-MM-DD` format.
 * @param {string} raw
 * @returns {{ valid: boolean, empty?: boolean, value?: string, error?: string }}
 */
export function validateDate(raw) {
  const value = String(raw ?? "").trim();
  if (!value) return { valid: true, empty: true };

  const match = ISO_DATE_REGEX.exec(value);
  if (!match) {
    return {
      valid: false,
      error: `Invalid release date "${value}". Use strict YYYY-MM-DD format (for example, 2026-10-16).`,
    };
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return {
      valid: false,
      error: `Invalid calendar date "${value}".`,
    };
  }

  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    return {
      valid: false,
      error: `Invalid calendar date "${value}" (day does not exist in that month).`,
    };
  }

  return { valid: true, empty: false, value };
}

/**
 * Validate a web URL (only http:// and https:// schemes are permitted).
 * @param {string} raw
 * @returns {{ valid: boolean, empty?: boolean, href?: string, error?: string }}
 */
export function validateUrl(raw) {
  const value = String(raw ?? "").trim();
  if (!value) return { valid: true, empty: true };

  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return {
      valid: false,
      error: `Invalid URL "${value}". Include https:// (for example, https://example.com/).`,
    };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return {
      valid: false,
      error: `Unsafe URL scheme "${parsed.protocol}" in "${value}". Only https:// and http:// URLs are allowed.`,
    };
  }

  if (!parsed.hostname || !parsed.hostname.includes(".")) {
    return {
      valid: false,
      error: `URL "${value}" must include a valid domain name.`,
    };
  }

  return { valid: true, empty: false, href: parsed.toString() };
}

/**
 * Parse and validate track duration (`M:SS`, `H:MM:SS`, or ISO 8601 `PT3M42S`).
 * @param {string} raw
 * @returns {{ valid: boolean, empty?: boolean, seconds?: number, display?: string, iso8601?: string, error?: string }}
 */
export function parseDuration(raw) {
  const value = String(raw ?? "").trim();
  if (!value) return { valid: true, empty: true };

  let hours = 0;
  let minutes = 0;
  let seconds = 0;

  const clock = CLOCK_DURATION_REGEX.exec(value);
  if (clock) {
    hours = clock[1] ? Number(clock[1]) : 0;
    minutes = Number(clock[2]);
    seconds = Number(clock[3]);
    if (seconds >= 60 || (clock[1] && minutes >= 60)) {
      return {
        valid: false,
        error: `Invalid duration "${value}". Seconds (and minutes when hours are given) must be below 60.`,
      };
    }
  } else {
    const iso = ISO_DURATION_REGEX.exec(value);
    if (iso && (iso[1] || iso[2] || iso[3])) {
      hours = iso[1] ? Number(iso[1]) : 0;
      minutes = iso[2] ? Number(iso[2]) : 0;
      seconds = iso[3] ? Number(iso[3]) : 0;
    } else {
      return {
        valid: false,
        error: `Invalid duration "${value}". Use M:SS, H:MM:SS, or ISO 8601 (for example, 3:42 or PT3M42S).`,
      };
    }
  }

  const totalSeconds = hours * 3600 + minutes * 60 + seconds;
  if (totalSeconds <= 0) {
    return {
      valid: false,
      error: `Duration "${value}" must be greater than 0 seconds.`,
    };
  }

  const normHours = Math.floor(totalSeconds / 3600);
  const normMins = Math.floor((totalSeconds % 3600) / 60);
  const normSecs = totalSeconds % 60;

  const display =
    normHours > 0
      ? `${normHours}:${String(normMins).padStart(2, "0")}:${String(normSecs).padStart(2, "0")}`
      : `${normMins}:${String(normSecs).padStart(2, "0")}`;

  let iso8601 = "PT";
  if (normHours > 0) iso8601 += `${normHours}H`;
  if (normMins > 0) iso8601 += `${normMins}M`;
  if (normSecs > 0 || (normHours === 0 && normMins === 0)) iso8601 += `${normSecs}S`;

  return {
    valid: true,
    empty: false,
    seconds: totalSeconds,
    display,
    iso8601,
  };
}

/**
 * Identify a known authority registry from a sameAs URL.
 * @param {string} url
 * @returns {string}
 */
export function identifySameAsRegistry(url) {
  const lower = String(url ?? "").toLowerCase();
  if (lower.includes("musicbrainz.org/")) return "MusicBrainz";
  if (lower.includes("wikidata.org/")) return "Wikidata";
  if (lower.includes("orcid.org/")) return "ORCID";
  if (lower.includes("isni.org/")) return "ISNI";
  if (lower.includes("discogs.com/")) return "Discogs";
  if (lower.includes("allmusic.com/")) return "AllMusic";
  if (lower.includes("bandcamp.com")) return "Bandcamp";
  if (lower.includes("open.spotify.com/")) return "Spotify";
  if (lower.includes("music.apple.com/")) return "Apple Music";
  return "Web link";
}

/**
 * Validate a full ReleaseMetadata object and return structured errors and warnings.
 * @param {any} input
 * @returns {{
 *   valid: boolean,
 *   status: "pass" | "warn" | "fail",
 *   errors: Array<{ code: string, field: string, message: string, fix?: string }>,
 *   warnings: Array<{ code: string, field: string, message: string, fix?: string, referenceUrl?: string }>,
 *   stats: { trackCount: number, creditCount: number, isrcCount: number, totalDurationSeconds: number }
 * }}
 */
export function validateRelease(input) {
  const release = normalizeRelease(input);
  const errors = [];
  const warnings = [];

  if (!release.artistName) {
    errors.push({
      code: "MISSING_ARTIST_NAME",
      field: "artistName",
      message: "Artist name is required.",
      fix: "Enter the primary artist or band name.",
    });
  }

  if (!release.releaseTitle) {
    errors.push({
      code: "MISSING_RELEASE_TITLE",
      field: "releaseTitle",
      message: "Release title is required.",
      fix: "Enter the album, EP, single, or live session title.",
    });
  }

  // URLs at release/label/studio level
  const urlFields = [
    ["artistUrl", release.artistUrl, "Artist URL"],
    ["releaseUrl", release.releaseUrl, "Release URL"],
    ["label.url", release.label.url, "Label URL"],
    ["studio.url", release.studio.url, "Studio URL"],
  ];

  for (const [field, val, label] of urlFields) {
    const check = validateUrl(val);
    if (!check.valid) {
      errors.push({
        code: "INVALID_URL",
        field,
        message: `${label}: ${check.error}`,
        fix: "Use a full https:// URL or leave the field blank.",
      });
    }
  }

  for (const [idx, u] of release.artistSameAs.entries()) {
    const check = validateUrl(u);
    if (!check.valid) {
      errors.push({
        code: "INVALID_SAME_AS_URL",
        field: `artistSameAs[${idx}]`,
        message: `Artist sameAs link: ${check.error}`,
        fix: "Use full https:// URLs for MusicBrainz, Wikidata, Discogs, or Bandcamp profiles.",
      });
    }
  }

  for (const [idx, u] of release.studio.sameAs.entries()) {
    const check = validateUrl(u);
    if (!check.valid) {
      errors.push({
        code: "INVALID_SAME_AS_URL",
        field: `studio.sameAs[${idx}]`,
        message: `Studio sameAs link: ${check.error}`,
        fix: "Use full https:// URLs for studio registry entries.",
      });
    }
  }

  // Release date
  const dateCheck = validateDate(release.releaseDate);
  if (!dateCheck.valid) {
    errors.push({
      code: "INVALID_DATE",
      field: "releaseDate",
      message: dateCheck.error,
      fix: "Enter a valid calendar date as YYYY-MM-DD.",
    });
  } else if (dateCheck.empty) {
    warnings.push({
      code: "MISSING_RELEASE_DATE",
      field: "releaseDate",
      message: "Release date is blank.",
      fix: "Add a YYYY-MM-DD release date so JSON-LD datePublished and press sheets stay complete.",
    });
  }

  // UPC / EAN
  const upcCheck = validateUPC(release.upc);
  if (!upcCheck.valid) {
    errors.push({
      code: "INVALID_UPC",
      field: "upc",
      message: upcCheck.error,
      fix: "Check the 12-digit UPC-A or 13-digit EAN-13 barcode from your distributor.",
    });
  }

  // Credits validation + role coverage
  const rolesPresent = new Set();
  const validateCreditList = (list, prefix) => {
    list.forEach((credit, i) => {
      rolesPresent.add(credit.role);
      const urlCheck = validateUrl(credit.url);
      if (!urlCheck.valid) {
        errors.push({
          code: "INVALID_URL",
          field: `${prefix}[${i}].url`,
          message: `Credit "${credit.name}": ${urlCheck.error}`,
          fix: "Use a full https:// URL or leave blank.",
        });
      }
      credit.sameAs.forEach((sUrl, sIdx) => {
        const sCheck = validateUrl(sUrl);
        if (!sCheck.valid) {
          errors.push({
            code: "INVALID_SAME_AS_URL",
            field: `${prefix}[${i}].sameAs[${sIdx}]`,
            message: `Credit "${credit.name}" sameAs: ${sCheck.error}`,
            fix: "Use full https:// URLs for MusicBrainz, Wikidata, ORCID, or ISNI.",
          });
        }
      });
    });
  };

  validateCreditList(release.credits, "credits");

  // Track validation
  const seenIsrcs = new Map();
  let isrcCount = 0;
  let totalDurationSeconds = 0;

  release.tracks.forEach((track, i) => {
    const label = track.title ? `Track ${i + 1} ("${track.title}")` : `Track ${i + 1}`;
    if (!track.title) {
      errors.push({
        code: "MISSING_TRACK_TITLE",
        field: `tracks[${i}].title`,
        message: `${label} is missing a title.`,
        fix: "Enter a title for every track row or remove empty rows.",
      });
    }

    const isrcCheck = validateISRC(track.isrc);
    if (!isrcCheck.valid) {
      errors.push({
        code: "INVALID_ISRC",
        field: `tracks[${i}].isrc`,
        message: `${label}: ${isrcCheck.error}`,
        fix: "Format as CC-XXX-YY-NNNNN (for example, DK-ZZ9-26-00101).",
      });
    } else if (!isrcCheck.empty && isrcCheck.compact) {
      isrcCount += 1;
      if (seenIsrcs.has(isrcCheck.compact)) {
        errors.push({
          code: "DUPLICATE_ISRC",
          field: `tracks[${i}].isrc`,
          message: `Duplicate ISRC ${isrcCheck.formatted} on ${label} (already used on Track ${seenIsrcs.get(isrcCheck.compact)}).`,
          fix: "Every distinct recording must have its own unique ISRC.",
        });
      } else {
        seenIsrcs.set(isrcCheck.compact, i + 1);
      }
    }

    const durCheck = parseDuration(track.duration);
    if (!durCheck.valid) {
      errors.push({
        code: "INVALID_DURATION",
        field: `tracks[${i}].duration`,
        message: `${label}: ${durCheck.error}`,
        fix: "Enter track length as M:SS (for example, 3:42).",
      });
    } else if (!durCheck.empty && durCheck.seconds) {
      totalDurationSeconds += durCheck.seconds;
    }

    validateCreditList(track.credits, `tracks[${i}].credits`);
  });

  // Missing audio engineer warnings (linked to Tapetown's empirical ~3% live-session press study)
  const missingEngineers = [];
  if (!rolesPresent.has("recordingEngineer")) missingEngineers.push("Recording Engineer");
  if (!rolesPresent.has("mixingEngineer")) missingEngineers.push("Mixing Engineer");
  if (!rolesPresent.has("masteringEngineer")) missingEngineers.push("Mastering Engineer");

  if (missingEngineers.length > 0) {
    warnings.push({
      code: "MISSING_ENGINEER_CREDITS",
      field: "credits",
      message: `Missing engineering role(s): ${missingEngineers.join(", ")}.`,
      fix: `Add who recorded, mixed, and mastered the release. In Tapetown Studio's audit of 328 independent music press articles, only 3% of live-session articles (8 of 214) and 21% of record articles (22 of 103) named an engineer (${PRESS_CREDIT_STUDY_URL}). Putting engineer names in Bandcamp, YouTube, distributor credits, and press sheets keeps them attached when blogs and databases copy your release info.`,
      referenceUrl: PRESS_CREDIT_STUDY_URL,
    });
  }

  if (!release.studio.name) {
    warnings.push({
      code: "MISSING_STUDIO",
      field: "studio.name",
      message: "Recording or mixing studio name is blank.",
      fix: "Add the studio name, city, and website so MusicBrainz ('recorded at'), Bandcamp, and Schema.org locationCreated stay accurate.",
    });
  }

  if (release.tracks.length > 0 && isrcCount < release.tracks.length) {
    warnings.push({
      code: "MISSING_TRACK_ISRC",
      field: "tracks",
      message: `${release.tracks.length - isrcCount} of ${release.tracks.length} track(s) have no ISRC.`,
      fix: "Add distributor-assigned ISRCs once generated so MusicBrainz and Schema.org MusicRecording.isrcCode match streaming services.",
    });
  }

  const status = errors.length > 0 ? "fail" : warnings.length > 0 ? "warn" : "pass";

  return {
    valid: errors.length === 0,
    status,
    errors,
    warnings,
    stats: {
      trackCount: release.tracks.length,
      creditCount: release.credits.length,
      isrcCount,
      totalDurationSeconds,
    },
  };
}
