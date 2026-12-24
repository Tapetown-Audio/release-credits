import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import {
  EXAMPLE_INDIE_EP,
  EXAMPLE_LIVE_SESSION,
  PRESS_CREDIT_STUDY_URL,
  buildDistributorMatrix,
  buildJsonLdObject,
  computeGs1CheckDigit,
  escapeHtml,
  formatBandcamp,
  formatDistributorChecklist,
  formatJsonLd,
  formatJsonLdScriptTag,
  formatMusicBrainzDiscogs,
  formatPressSheet,
  formatYouTube,
  generateAllOutputs,
  parseDuration,
  parseProjectJson,
  safeJsonLdStringify,
  serializeProject,
  validateDate,
  validateISRC,
  validateRelease,
  validateUPC,
  validateUrl,
} from "../src/index.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const CLI_PATH = resolve(__dirname, "../bin/release-credits.mjs");

/**
 * Recursively assert a JSON-LD object contains zero empty strings, null,
 * undefined, empty arrays, or empty objects.
 */
function assertNoEmptyFields(value, path = "$") {
  assert.notEqual(value, undefined, `Undefined value at ${path}`);
  assert.notEqual(value, null, `Null value at ${path}`);
  if (typeof value === "string") {
    assert.ok(value.trim().length > 0, `Empty string at ${path}`);
    return;
  }
  if (Array.isArray(value)) {
    assert.ok(value.length > 0, `Empty array at ${path}`);
    value.forEach((item, idx) => assertNoEmptyFields(item, `${path}[${idx}]`));
    return;
  }
  if (typeof value === "object") {
    const keys = Object.keys(value);
    assert.ok(keys.length > 0, `Empty object at ${path}`);
    for (const key of keys) {
      assertNoEmptyFields(value[key], `${path}.${key}`);
    }
  }
}

test("ISRC validation: accepts hyphenated and compact, rejects malformed", () => {
  const validHyphen = validateISRC("dk-zz9-26-00101");
  assert.equal(validHyphen.valid, true);
  assert.equal(validHyphen.formatted, "DK-ZZ9-26-00101");
  assert.equal(validHyphen.compact, "DKZZ92600101");

  const validCompact = validateISRC("USRC17607839");
  assert.equal(validCompact.valid, true);
  assert.equal(validCompact.formatted, "US-RC1-76-07839");

  assert.equal(validateISRC("").valid, true);
  assert.equal(validateISRC("").empty, true);

  assert.equal(validateISRC("12-ZZ9-26-00101").valid, false); // numeric country
  assert.equal(validateISRC("DK-ZZ9-26-0010").valid, false); // 4 designation digits
  assert.equal(validateISRC("DK-ZZ-926-00101").valid, false); // misplaced hyphens
  assert.equal(validateISRC("DK-ZZ9-AB-00101").valid, false); // alpha year
});

test("UPC-A (12) and EAN-13 (13) validation with GS1 check digits", () => {
  assert.equal(computeGs1CheckDigit("19802641023"), 8);
  assert.equal(computeGs1CheckDigit("570987654321"), 9);

  const upcValid = validateUPC("198026410238");
  assert.equal(upcValid.valid, true);
  assert.equal(upcValid.type, "UPC-A");
  assert.equal(upcValid.digits, "198026410238");

  const upcFormatted = validateUPC("198026-41023-8");
  assert.equal(upcFormatted.valid, true);
  assert.equal(upcFormatted.digits, "198026410238");

  const eanValid = validateUPC("5709876543219");
  assert.equal(eanValid.valid, true);
  assert.equal(eanValid.type, "EAN-13");

  // Bad check digit
  const upcBadCheck = validateUPC("198026410237");
  assert.equal(upcBadCheck.valid, false);
  assert.equal(upcBadCheck.expectedCheckDigit, 8);
  assert.match(upcBadCheck.error, /check digit/i);

  const eanBadCheck = validateUPC("5709876543210");
  assert.equal(eanBadCheck.valid, false);
  assert.equal(eanBadCheck.expectedCheckDigit, 9);

  // Wrong lengths / non-digits
  assert.equal(validateUPC("12345").valid, false);
  assert.equal(validateUPC("19802641023X").valid, false);
});

test("Date, URL, and duration validation", () => {
  assert.equal(validateDate("2026-10-16").valid, true);
  assert.equal(validateDate("2024-02-29").valid, true); // leap year
  assert.equal(validateDate("2026-02-29").valid, false); // non-leap year
  assert.equal(validateDate("2026-02-30").valid, false);
  assert.equal(validateDate("2026-13-01").valid, false);
  assert.equal(validateDate("16/10/2026").valid, false);

  assert.equal(validateUrl("https://www.tapetownstudio.com/").valid, true);
  assert.equal(validateUrl("http://example.org/band").valid, true);
  assert.equal(validateUrl("javascript:alert(1)").valid, false);
  assert.equal(validateUrl("data:text/html,<script>alert(1)</script>").valid, false);
  assert.equal(validateUrl("not-a-url").valid, false);

  const d1 = parseDuration("3:42");
  assert.equal(d1.valid, true);
  assert.equal(d1.seconds, 222);
  assert.equal(d1.display, "3:42");
  assert.equal(d1.iso8601, "PT3M42S");

  const d2 = parseDuration("1:02:05");
  assert.equal(d2.valid, true);
  assert.equal(d2.iso8601, "PT1H2M5S");

  const d3 = parseDuration("PT4M09S");
  assert.equal(d3.valid, true);
  assert.equal(d3.display, "4:09");
  assert.equal(d3.iso8601, "PT4M9S");

  assert.equal(parseDuration("3:75").valid, false);
  assert.equal(parseDuration("0:00").valid, false);
  assert.equal(parseDuration("abc").valid, false);
});

test("Missing engineer warning references Tapetown live-session press study", () => {
  const minimal = {
    artistName: "Test Band",
    releaseTitle: "Demo Tape",
    releaseType: "EP",
    releaseDate: "2026-09-01",
    studio: { name: "Small Room Studio" },
    credits: [{ role: "musician", name: "Alex Doe", instrument: "Guitar" }],
    tracks: [{ title: "Track One", duration: "3:00", isrc: "DK-ZZ9-26-00999" }],
  };

  const report = validateRelease(minimal);
  assert.equal(report.valid, true);
  assert.equal(report.status, "warn");
  const engWarn = report.warnings.find((w) => w.code === "MISSING_ENGINEER_CREDITS");
  assert.ok(engWarn, "Expected MISSING_ENGINEER_CREDITS warning");
  assert.match(engWarn.message, /Recording Engineer/);
  assert.match(engWarn.message, /Mixing Engineer/);
  assert.match(engWarn.message, /Mastering Engineer/);
  assert.match(engWarn.fix, /8 of 214 live-session articles/);
  assert.equal(engWarn.referenceUrl, PRESS_CREDIT_STUDY_URL);
});

test("Duplicate ISRCs across tracks trigger validation error", () => {
  const dup = {
    ...EXAMPLE_INDIE_EP,
    tracks: [
      { title: "One", duration: "3:00", isrc: "DK-ZZ9-26-00101" },
      { title: "Two", duration: "3:10", isrc: "DKZZ92600101" },
    ],
  };
  const report = validateRelease(dup);
  assert.equal(report.valid, false);
  assert.ok(report.errors.some((e) => e.code === "DUPLICATE_ISRC"));
});

test("Full Indie EP fixture passes validation cleanly and renders all 6 formatters", () => {
  const res = generateAllOutputs(EXAMPLE_INDIE_EP);
  assert.equal(res.validation.valid, true);
  assert.equal(res.validation.status, "pass");
  assert.equal(res.validation.errors.length, 0);
  assert.equal(res.validation.warnings.length, 0);

  // 1. Bandcamp
  assert.match(res.outputs.bandcamp, /Produced by Rasmus Bredvig/);
  assert.match(res.outputs.bandcamp, /Recorded by Rasmus Bredvig at Tapetown Studio, Aarhus, Denmark/);
  assert.match(res.outputs.bandcamp, /Mixed by Rasmus Bredvig/);
  assert.match(res.outputs.bandcamp, /Mastered by Gustav Scheel/);
  assert.match(res.outputs.bandcamp, /UPC-A: 198026410238/);
  assert.match(res.outputs.bandcamp, /3\. East Wind \(3:18\) \[ISRC: DK-ZZ9-26-00103\]/);
  assert.match(res.outputs.bandcamp, /Mixed by Gustav Scheel/);

  // 2. YouTube
  assert.match(res.outputs.youtube, /https:\/\/www\.tapetownstudio\.com\/rasmus-bredvig/);
  assert.match(res.outputs.youtube, /https:\/\/www\.tapetownstudio\.com\/gustav-scheel/);
  assert.match(res.outputs.youtube, /Studio: Tapetown Studio, Aarhus, Denmark - https:\/\/www\.tapetownstudio\.com\//);

  // 3. Distributors checklist
  const dist = res.outputs.distributors;
  assert.match(dist, /DISTROKID/);
  assert.match(dist, /TUNECORE/);
  assert.match(dist, /CD BABY/);
  assert.match(dist, /AMUSE/);
  assert.match(dist, /Apple Music/);
  assert.match(dist, /Tidal/);
  assert.match(dist, /Spotify/);
  assert.match(dist, /Mixing Engineer: Rasmus Bredvig/);
  assert.match(dist, /Override -> Mixing Engineer: Gustav Scheel/);

  const matrix = buildDistributorMatrix(EXAMPLE_INDIE_EP);
  assert.equal(matrix.roles.length, 6);
  const mixRow = matrix.roles.find((r) => r.roleId === "mixingEngineer");
  assert.equal(mixRow.dsps.appleMusic, true);
  assert.equal(mixRow.dsps.tidal, true);
  assert.equal(mixRow.dsps.spotify, true);
  assert.match(dist, /Spotify \(Song Credits\): since November 2025/);

  // 4. Press Release / One-Sheet
  assert.match(res.outputs.press, /PRESS ONE-SHEET CREDITS/);
  assert.match(
    res.outputs.press,
    /Produced, recorded, and mixed by Rasmus Bredvig at Tapetown Studio, Aarhus, Denmark; mastered by Gustav Scheel\./
  );
  assert.match(res.outputs.press, /Tracks: 4 \(16:19 total\)/);

  // 5. MusicBrainz & Discogs
  const mb = res.outputs.musicbrainzDiscogs;
  assert.match(mb, /Release Group Type: EP/);
  assert.match(mb, /- recorded at: Tapetown Studio, Aarhus, Denmark/);
  assert.match(mb, /- produced by: Rasmus Bredvig/);
  assert.match(mb, /- recorded by: Rasmus Bredvig/);
  assert.match(mb, /- mixed by: Rasmus Bredvig/);
  assert.match(mb, /- mastered by: Gustav Scheel/);
  assert.match(mb, /ORCID: https:\/\/orcid\.org\/0009-0009-3449-3097/);
  assert.match(mb, /MusicBrainz: https:\/\/musicbrainz\.org\/place\/3ca874cb-f20a-45b9-a1b9-62f84a5beb29/);
  assert.match(mb, /DISCOGS SUBMISSION CHEAT-SHEET/);
  assert.match(mb, /- Mixed By: Rasmus Bredvig/);
  assert.match(mb, /- Mastered By: Gustav Scheel/);

  // 6. Schema.org JSON-LD strict parsing + zero empty fields
  const parsedLd = JSON.parse(res.outputs.jsonLd);
  assert.equal(parsedLd["@context"], "https://schema.org");
  assert.equal(parsedLd["@type"], "MusicAlbum");
  assert.equal(parsedLd.albumReleaseType, "https://schema.org/EPRelease");
  assert.equal(parsedLd.albumProductionType, "https://schema.org/StudioAlbum");
  assert.equal(parsedLd.byArtist.name, "Paper Harbour");
  assert.equal(parsedLd.recordLabel.name, "Harbour Tapes");
  assert.equal(parsedLd.albumRelease.gtin12, "198026410238");
  assert.equal(parsedLd.producer[0].name, "Rasmus Bredvig");
  assert.ok(
    parsedLd.producer[0].sameAs.includes("https://orcid.org/0009-0009-3449-3097")
  );
  assert.ok(
    parsedLd.contributor.some(
      (c) => c.roleName === "Mixing Engineer" && c.contributor.name === "Rasmus Bredvig"
    )
  );
  assert.ok(
    parsedLd.contributor.some(
      (c) => c.roleName === "Mastering Engineer" && c.contributor.name === "Gustav Scheel"
    )
  );
  assert.equal(parsedLd.numTracks, 4);
  assert.equal(parsedLd.track[0].isrcCode, "DK-ZZ9-26-00101");
  assert.equal(parsedLd.track[0].duration, "PT3M42S");
  assert.equal(parsedLd.track[2].contributor[0].roleName, "Mixing Engineer");
  assert.equal(parsedLd.track[2].contributor[0].contributor.name, "Gustav Scheel");
  assertNoEmptyFields(parsedLd);

  // Verify zero em-dashes in all formatted text outputs
  for (const [key, val] of Object.entries(res.outputs)) {
    if (typeof val === "string") {
      assert.ok(!val.includes("\u2014"), `Unexpected em-dash in ${key}`);
    }
  }
});

test("Live Session fixture sets LiveAlbum, EAN-13 gtin13, and MusicBrainz Live secondary type", () => {
  const res = generateAllOutputs(EXAMPLE_LIVE_SESSION);
  assert.equal(res.validation.valid, true);
  assert.equal(res.validation.status, "pass");

  const ld = JSON.parse(res.outputs.jsonLd);
  assert.equal(ld.albumProductionType, "https://schema.org/LiveAlbum");
  assert.equal(ld.albumRelease.gtin13, "5709876543219");
  assertNoEmptyFields(ld);

  assert.match(res.outputs.musicbrainzDiscogs, /Secondary Type: Live/);
  assert.match(res.outputs.youtube, /Cold Pier \(Live at Tapetown Studio\)/);
  assert.match(res.outputs.press, /Recorded and mixed by Rasmus Bredvig/);
});

test("Schema.org JSON-LD omits all empty fields on sparse release", () => {
  const sparse = {
    artistName: "Solo Project",
    releaseTitle: "Quiet Single",
    releaseType: "Single",
    artistUrl: "",
    upc: "",
    label: { name: "", url: "" },
    studio: { name: "", city: "", country: "", url: "", sameAs: [] },
    credits: [{ role: "mixingEngineer", name: "Alex Mix", url: "", sameAs: [] }],
    tracks: [{ title: "Quiet Single", duration: "", isrc: "", credits: [] }],
  };

  const ld = buildJsonLdObject(sparse);
  assert.equal(ld["@type"], "MusicAlbum");
  assert.equal(ld.albumReleaseType, "https://schema.org/SingleRelease");
  assert.equal(ld.recordLabel, undefined);
  assert.equal(ld.locationCreated, undefined);
  assert.equal(ld.albumRelease, undefined);
  assert.equal(ld.producer, undefined);
  assert.equal(ld.datePublished, undefined);
  assert.equal(ld.track[0].isrcCode, undefined);
  assert.equal(ld.track[0].duration, undefined);
  assertNoEmptyFields(ld);
});

test("Portable release-credits.json serialize/parse roundtrip", () => {
  const jsonText = serializeProject(EXAMPLE_INDIE_EP);
  const parsed = parseProjectJson(jsonText);
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.release, EXAMPLE_INDIE_EP);

  const bareParsed = parseProjectJson(JSON.stringify(EXAMPLE_LIVE_SESSION));
  assert.equal(bareParsed.ok, true);
  assert.deepEqual(bareParsed.release, EXAMPLE_LIVE_SESSION);

  assert.equal(parseProjectJson("").ok, false);
  assert.equal(parseProjectJson("{broken").ok, false);
  assert.equal(parseProjectJson("[]").ok, false);
});

test("Zero-XSS escaping and JSON-LD script-tag breakout safety", () => {
  const xssPayload = '</script><img src=x onerror="alert(1)"> & \'test\'';
  const escaped = escapeHtml(xssPayload);
  assert.ok(!escaped.includes("<"));
  assert.ok(!escaped.includes(">"));
  assert.ok(!escaped.includes('"'));
  assert.ok(!escaped.includes("'"));
  assert.ok(escaped.includes("&lt;/script&gt;"));

  const hostileRelease = {
    artistName: `Band ${xssPayload}`,
    artistUrl: "javascript:alert(1)",
    releaseTitle: `Album </script><script>alert(2)</script>`,
    releaseType: "Album",
    releaseDate: "2026-10-16",
    credits: [
      {
        role: "mixingEngineer",
        name: `Engineer <!-- <script>alert(3)</script>`,
        url: "javascript:evil()",
        sameAs: ["data:text/html,evil", "https://www.tapetownstudio.com/rasmus-bredvig"],
      },
    ],
    tracks: [{ title: "Song </script>", duration: "2:30", isrc: "DK-ZZ9-26-00501" }],
  };

  // Unsafe URLs must fail validation AND never enter JSON-LD
  const report = validateRelease(hostileRelease);
  assert.equal(report.valid, false);
  assert.ok(report.errors.some((e) => e.code === "INVALID_URL"));
  assert.ok(report.errors.some((e) => e.code === "INVALID_SAME_AS_URL"));

  const ld = buildJsonLdObject(hostileRelease);
  assert.equal(ld.byArtist.url, undefined);
  assert.equal(ld.contributor[0].contributor.url, undefined);
  assert.deepEqual(ld.contributor[0].contributor.sameAs, [
    "https://www.tapetownstudio.com/rasmus-bredvig",
  ]);

  const scriptTag = formatJsonLdScriptTag(hostileRelease);
  // Count occurrences of </script>: must appear ONLY once at the very end!
  const closingTags = scriptTag.match(/<\/script>/gi) || [];
  assert.equal(closingTags.length, 1);
  assert.ok(scriptTag.endsWith("</script>"));
  const innerJson = scriptTag
    .replace(/^<script type="application\/ld\+json">\n/, "")
    .replace(/\n<\/script>$/, "");
  assert.ok(!innerJson.includes("<"));
  assert.ok(!innerJson.includes(">"));

  // The inner JSON must still parse cleanly via JSON.parse back to original text
  const roundtripped = JSON.parse(innerJson);
  assert.equal(roundtripped.name, "Album </script><script>alert(2)</script>");

  // safeJsonLdStringify escapes <, >, &
  const rawSafe = safeJsonLdStringify({ a: "</script>&>" });
  assert.ok(!rawSafe.includes("<"));
  assert.ok(!rawSafe.includes(">"));
  assert.ok(!rawSafe.includes("&"));
});

test("CLI roundtrip: --init, --format, --out, stdin, and error exit codes", () => {
  const workDir = mkdtempSync(join(tmpdir(), "release-credits-cli-"));
  try {
    const projectFile = join(workDir, "ep.json");
    const initOut = execFileSync(process.execPath, [CLI_PATH, "--init", projectFile], {
      encoding: "utf8",
    });
    assert.match(initOut, /Wrote example release project/);
    assert.ok(existsSync(projectFile));

    // Single format stdout
    const bcOut = execFileSync(
      process.execPath,
      [CLI_PATH, projectFile, "--format", "bandcamp", "--quiet"],
      { encoding: "utf8" }
    );
    assert.match(bcOut, /Paper Harbour - Harbour Lights/);

    // JSON-LD stdout strict parse
    const ldOut = execFileSync(
      process.execPath,
      [CLI_PATH, projectFile, "--format", "jsonld", "--quiet"],
      { encoding: "utf8" }
    );
    const ldObj = JSON.parse(ldOut);
    assert.equal(ldObj["@type"], "MusicAlbum");

    // Stdin input
    const stdinOut = execFileSync(
      process.execPath,
      [CLI_PATH, "-", "--format", "press", "--quiet"],
      { input: readFileSync(projectFile, "utf8"), encoding: "utf8" }
    );
    assert.match(stdinOut, /PRESS ONE-SHEET CREDITS/);

    // --out directory export
    const exportDir = join(workDir, "exports");
    execFileSync(process.execPath, [CLI_PATH, projectFile, "--out", exportDir, "--quiet"], {
      encoding: "utf8",
    });
    for (const file of [
      "bandcamp.txt",
      "youtube.txt",
      "distributors.txt",
      "press-sheet.txt",
      "musicbrainz-discogs.txt",
      "schema.jsonld",
      "schema-embed.html",
    ]) {
      assert.ok(existsSync(join(exportDir, file)), `Missing exported file ${file}`);
    }

    // Invalid UPC exits non-zero
    const badJson = JSON.stringify({
      artistName: "Bad UPC Band",
      releaseTitle: "Test",
      upc: "198026410237",
    });
    assert.throws(() => {
      execFileSync(process.execPath, [CLI_PATH, "-", "--format", "bandcamp"], {
        input: badJson,
        encoding: "utf8",
        stdio: "pipe",
      });
    });

    // --strict exits non-zero when engineers are missing
    const warnJson = JSON.stringify({
      artistName: "No Engineer Band",
      releaseTitle: "Test",
      releaseDate: "2026-10-16",
    });
    assert.throws(() => {
      execFileSync(process.execPath, [CLI_PATH, "-", "--strict"], {
        input: warnJson,
        encoding: "utf8",
        stdio: "pipe",
      });
    });
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
});

test("Multiple engineers per role and per-track producer overrides render cleanly", () => {
  const multi = {
    artistName: "Nordic Wire",
    releaseTitle: "Signal Path",
    releaseType: "Album",
    releaseDate: "2026-11-20",
    upc: "198026410238",
    studio: { name: "Tapetown Studio", city: "Aarhus", country: "Denmark", url: "https://www.tapetownstudio.com/" },
    credits: [
      { role: "producer", name: "Rasmus Bredvig", url: "https://www.tapetownstudio.com/rasmus-bredvig" },
      { role: "producer", name: "Gustav Scheel", url: "https://www.tapetownstudio.com/gustav-scheel" },
      { role: "recordingEngineer", name: "Rasmus Bredvig" },
      { role: "mixingEngineer", name: "Rasmus Bredvig" },
      { role: "masteringEngineer", name: "Gustav Scheel" },
    ],
    tracks: [
      {
        title: "Opening Signal",
        duration: "4:02",
        isrc: "DK-ZZ9-26-00301",
        credits: [{ role: "producer", name: "Guest Producer" }],
      },
    ],
  };

  const res = generateAllOutputs(multi);
  assert.equal(res.validation.status, "pass");
  assert.match(res.outputs.youtube, /Produced by:\n- Rasmus Bredvig/);
  assert.match(res.outputs.youtube, /- Gustav Scheel/);
  assert.equal(res.outputs.jsonLdObject.producer.length, 2);
  assert.equal(res.outputs.jsonLdObject.track[0].producer[0].name, "Guest Producer");
  assertNoEmptyFields(res.outputs.jsonLdObject);
});

test("Site index.html embedded JSON-LD is valid and includes required entity graph", () => {
  const indexPath = resolve(__dirname, "../../../site/public/index.html");
  const html = readFileSync(indexPath, "utf8");
  const match = html.match(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/);
  assert.ok(match, "Expected JSON-LD script tag in site/public/index.html");
  const graphDoc = JSON.parse(match[1]);
  assert.equal(graphDoc["@context"], "https://schema.org");
  assert.ok(Array.isArray(graphDoc["@graph"]));

  const types = new Set(graphDoc["@graph"].map((node) => node["@type"]));
  for (const requiredType of ["Organization", "Person", "WebApplication", "SoftwareSourceCode", "FAQPage"]) {
    assert.ok(types.has(requiredType), `Missing ${requiredType} in site JSON-LD`);
  }

  const rasmus = graphDoc["@graph"].find((n) => n["@id"] === "https://www.tapetownstudio.com/#rasmus-bredvig");
  assert.ok(rasmus);
  assert.equal(rasmus.jobTitle, "Producer and mixing engineer");
  assert.ok(rasmus.sameAs.includes("https://orcid.org/0009-0009-3449-3097"));
});
