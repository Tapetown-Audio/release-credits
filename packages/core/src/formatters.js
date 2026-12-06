import {
  CREDIT_ROLES,
  CREDIT_ROLE_MAP,
  normalizeRelease,
} from "./schema.js";
import {
  identifySameAsRegistry,
  parseDuration,
  validateDate,
  validateISRC,
  validateRelease,
  validateUPC,
  validateUrl,
} from "./validate.js";
import { safeJsonLdStringify } from "./escape.js";

/**
 * Format a studio display string such as "Tapetown Studio (Aarhus, Denmark)".
 * @param {object} studio
 * @returns {string}
 */
function formatStudioDisplay(studio) {
  if (!studio || !studio.name) return "";
  const loc = [studio.city, studio.country].filter(Boolean).join(", ");
  return loc ? `${studio.name}, ${loc}` : studio.name;
}

/**
 * Format a single credit name with optional alias or instrument.
 * @param {object} credit
 * @returns {string}
 */
function formatCreditPerson(credit) {
  const details = [credit.instrument, credit.alias].filter(Boolean).join("; ");
  return details ? `${credit.name} (${details})` : credit.name;
}

/**
 * Format a credit person with clickable URL when present and valid.
 * @param {object} credit
 * @returns {string}
 */
function formatCreditPersonWithUrl(credit) {
  const base = formatCreditPerson(credit);
  const urlCheck = validateUrl(credit.url);
  if (urlCheck.valid && !urlCheck.empty && urlCheck.href) {
    return `${base} - ${urlCheck.href}`;
  }
  return base;
}

/**
 * Group credits by role id preserving role order.
 * @param {Array<object>} credits
 * @returns {Map<string, Array<object>>}
 */
function groupCreditsByRole(credits) {
  const map = new Map();
  for (const role of CREDIT_ROLES) {
    map.set(role.id, []);
  }
  for (const credit of credits) {
    const bucket = map.get(credit.role);
    if (bucket) bucket.push(credit);
  }
  return map;
}

/**
 * Format total seconds as M:SS or H:MM:SS.
 * @param {number} totalSeconds
 * @returns {string}
 */
function formatTotalDuration(totalSeconds) {
  if (!totalSeconds || totalSeconds <= 0) return "";
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${m}:${String(s).padStart(2, "0")}`;
}

/**
 * Normalize an ISRC string for display if valid, otherwise return raw.
 * @param {string} isrc
 * @returns {string}
 */
function displayIsrc(isrc) {
  const check = validateISRC(isrc);
  if (check.valid && !check.empty && check.formatted) return check.formatted;
  return isrc || "";
}

/**
 * 1. Bandcamp album & track credits block.
 * @param {any} input
 * @returns {string}
 */
export function formatBandcamp(input) {
  const r = normalizeRelease(input);
  const grouped = groupCreditsByRole(r.credits);
  const lines = [];

  if (r.releaseTitle || r.artistName) {
    const heading = [r.artistName, r.releaseTitle].filter(Boolean).join(" - ");
    lines.push(`${heading} (${r.releaseType})`);
    lines.push("");
  }

  const studioText = formatStudioDisplay(r.studio);

  // Core production & engineering roles
  const coreOrder = [
    "producer",
    "recordingEngineer",
    "mixingEngineer",
    "masteringEngineer",
    "assistantEngineer",
    "artwork",
  ];

  for (const roleId of coreOrder) {
    const list = grouped.get(roleId) || [];
    if (list.length === 0) continue;
    const roleDef = CREDIT_ROLE_MAP[roleId];
    const names = list.map(formatCreditPerson).join(", ");
    if (
      (roleId === "recordingEngineer" || roleId === "mixingEngineer") &&
      studioText &&
      !lines.some((l) => l.includes(studioText)) &&
      roleId === "recordingEngineer"
    ) {
      lines.push(`${roleDef.bandcampLabel} ${names} at ${studioText}`);
    } else {
      lines.push(`${roleDef.bandcampLabel} ${names}`);
    }
  }

  if (studioText && !lines.some((l) => l.includes(studioText))) {
    lines.push(`Recorded at ${studioText}`);
  }

  const musicians = grouped.get("musician") || [];
  if (musicians.length > 0) {
    lines.push("");
    lines.push("Performers:");
    for (const m of musicians) {
      lines.push(`- ${formatCreditPerson(m)}`);
    }
  }

  // Release details
  const metaLines = [];
  if (r.label.name) metaLines.push(`Label: ${r.label.name}`);
  if (r.catalogNumber) metaLines.push(`Catalog number: ${r.catalogNumber}`);
  if (r.releaseDate) metaLines.push(`Released: ${r.releaseDate}`);
  const upcCheck = validateUPC(r.upc);
  if (upcCheck.valid && !upcCheck.empty && upcCheck.digits) {
    metaLines.push(`${upcCheck.type}: ${upcCheck.digits}`);
  }
  if (r.studio.url && validateUrl(r.studio.url).valid) {
    metaLines.push(`Studio: ${r.studio.url}`);
  }

  if (metaLines.length > 0) {
    lines.push("");
    lines.push(...metaLines);
  }

  // Track-level credits & ISRCs
  const hasTrackDetails = r.tracks.some(
    (t) => t.credits.length > 0 || t.isrc || t.note || t.duration
  );
  if (r.tracks.length > 0 && hasTrackDetails) {
    lines.push("");
    lines.push("Track credits:");
    for (const track of r.tracks) {
      const dur = parseDuration(track.duration);
      const parts = [`${track.position}. ${track.title || "Untitled"}`];
      if (dur.valid && !dur.empty && dur.display) parts.push(`(${dur.display})`);
      if (track.isrc) parts.push(`[ISRC: ${displayIsrc(track.isrc)}]`);
      lines.push(parts.join(" "));

      for (const tc of track.credits) {
        const roleDef = CREDIT_ROLE_MAP[tc.role];
        lines.push(`   ${roleDef.bandcampLabel} ${formatCreditPerson(tc)}`);
      }
      if (track.note) {
        lines.push(`   Note: ${track.note}`);
      }
    }
  }

  return lines.join("\n").trim();
}

/**
 * 2. YouTube video description credits block (with clickable URLs).
 * @param {any} input
 * @returns {string}
 */
export function formatYouTube(input) {
  const r = normalizeRelease(input);
  const grouped = groupCreditsByRole(r.credits);
  const lines = [];

  const titleLine = [r.artistName, r.releaseTitle].filter(Boolean).join(" - ");
  if (titleLine) {
    lines.push(
      r.releaseType === "Live Session" &&
        !titleLine.toLowerCase().includes("live")
        ? `${titleLine} (Live Session)`
        : titleLine
    );
  }

  const artistUrl = validateUrl(r.artistUrl);
  const releaseUrl = validateUrl(r.releaseUrl);
  if (releaseUrl.valid && !releaseUrl.empty) {
    lines.push(`Listen / buy: ${releaseUrl.href}`);
  }
  if (artistUrl.valid && !artistUrl.empty && artistUrl.href !== releaseUrl.href) {
    lines.push(`Artist: ${artistUrl.href}`);
  }

  lines.push("");
  lines.push("CREDITS");

  const roleOrder = [
    "producer",
    "recordingEngineer",
    "mixingEngineer",
    "masteringEngineer",
    "assistantEngineer",
    "artwork",
  ];

  for (const roleId of roleOrder) {
    const list = grouped.get(roleId) || [];
    if (list.length === 0) continue;
    const roleDef = CREDIT_ROLE_MAP[roleId];
    if (list.length === 1) {
      lines.push(`${roleDef.youtubeLabel}: ${formatCreditPersonWithUrl(list[0])}`);
    } else {
      lines.push(`${roleDef.youtubeLabel}:`);
      for (const item of list) {
        lines.push(`- ${formatCreditPersonWithUrl(item)}`);
      }
    }
  }

  const studioText = formatStudioDisplay(r.studio);
  if (studioText) {
    const studioUrl = validateUrl(r.studio.url);
    lines.push(
      studioUrl.valid && !studioUrl.empty
        ? `Studio: ${studioText} - ${studioUrl.href}`
        : `Studio: ${studioText}`
    );
  }

  const musicians = grouped.get("musician") || [];
  if (musicians.length > 0) {
    lines.push("");
    lines.push("PERFORMERS");
    for (const m of musicians) {
      lines.push(`- ${formatCreditPersonWithUrl(m)}`);
    }
  }

  if (r.tracks.length > 0) {
    lines.push("");
    lines.push(r.tracks.length === 1 ? "TRACK" : "TRACKLIST");
    for (const track of r.tracks) {
      const dur = parseDuration(track.duration);
      const parts = [`${track.position}. ${track.title || "Untitled"}`];
      if (dur.valid && !dur.empty && dur.display) parts.push(`(${dur.display})`);
      if (track.isrc) parts.push(`[ISRC ${displayIsrc(track.isrc)}]`);
      lines.push(parts.join(" "));
      for (const tc of track.credits) {
        const roleDef = CREDIT_ROLE_MAP[tc.role];
        lines.push(`   ${roleDef.youtubeLabel}: ${formatCreditPersonWithUrl(tc)}`);
      }
    }
  }

  const footer = [];
  if (r.label.name) {
    const lUrl = validateUrl(r.label.url);
    footer.push(
      lUrl.valid && !lUrl.empty
        ? `Label: ${r.label.name} - ${lUrl.href}`
        : `Label: ${r.label.name}`
    );
  }
  if (r.releaseDate) footer.push(`Release date: ${r.releaseDate}`);
  const upcCheck = validateUPC(r.upc);
  if (upcCheck.valid && !upcCheck.empty) {
    footer.push(`${upcCheck.type}: ${upcCheck.digits}`);
  }

  if (footer.length > 0) {
    lines.push("");
    lines.push(...footer);
  }

  return lines.join("\n").trim();
}

/**
 * Structured distributor role mapping & DSP visibility matrix.
 * @param {any} input
 * @returns {object}
 */
export function buildDistributorMatrix(input) {
  const r = normalizeRelease(input);
  const grouped = groupCreditsByRole(r.credits);

  const roles = [
    {
      roleId: "producer",
      label: "Producer",
      names: (grouped.get("producer") || []).map((c) => c.name),
      distrokid: "Credits page -> Producer -> Producer",
      tunecore: "Track Contributors -> Production -> Producer",
      cdbaby: "Track Credits -> Producer",
      amuse: "Contributors -> Producer",
      dsps: {
        appleMusic: true,
        tidal: true,
        spotify: true,
      },
    },
    {
      roleId: "recordingEngineer",
      label: "Recording Engineer",
      names: (grouped.get("recordingEngineer") || []).map((c) => c.name),
      distrokid: "Credits page -> Production & Engineering -> Recording Engineer",
      tunecore: "Track Contributors -> Production -> Engineer / Recording Engineer",
      cdbaby: "Track Credits -> Engineer",
      amuse: "Contributors -> Recording Engineer (Boost / Pro)",
      dsps: {
        appleMusic: true,
        tidal: true,
        spotify: false,
      },
    },
    {
      roleId: "mixingEngineer",
      label: "Mixing Engineer",
      names: (grouped.get("mixingEngineer") || []).map((c) => c.name),
      distrokid: "Credits page -> Production & Engineering -> Mixing Engineer",
      tunecore: "Track Contributors -> Production -> Mixer",
      cdbaby: "Track Credits -> Mixing",
      amuse: "Contributors -> Mixing Engineer (Boost / Pro)",
      dsps: {
        appleMusic: true,
        tidal: true,
        spotify: false,
      },
    },
    {
      roleId: "masteringEngineer",
      label: "Mastering Engineer",
      names: (grouped.get("masteringEngineer") || []).map((c) => c.name),
      distrokid: "Credits page -> Production & Engineering -> Mastering Engineer",
      tunecore: "Track Contributors -> Production -> Mastering Engineer",
      cdbaby: "Track Credits -> Mastering",
      amuse: "Contributors -> Mastering Engineer (Boost / Pro)",
      dsps: {
        appleMusic: true,
        tidal: true,
        spotify: false,
      },
    },
    {
      roleId: "assistantEngineer",
      label: "Assistant Engineer",
      names: (grouped.get("assistantEngineer") || []).map((c) => c.name),
      distrokid: "Credits page -> Production & Engineering -> Assistant Engineer",
      tunecore: "Track Contributors -> Production -> Assistant Engineer",
      cdbaby: "Track Credits -> Engineer (note role if supported)",
      amuse: "Contributors -> Studio Personnel / Engineer (Boost / Pro)",
      dsps: {
        appleMusic: true,
        tidal: true,
        spotify: false,
      },
    },
    {
      roleId: "musician",
      label: "Musician / Performer",
      names: (grouped.get("musician") || []).map(formatCreditPerson),
      distrokid: "Credits page -> Performers -> Instrument / Vocals",
      tunecore: "Track Contributors -> Performers -> Instrument / Vocals",
      cdbaby: "Track Credits -> Performer / Instrument",
      amuse: "Contributors -> Performer / Instrument",
      dsps: {
        appleMusic: true,
        tidal: true,
        spotify: true,
      },
    },
  ];

  return {
    releaseTitle: r.releaseTitle,
    artistName: r.artistName,
    upc: r.upc,
    releaseDate: r.releaseDate,
    labelName: r.label.name,
    studioName: formatStudioDisplay(r.studio),
    roles,
    tracks: r.tracks,
  };
}

/**
 * 3. Distributor credits checklist tailored for DistroKid, TuneCore, CD Baby, and Amuse.
 * @param {any} input
 * @returns {string}
 */
export function formatDistributorChecklist(input) {
  const r = normalizeRelease(input);
  const matrix = buildDistributorMatrix(r);
  const lines = [];

  lines.push(
    `DISTRIBUTOR CREDITS CHECKLIST: ${[r.artistName, r.releaseTitle].filter(Boolean).join(" - ") || "Untitled Release"}`
  );
  lines.push("");

  lines.push("RELEASE IDENTIFIERS");
  lines.push(`- Release type: ${r.releaseType}`);
  lines.push(`- Release date: ${r.releaseDate || "(add YYYY-MM-DD)"}`);
  lines.push(`- Record label: ${r.label.name || "(independent / artist name)"}`);
  const upcCheck = validateUPC(r.upc);
  lines.push(
    `- Barcode (${upcCheck.type || "UPC/EAN"}): ${upcCheck.valid && !upcCheck.empty ? upcCheck.digits : r.upc || "(assigned by distributor if blank)"}`
  );
  if (r.studio.name) {
    lines.push(`- Studio (for liner notes & Apple Music / Tidal): ${formatStudioDisplay(r.studio)}`);
  }

  lines.push("");
  lines.push("DSP CREDIT DISPLAY GUIDE");
  lines.push("- Apple Music (View Credits): displays Producer, Recording, Mixing, Mastering, Assistant Engineer, and Performers.");
  lines.push("- Tidal (Credits): displays Producer, Recording, Mixing, Mastering, Assistant Engineer, and Performers.");
  lines.push("- Spotify (Show Credits): displays Performed by, Written by, and Produced by; does not consistently surface Mixing or Mastering Engineer fields from DDEX.");
  lines.push("- Recommendation: enter all engineering roles anyway so Apple Music, Tidal, and future DSP updates receive full DDEX metadata.");

  const populatedRoles = matrix.roles.filter((row) => row.names.length > 0);
  const missingRoles = matrix.roles.filter(
    (row) =>
      row.names.length === 0 &&
      ["recordingEngineer", "mixingEngineer", "masteringEngineer"].includes(row.roleId)
  );

  lines.push("");
  lines.push("1. DISTROKID (Upload track first, then open Menu -> Credits)");
  lines.push("   Note: DistroKid hides engineering credits inside the post-upload Credits dashboard. Apply album-wide roles to all tracks, then edit track overrides.");
  for (const row of populatedRoles) {
    lines.push(`   [ ] ${row.distrokid}: ${row.names.join(", ")}`);
  }
  if (populatedRoles.length === 0) {
    lines.push("   [ ] Add Producer, Recording Engineer, Mixing Engineer, and Mastering Engineer credits first.");
  }

  lines.push("");
  lines.push("2. TUNECORE (Release Builder -> Track -> Contributors)");
  for (const row of populatedRoles) {
    lines.push(`   [ ] ${row.tunecore}: ${row.names.join(", ")}`);
  }

  lines.push("");
  lines.push("3. CD BABY (Album & Track Info -> Track Credits)");
  for (const row of populatedRoles) {
    lines.push(`   [ ] ${row.cdbaby}: ${row.names.join(", ")}`);
  }

  lines.push("");
  lines.push("4. AMUSE (Release -> Track -> Contributors)");
  lines.push("   Note: Amuse requires Boost or Pro tier for full production/engineering contributor roles.");
  for (const row of populatedRoles) {
    lines.push(`   [ ] ${row.amuse}: ${row.names.join(", ")}`);
  }

  if (missingRoles.length > 0) {
    lines.push("");
    lines.push(
      `MISSING BEFORE SUBMISSION: ${missingRoles.map((m) => m.label).join(", ")}`
    );
  }

  if (r.tracks.length > 0) {
    lines.push("");
    lines.push("TRACKLIST, ISRCS & PER-TRACK OVERRIDES");
    for (const track of r.tracks) {
      const isrcLabel = track.isrc ? displayIsrc(track.isrc) : "ISRC pending";
      const dur = parseDuration(track.duration);
      const durStr = dur.valid && !dur.empty ? ` (${dur.display})` : "";
      lines.push(`- ${track.position}. ${track.title || "Untitled"}${durStr} | ISRC: ${isrcLabel}`);
      for (const tc of track.credits) {
        const roleDef = CREDIT_ROLE_MAP[tc.role];
        lines.push(`     Override -> ${roleDef.label}: ${formatCreditPerson(tc)}`);
      }
    }
  }

  return lines.join("\n").trim();
}

/**
 * Build a compact single-sentence canonical credit summary for press writers.
 * @param {object} r
 * @returns {string}
 */
function buildPressCreditSentence(r) {
  const grouped = groupCreditsByRole(r.credits);
  const studioText = formatStudioDisplay(r.studio);

  const byNames = new Map();
  const actionOrder = [
    ["producer", "produced"],
    ["recordingEngineer", "recorded"],
    ["mixingEngineer", "mixed"],
    ["masteringEngineer", "mastered"],
  ];

  for (const [roleId, verb] of actionOrder) {
    const names = (grouped.get(roleId) || []).map((c) => c.name);
    if (names.length === 0) continue;
    const key = names.join(" & ");
    if (!byNames.has(key)) byNames.set(key, []);
    byNames.get(key).push(verb);
  }

  const clauses = [];
  let studioAttached = false;

  for (const [personList, verbs] of byNames.entries()) {
    const verbPhrase =
      verbs.length === 1
        ? verbs[0]
        : verbs.length === 2
          ? `${verbs[0]} and ${verbs[1]}`
          : `${verbs.slice(0, -1).join(", ")}, and ${verbs[verbs.length - 1]}`;

    const isRecordingOrMix = verbs.some((v) => v === "recorded" || v === "mixed" || v === "produced");
    if (studioText && !studioAttached && isRecordingOrMix) {
      clauses.push(`${verbPhrase} by ${personList} at ${studioText}`);
      studioAttached = true;
    } else {
      clauses.push(`${verbPhrase} by ${personList}`);
    }
  }

  if (studioText && !studioAttached) {
    clauses.unshift(`recorded at ${studioText}`);
  }

  if (clauses.length === 0) return "";
  const joined = clauses.join("; ");
  return joined.charAt(0).toUpperCase() + joined.slice(1) + ".";
}

/**
 * 4. Press Release / One-Sheet credits block.
 * @param {any} input
 * @returns {string}
 */
export function formatPressSheet(input) {
  const r = normalizeRelease(input);
  const validation = validateRelease(r);
  const grouped = groupCreditsByRole(r.credits);
  const lines = [];

  lines.push("PRESS ONE-SHEET CREDITS");
  lines.push("-----------------------");
  if (r.artistName) lines.push(`Artist: ${r.artistName}`);
  if (r.releaseTitle) lines.push(`Release: ${r.releaseTitle} (${r.releaseType})`);
  if (r.releaseDate) lines.push(`Release Date: ${r.releaseDate}`);
  if (r.label.name) {
    lines.push(
      r.catalogNumber
        ? `Label: ${r.label.name} (${r.catalogNumber})`
        : `Label: ${r.label.name}`
    );
  }
  if (r.tracks.length > 0) {
    const totalDur = formatTotalDuration(validation.stats.totalDurationSeconds);
    lines.push(
      totalDur
        ? `Tracks: ${r.tracks.length} (${totalDur} total)`
        : `Tracks: ${r.tracks.length}`
    );
  }
  const studioText = formatStudioDisplay(r.studio);
  if (studioText) lines.push(`Studio: ${studioText}`);
  const upcCheck = validateUPC(r.upc);
  if (upcCheck.valid && !upcCheck.empty) {
    lines.push(`${upcCheck.type}: ${upcCheck.digits}`);
  }

  const sentence = buildPressCreditSentence(r);
  if (sentence) {
    lines.push("");
    lines.push("COPY-PASTE CREDIT LINE FOR WRITERS:");
    lines.push(sentence);
  }

  lines.push("");
  lines.push("FULL CREDITS:");
  for (const roleDef of CREDIT_ROLES) {
    const list = grouped.get(roleDef.id) || [];
    if (list.length === 0) continue;
    lines.push(`${roleDef.label}: ${list.map(formatCreditPerson).join(", ")}`);
  }

  const links = [];
  if (r.artistUrl && validateUrl(r.artistUrl).valid) links.push(`Artist: ${r.artistUrl}`);
  if (r.releaseUrl && validateUrl(r.releaseUrl).valid) links.push(`Release: ${r.releaseUrl}`);
  if (r.studio.url && validateUrl(r.studio.url).valid) links.push(`Studio: ${r.studio.url}`);
  if (r.label.url && validateUrl(r.label.url).valid) links.push(`Label: ${r.label.url}`);

  if (links.length > 0) {
    lines.push("");
    lines.push("LINKS:");
    for (const l of links) lines.push(`- ${l}`);
  }

  if (r.tracks.length > 0) {
    lines.push("");
    lines.push("TRACKLIST:");
    for (const track of r.tracks) {
      const dur = parseDuration(track.duration);
      const durPart = dur.valid && !dur.empty ? ` (${dur.display})` : "";
      const overrideNote =
        track.credits.length > 0
          ? ` [${track.credits.map((tc) => `${CREDIT_ROLE_MAP[tc.role].bandcampLabel} ${tc.name}`).join("; ")}]`
          : "";
      lines.push(`${track.position}. ${track.title || "Untitled"}${durPart}${overrideNote}`);
    }
  }

  return lines.join("\n").trim();
}

/**
 * 5. MusicBrainz & Discogs submission cheat-sheet.
 * @param {any} input
 * @returns {string}
 */
export function formatMusicBrainzDiscogs(input) {
  const r = normalizeRelease(input);
  const grouped = groupCreditsByRole(r.credits);
  const lines = [];

  const mbPrimaryType =
    r.releaseType === "EP"
      ? "EP"
      : r.releaseType === "Single"
        ? "Single"
        : "Album";
  const mbSecondaryType = r.releaseType === "Live Session" ? "Live" : "None";

  lines.push("MUSICBRAINZ SUBMISSION CHEAT-SHEET");
  lines.push("----------------------------------");
  lines.push(`Artist: ${r.artistName || "(required)"}`);
  lines.push(`Release Title: ${r.releaseTitle || "(required)"}`);
  lines.push(`Release Group Type: ${mbPrimaryType}${mbSecondaryType !== "None" ? ` + Secondary Type: ${mbSecondaryType}` : ""}`);
  lines.push(`Date: ${r.releaseDate || "(add YYYY-MM-DD)"}`);
  const upcCheck = validateUPC(r.upc);
  lines.push(`Barcode: ${upcCheck.valid && !upcCheck.empty ? upcCheck.digits : "(none)"}`);
  lines.push(
    `Label / Cat#: ${r.label.name || "[no label]"}${r.catalogNumber ? ` / ${r.catalogNumber}` : ""}`
  );
  if (r.releaseUrl && validateUrl(r.releaseUrl).valid) {
    lines.push(`External URL: ${r.releaseUrl}`);
  }

  lines.push("");
  lines.push("MusicBrainz Relationships (exact relationship types):");
  if (r.studio.name) {
    const studioText = formatStudioDisplay(r.studio);
    const mbLinks = r.studio.sameAs
      .map((u) => `${identifySameAsRegistry(u)}: ${u}`)
      .join(" | ");
    lines.push(
      `- recorded at: ${studioText}${mbLinks ? ` [${mbLinks}]` : r.studio.url ? ` [${r.studio.url}]` : ""}`
    );
  }

  const mbRoleOrder = [
    "producer",
    "recordingEngineer",
    "mixingEngineer",
    "masteringEngineer",
    "assistantEngineer",
    "artwork",
    "musician",
  ];

  for (const roleId of mbRoleOrder) {
    const list = grouped.get(roleId) || [];
    if (list.length === 0) continue;
    const roleDef = CREDIT_ROLE_MAP[roleId];
    for (const c of list) {
      const refs = [];
      if (c.url && validateUrl(c.url).valid) refs.push(c.url);
      for (const s of c.sameAs) {
        refs.push(`${identifySameAsRegistry(s)}: ${s}`);
      }
      const refStr = refs.length > 0 ? ` [${refs.join(" | ")}]` : "";
      lines.push(`- ${roleDef.musicBrainzRel}: ${formatCreditPerson(c)}${refStr}`);
    }
  }

  if (r.tracks.length > 0) {
    lines.push("");
    lines.push("MusicBrainz Recordings & ISRCs:");
    for (const track of r.tracks) {
      const dur = parseDuration(track.duration);
      const durPart = dur.valid && !dur.empty ? ` (${dur.display})` : "";
      const isrcPart = track.isrc ? ` | ISRC: ${displayIsrc(track.isrc)}` : "";
      lines.push(`${track.position}. ${track.title || "Untitled"}${durPart}${isrcPart}`);
      for (const tc of track.credits) {
        const roleDef = CREDIT_ROLE_MAP[tc.role];
        lines.push(`   - ${roleDef.musicBrainzRel}: ${formatCreditPerson(tc)}`);
      }
    }
  }

  lines.push("");
  lines.push("DISCOGS SUBMISSION CHEAT-SHEET");
  lines.push("------------------------------");
  lines.push(`Artist: ${r.artistName || "(required)"}`);
  lines.push(`Title: ${r.releaseTitle || "(required)"}`);
  lines.push(`Format / Type: ${r.releaseType}`);
  lines.push(`Released: ${r.releaseDate || "(add YYYY-MM-DD)"}`);
  lines.push(
    `Label: ${r.label.name || "Not On Label (Self-released)"}${r.catalogNumber ? ` - ${r.catalogNumber}` : ""}`
  );
  if (upcCheck.valid && !upcCheck.empty) {
    lines.push(`Barcode (${upcCheck.type}): ${upcCheck.digits}`);
  }

  if (r.studio.name) {
    lines.push("");
    lines.push("Discogs Companies:");
    lines.push(`- Recorded At: ${formatStudioDisplay(r.studio)}`);
  }

  lines.push("");
  lines.push("Discogs Credits:");
  for (const roleId of mbRoleOrder) {
    const list = grouped.get(roleId) || [];
    if (list.length === 0) continue;
    const roleDef = CREDIT_ROLE_MAP[roleId];
    for (const c of list) {
      const roleLabel =
        roleId === "musician" && c.instrument ? c.instrument : roleDef.discogsRole;
      lines.push(`- ${roleLabel}: ${c.name}${c.alias ? ` (${c.alias})` : ""}`);
    }
  }

  if (r.tracks.length > 0) {
    lines.push("");
    lines.push("Discogs Tracklist:");
    for (const track of r.tracks) {
      const dur = parseDuration(track.duration);
      const durPart = dur.valid && !dur.empty ? ` (${dur.display})` : "";
      lines.push(`${track.position}. ${track.title || "Untitled"}${durPart}`);
      for (const tc of track.credits) {
        const roleDef = CREDIT_ROLE_MAP[tc.role];
        const roleLabel =
          tc.role === "musician" && tc.instrument ? tc.instrument : roleDef.discogsRole;
        lines.push(`   - ${roleLabel}: ${tc.name}`);
      }
    }
  }

  return lines.join("\n").trim();
}

/**
 * Recursively remove undefined, null, empty strings, empty arrays, and objects
 * containing no meaningful properties beyond `@type`.
 * @param {any} value
 * @returns {any}
 */
function pruneEmpty(value) {
  if (value === null || value === undefined) return undefined;
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed === "" ? undefined : trimmed;
  }
  if (Array.isArray(value)) {
    const cleaned = value.map(pruneEmpty).filter((v) => v !== undefined);
    return cleaned.length > 0 ? cleaned : undefined;
  }
  if (typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      const cleaned = pruneEmpty(v);
      if (cleaned !== undefined) {
        out[k] = cleaned;
      }
    }
    const keys = Object.keys(out);
    if (keys.length === 0) return undefined;
    if (keys.length === 1 && keys[0] === "@type") return undefined;
    return out;
  }
  return value;
}

/**
 * Return only validated http/https URLs from a list.
 * @param {string[]} urls
 * @returns {string[] | undefined}
 */
function validUrlsOnly(urls) {
  const seen = new Set();
  const out = [];
  for (const raw of urls || []) {
    const check = validateUrl(raw);
    if (check.valid && !check.empty && check.href && !seen.has(check.href)) {
      seen.add(check.href);
      out.push(check.href);
    }
  }
  return out.length > 0 ? out : undefined;
}

/**
 * Return a single validated URL string or undefined.
 * @param {string} raw
 * @returns {string | undefined}
 */
function validUrlOrUndefined(raw) {
  const check = validateUrl(raw);
  return check.valid && !check.empty ? check.href : undefined;
}

/**
 * Convert a CreditEntry into a clean Schema.org Person object.
 * @param {object} credit
 * @returns {object}
 */
function buildPersonSchema(credit) {
  const url = validUrlOrUndefined(credit.url);
  const sameAs = validUrlsOnly(
    credit.sameAs.filter((u) => u !== url)
  );
  return pruneEmpty({
    "@type": "Person",
    name: credit.name,
    alternateName: credit.alias || undefined,
    url,
    sameAs,
  });
}

/**
 * Build Schema.org producer[] and contributor[] arrays from a list of credits.
 * @param {Array<object>} credits
 * @returns {{ producers: Array<object>, contributors: Array<object> }}
 */
function buildCreditSchemas(credits) {
  const producers = [];
  const contributors = [];

  for (const credit of credits) {
    const person = buildPersonSchema(credit);
    if (!person) continue;

    if (credit.role === "producer") {
      producers.push(person);
    } else {
      const roleDef = CREDIT_ROLE_MAP[credit.role];
      const roleName =
        credit.role === "musician" && credit.instrument
          ? `Musician (${credit.instrument})`
          : roleDef.schemaRoleName;
      contributors.push(
        pruneEmpty({
          "@type": "Role",
          roleName,
          contributor: person,
        })
      );
    }
  }

  return { producers, contributors };
}

/**
 * 6a. Build a strict Schema.org `MusicAlbum` + `MusicRecording` JSON-LD object
 * with zero empty fields.
 * @param {any} input
 * @returns {object}
 */
export function buildJsonLdObject(input) {
  const r = normalizeRelease(input);

  const artistUrl = validUrlOrUndefined(r.artistUrl);
  const artistSameAs = validUrlsOnly(
    r.artistSameAs.filter((u) => u !== artistUrl)
  );

  const byArtist = pruneEmpty({
    "@type": "MusicGroup",
    name: r.artistName,
    url: artistUrl,
    sameAs: artistSameAs,
  });

  const recordLabel = pruneEmpty({
    "@type": "Organization",
    name: r.label.name,
    url: validUrlOrUndefined(r.label.url),
  });

  const studioUrl = validUrlOrUndefined(r.studio.url);
  const studioSameAs = validUrlsOnly(
    r.studio.sameAs.filter((u) => u !== studioUrl)
  );

  const locationCreated = pruneEmpty({
    "@type": "Place",
    name: r.studio.name,
    url: studioUrl,
    address: pruneEmpty({
      "@type": "PostalAddress",
      addressLocality: r.studio.city,
      addressCountry: r.studio.country,
    }),
    sameAs: studioSameAs,
  });

  const { producers, contributors } = buildCreditSchemas(r.credits);

  const albumReleaseType =
    r.releaseType === "EP"
      ? "https://schema.org/EPRelease"
      : r.releaseType === "Single"
        ? "https://schema.org/SingleRelease"
        : "https://schema.org/AlbumRelease";

  const albumProductionType =
    r.releaseType === "Live Session"
      ? "https://schema.org/LiveAlbum"
      : "https://schema.org/StudioAlbum";

  const dateCheck = validateDate(r.releaseDate);
  const upcCheck = validateUPC(r.upc);

  const albumRelease =
    (upcCheck.valid && !upcCheck.empty) || r.catalogNumber
      ? pruneEmpty({
          "@type": "MusicRelease",
          name: r.releaseTitle,
          catalogNumber: r.catalogNumber || undefined,
          gtin12:
            upcCheck.valid && !upcCheck.empty && upcCheck.type === "UPC-A"
              ? upcCheck.digits
              : undefined,
          gtin13:
            upcCheck.valid && !upcCheck.empty && upcCheck.type === "EAN-13"
              ? upcCheck.digits
              : undefined,
          recordLabel: recordLabel ? { "@type": "Organization", name: recordLabel.name, url: recordLabel.url } : undefined,
        })
      : undefined;

  const tracks = r.tracks
    .map((track) => {
      const dur = parseDuration(track.duration);
      const isrc = validateISRC(track.isrc);
      const trackCredits = buildCreditSchemas(track.credits);
      return pruneEmpty({
        "@type": "MusicRecording",
        position: track.position,
        name: track.title,
        duration: dur.valid && !dur.empty ? dur.iso8601 : undefined,
        isrcCode: isrc.valid && !isrc.empty ? isrc.formatted : undefined,
        byArtist: byArtist ? { "@type": "MusicGroup", name: byArtist.name, url: byArtist.url } : undefined,
        producer: trackCredits.producers.length > 0 ? trackCredits.producers : undefined,
        contributor: trackCredits.contributors.length > 0 ? trackCredits.contributors : undefined,
      });
    })
    .filter(Boolean);

  const schema = pruneEmpty({
    "@context": "https://schema.org",
    "@type": "MusicAlbum",
    name: r.releaseTitle,
    url: validUrlOrUndefined(r.releaseUrl),
    datePublished: dateCheck.valid && !dateCheck.empty ? dateCheck.value : undefined,
    albumReleaseType,
    albumProductionType,
    byArtist,
    recordLabel,
    locationCreated,
    producer: producers.length > 0 ? producers : undefined,
    contributor: contributors.length > 0 ? contributors : undefined,
    albumRelease,
    numTracks: tracks.length > 0 ? tracks.length : undefined,
    track: tracks.length > 0 ? tracks : undefined,
  });

  return schema || { "@context": "https://schema.org", "@type": "MusicAlbum" };
}

/**
 * 6b. Format valid Schema.org JSON-LD as a pretty JSON string.
 * @param {any} input
 * @param {{ escapeHtmlChars?: boolean }} [options]
 * @returns {string}
 */
export function formatJsonLd(input, options = {}) {
  const obj = buildJsonLdObject(input);
  if (options.escapeHtmlChars) {
    return safeJsonLdStringify(obj, 2);
  }
  return JSON.stringify(obj, null, 2);
}

/**
 * 6c. Format Schema.org JSON-LD wrapped in an XSS-safe `<script type="application/ld+json">` tag.
 * @param {any} input
 * @returns {string}
 */
export function formatJsonLdScriptTag(input) {
  const obj = buildJsonLdObject(input);
  return `<script type="application/ld+json">\n${safeJsonLdStringify(obj, 2)}\n</script>`;
}

/**
 * Generate validation report and all 6 release credit outputs in one call.
 * @param {any} input
 * @returns {object}
 */
export function generateAllOutputs(input) {
  const normalized = normalizeRelease(input);
  const validation = validateRelease(normalized);
  const jsonLdObject = buildJsonLdObject(normalized);

  return {
    normalized,
    validation,
    outputs: {
      bandcamp: formatBandcamp(normalized),
      youtube: formatYouTube(normalized),
      distributors: formatDistributorChecklist(normalized),
      press: formatPressSheet(normalized),
      musicbrainzDiscogs: formatMusicBrainzDiscogs(normalized),
      jsonLd: formatJsonLd(normalized),
      jsonLdObject,
      jsonLdScript: formatJsonLdScriptTag(normalized),
    },
  };
}
