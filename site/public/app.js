import {
  CREDIT_ROLES,
  EXAMPLE_INDIE_EP,
  EXAMPLE_LIVE_SESSION,
  createEmptyRelease,
  generateAllOutputs,
  normalizeRelease,
  parseProjectJson,
  serializeProject,
} from "./core/index.js";

const STORAGE_KEY = "tapetown_release_credits_draft_v1";

const TAB_META = {
  bandcamp: {
    desc: "Bandcamp album and track credits block",
    filename: "bandcamp-credits.txt",
    mime: "text/plain;charset=utf-8",
    downloadLabel: "Download .txt",
  },
  youtube: {
    desc: "YouTube video description credits block with clickable URLs",
    filename: "youtube-description.txt",
    mime: "text/plain;charset=utf-8",
    downloadLabel: "Download .txt",
  },
  distributors: {
    desc: "Distributor submission checklist (DistroKid, TuneCore, CD Baby, Amuse)",
    filename: "distributor-checklist.txt",
    mime: "text/plain;charset=utf-8",
    downloadLabel: "Download .txt",
  },
  press: {
    desc: "Compact journalist-ready press release / one-sheet credits block",
    filename: "press-one-sheet-credits.txt",
    mime: "text/plain;charset=utf-8",
    downloadLabel: "Download .txt",
  },
  musicbrainzDiscogs: {
    desc: "MusicBrainz & Discogs relationship cheat-sheet",
    filename: "musicbrainz-discogs.txt",
    mime: "text/plain;charset=utf-8",
    downloadLabel: "Download .txt",
  },
  jsonLd: {
    desc: "Valid Schema.org MusicAlbum + MusicRecording JSON-LD (zero empty fields)",
    filename: "music-album.jsonld",
    mime: "application/ld+json;charset=utf-8",
    downloadLabel: "Download .jsonld",
  },
};

let state = loadInitialState();
let activeTab = "bandcamp";
let lastResult = null;

function cloneRelease(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function loadInitialState() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = parseProjectJson(saved);
      if (parsed.ok && parsed.release) {
        return parsed.release;
      }
    }
  } catch {
    // Ignore storage access errors in private browsing contexts.
  }
  return cloneRelease(EXAMPLE_INDIE_EP);
}

function saveDraft() {
  try {
    window.localStorage.setItem(STORAGE_KEY, serializeProject(state));
  } catch {
    // Ignore quota or storage disabled errors.
  }
}

function clearDraft() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore.
  }
}

function flashMessage(el, text) {
  if (!el) return;
  el.textContent = text;
  window.clearTimeout(el._timer);
  el._timer = window.setTimeout(() => {
    el.textContent = "";
  }, 2600);
}

function $(id) {
  return document.getElementById(id);
}

function populateTopFields() {
  $("artistName").value = state.artistName || "";
  $("artistUrl").value = state.artistUrl || "";
  $("artistSameAs").value = (state.artistSameAs || []).join(", ");
  $("releaseTitle").value = state.releaseTitle || "";
  $("releaseType").value = state.releaseType || "Album";
  $("releaseDate").value = state.releaseDate || "";
  $("upc").value = state.upc || "";
  $("labelName").value = state.label?.name || "";
  $("labelUrl").value = state.label?.url || "";
  $("releaseUrl").value = state.releaseUrl || "";
  $("catalogNumber").value = state.catalogNumber || "";
  $("studioName").value = state.studio?.name || "";
  $("studioUrl").value = state.studio?.url || "";
  $("studioCity").value = state.studio?.city || "";
  $("studioCountry").value = state.studio?.country || "";
  $("studioSameAs").value = (state.studio?.sameAs || []).join(", ");
}

function createRoleSelect(selectedRole, onChange) {
  const select = document.createElement("select");
  for (const role of CREDIT_ROLES) {
    const opt = document.createElement("option");
    opt.value = role.id;
    opt.textContent = role.label;
    if (role.id === selectedRole) opt.selected = true;
    select.appendChild(opt);
  }
  select.addEventListener("change", () => onChange(select.value));
  return select;
}

function createLabeledInput(labelText, value, placeholder, onInput, type = "text") {
  const wrap = document.createElement("div");
  wrap.className = "field";
  const label = document.createElement("label");
  label.textContent = labelText;
  const input = document.createElement("input");
  input.type = type;
  input.value = value || "";
  input.placeholder = placeholder;
  input.autocomplete = "off";
  input.addEventListener("input", () => onInput(input.value));
  wrap.appendChild(label);
  wrap.appendChild(input);
  return wrap;
}

function renderCreditsList() {
  const container = $("credits-list");
  container.replaceChildren();

  if (state.credits.length === 0) {
    const empty = document.createElement("p");
    empty.className = "small muted";
    empty.textContent = "No credits added yet. Click '+ Add credit' to add producers, engineers, artwork, or musicians.";
    container.appendChild(empty);
    return;
  }

  state.credits.forEach((credit, idx) => {
    const card = document.createElement("div");
    card.className = "row-card";

    const head = document.createElement("div");
    head.className = "row-head";
    const num = document.createElement("span");
    num.textContent = `Credit #${idx + 1}`;
    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "btn btn-small btn-danger";
    removeBtn.textContent = "Remove";
    removeBtn.addEventListener("click", () => {
      state.credits.splice(idx, 1);
      renderCreditsList();
      updateOutputs();
    });
    head.appendChild(num);
    head.appendChild(removeBtn);

    const grid = document.createElement("div");
    grid.className = "field-grid cols-3";

    const roleField = document.createElement("div");
    roleField.className = "field";
    const roleLabel = document.createElement("label");
    roleLabel.textContent = "Role";
    const roleSelect = createRoleSelect(credit.role, (val) => {
      credit.role = val;
      updateOutputs();
    });
    roleField.appendChild(roleLabel);
    roleField.appendChild(roleSelect);

    const nameField = createLabeledInput("Name", credit.name, "Rasmus Bredvig", (val) => {
      credit.name = val;
      updateOutputs();
    });

    const detailField = createLabeledInput(
      "Instrument / alias (optional)",
      credit.instrument || credit.alias,
      "Guitar, vocals, or photo",
      (val) => {
        if (credit.role === "musician") {
          credit.instrument = val;
          credit.alias = "";
        } else {
          credit.alias = val;
          credit.instrument = "";
        }
        updateOutputs();
      }
    );

    const urlField = createLabeledInput(
      "Website URL (optional)",
      credit.url,
      "https://...",
      (val) => {
        credit.url = val;
        updateOutputs();
      },
      "url"
    );

    const sameAsField = createLabeledInput(
      "sameAs links (ORCID, MusicBrainz, Wikidata, ISNI)",
      Array.isArray(credit.sameAs) ? credit.sameAs.join(", ") : "",
      "Comma-separated https:// URLs",
      (val) => {
        credit.sameAs = val
          .split(/[\n,]+/)
          .map((s) => s.trim())
          .filter(Boolean);
        updateOutputs();
      }
    );
    sameAsField.classList.add("span-2");

    grid.appendChild(roleField);
    grid.appendChild(nameField);
    grid.appendChild(detailField);
    grid.appendChild(urlField);
    grid.appendChild(sameAsField);

    card.appendChild(head);
    card.appendChild(grid);
    container.appendChild(card);
  });
}

function renderTracksList() {
  const container = $("tracks-list");
  container.replaceChildren();

  if (state.tracks.length === 0) {
    const empty = document.createElement("p");
    empty.className = "small muted";
    empty.textContent = "No tracks added yet. Click '+ Add track' to list track titles, durations, ISRCs, and per-track credit overrides.";
    container.appendChild(empty);
    return;
  }

  state.tracks.forEach((track, idx) => {
    const card = document.createElement("div");
    card.className = "row-card";

    const head = document.createElement("div");
    head.className = "row-head";
    const num = document.createElement("span");
    num.textContent = `Track ${idx + 1}`;
    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "btn btn-small btn-danger";
    removeBtn.textContent = "Remove";
    removeBtn.addEventListener("click", () => {
      state.tracks.splice(idx, 1);
      renderTracksList();
      updateOutputs();
    });
    head.appendChild(num);
    head.appendChild(removeBtn);

    const grid = document.createElement("div");
    grid.className = "field-grid cols-3";

    grid.appendChild(
      createLabeledInput("Track title", track.title, "Cold Pier", (val) => {
        track.title = val;
        updateOutputs();
      })
    );
    grid.appendChild(
      createLabeledInput("Duration (M:SS)", track.duration, "3:42", (val) => {
        track.duration = val;
        updateOutputs();
      })
    );
    grid.appendChild(
      createLabeledInput("ISRC (CC-XXX-YY-NNNNN)", track.isrc, "DK-ZZ9-26-00101", (val) => {
        track.isrc = val;
        updateOutputs();
      })
    );

    const noteField = createLabeledInput(
      "Track note (optional)",
      track.note,
      "Guest vocals recorded in Copenhagen",
      (val) => {
        track.note = val;
        updateOutputs();
      }
    );
    noteField.classList.add("span-2");
    grid.appendChild(noteField);

    // Collapsible per-track credit overrides
    const details = document.createElement("details");
    details.className = "override-box";
    if (track.credits && track.credits.length > 0) details.open = true;

    const summary = document.createElement("summary");
    summary.textContent = `Per-track credit overrides (${(track.credits || []).length})`;
    details.appendChild(summary);

    const overrideList = document.createElement("div");
    overrideList.className = "override-list";

    const renderOverrides = () => {
      overrideList.replaceChildren();
      summary.textContent = `Per-track credit overrides (${(track.credits || []).length})`;

      (track.credits || []).forEach((tc, tcIdx) => {
        const oRow = document.createElement("div");
        oRow.className = "override-row";

        const roleWrap = document.createElement("div");
        roleWrap.className = "field";
        const rLab = document.createElement("label");
        rLab.textContent = "Role";
        const rSel = createRoleSelect(tc.role, (val) => {
          tc.role = val;
          updateOutputs();
        });
        roleWrap.appendChild(rLab);
        roleWrap.appendChild(rSel);

        const nWrap = createLabeledInput("Name", tc.name, "Gustav Scheel", (val) => {
          tc.name = val;
          updateOutputs();
        });

        const iWrap = createLabeledInput(
          "Instrument / URL",
          tc.instrument || tc.url,
          "Pedal steel or https://...",
          (val) => {
            if (/^https?:\/\//i.test(val.trim())) {
              tc.url = val.trim();
              tc.instrument = "";
            } else {
              tc.instrument = val;
              tc.url = "";
            }
            updateOutputs();
          }
        );

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "btn btn-small btn-danger";
        delBtn.textContent = "Remove";
        delBtn.addEventListener("click", () => {
          track.credits.splice(tcIdx, 1);
          renderOverrides();
          updateOutputs();
        });

        oRow.appendChild(roleWrap);
        oRow.appendChild(nWrap);
        oRow.appendChild(iWrap);
        oRow.appendChild(delBtn);
        overrideList.appendChild(oRow);
      });

      const addOvBtn = document.createElement("button");
      addOvBtn.type = "button";
      addOvBtn.className = "btn btn-small";
      addOvBtn.style.alignSelf = "flex-start";
      addOvBtn.textContent = "+ Add track override";
      addOvBtn.addEventListener("click", () => {
        if (!Array.isArray(track.credits)) track.credits = [];
        track.credits.push({
          role: "mixingEngineer",
          name: "",
          alias: "",
          instrument: "",
          url: "",
          sameAs: [],
        });
        renderOverrides();
      });
      overrideList.appendChild(addOvBtn);
    };

    renderOverrides();
    details.appendChild(overrideList);

    card.appendChild(head);
    card.appendChild(grid);
    card.appendChild(details);
    container.appendChild(card);
  });
}

function getActiveOutputText() {
  if (!lastResult) return "";
  if (activeTab === "jsonLd") {
    const wrapScript = $("script-wrap-toggle").checked;
    return wrapScript ? lastResult.outputs.jsonLdScript : lastResult.outputs.jsonLd;
  }
  return lastResult.outputs[activeTab] || "";
}

function renderValidation(validation) {
  const bar = $("summary-bar");
  const badge = $("verdict-badge");
  const title = $("verdict-title");
  const stats = $("summary-stats");
  const issuesList = $("issues-list");

  bar.classList.remove("status-pass", "status-warn", "status-fail");
  bar.classList.add(`status-${validation.status}`);

  badge.classList.remove("badge-pass", "badge-warn", "badge-fail");
  badge.classList.add(`badge-${validation.status}`);

  if (validation.status === "pass") {
    badge.textContent = "PASS";
    title.textContent = "All metadata checks passed";
  } else if (validation.status === "warn") {
    badge.textContent = "WARN";
    title.textContent = `Valid with ${validation.warnings.length} recommendation${validation.warnings.length === 1 ? "" : "s"}`;
  } else {
    badge.textContent = "FAIL";
    title.textContent = `${validation.errors.length} validation error${validation.errors.length === 1 ? "" : "s"} to fix`;
  }

  const statItems = [
    `${validation.stats.creditCount} credits`,
    `${validation.stats.trackCount} tracks`,
    `${validation.stats.isrcCount} ISRCs`,
    `${validation.errors.length} errors`,
    `${validation.warnings.length} warnings`,
  ];
  stats.replaceChildren(
    ...statItems.map((text) => {
      const span = document.createElement("span");
      span.textContent = text;
      return span;
    })
  );

  issuesList.replaceChildren();
  const allIssues = [
    ...validation.errors.map((e) => ({ ...e, severity: "fail" })),
    ...validation.warnings.map((w) => ({ ...w, severity: "warn" })),
  ];

  if (allIssues.length === 0) {
    issuesList.hidden = true;
    return;
  }

  issuesList.hidden = false;
  for (const issue of allIssues) {
    const card = document.createElement("div");
    card.className = `issue-card sev-${issue.severity}`;

    const head = document.createElement("div");
    head.className = "issue-title";
    const b = document.createElement("span");
    b.className = `badge badge-${issue.severity}`;
    b.textContent = issue.severity === "fail" ? "ERROR" : "WARN";
    const msg = document.createElement("span");
    msg.textContent = issue.message;
    head.appendChild(b);
    head.appendChild(msg);
    card.appendChild(head);

    if (issue.fix) {
      const fix = document.createElement("div");
      fix.className = "issue-fix";
      fix.textContent = issue.fix;
      if (issue.referenceUrl) {
        fix.appendChild(document.createTextNode(" "));
        const link = document.createElement("a");
        link.href = issue.referenceUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "Read Tapetown press-credit study";
        fix.appendChild(link);
      }
      card.appendChild(fix);
    }

    issuesList.appendChild(card);
  }
}

function renderActiveTab() {
  const meta = TAB_META[activeTab];
  $("active-tab-desc").textContent = meta.desc;
  const isJsonLd = activeTab === "jsonLd";
  $("script-wrap-label").hidden = !isJsonLd;

  const dlBtn = $("download-active-btn");
  if (isJsonLd && $("script-wrap-toggle").checked) {
    dlBtn.textContent = "Download .html";
  } else {
    dlBtn.textContent = meta.downloadLabel;
  }

  $("output-preview").textContent = getActiveOutputText();
}

function updateOutputs() {
  saveDraft();
  lastResult = generateAllOutputs(state);
  renderValidation(lastResult.validation);
  renderActiveTab();
}

function bindTopInputs() {
  const bind = (id, setter) => {
    $(id).addEventListener("input", (e) => {
      setter(e.target.value);
      updateOutputs();
    });
  };

  bind("artistName", (v) => { state.artistName = v; });
  bind("artistUrl", (v) => { state.artistUrl = v; });
  bind("artistSameAs", (v) => {
    state.artistSameAs = v.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);
  });
  bind("releaseTitle", (v) => { state.releaseTitle = v; });
  $("releaseType").addEventListener("change", (e) => {
    state.releaseType = e.target.value;
    updateOutputs();
  });
  bind("releaseDate", (v) => { state.releaseDate = v; });
  bind("upc", (v) => { state.upc = v; });
  bind("labelName", (v) => { state.label.name = v; });
  bind("labelUrl", (v) => { state.label.url = v; });
  bind("releaseUrl", (v) => { state.releaseUrl = v; });
  bind("catalogNumber", (v) => { state.catalogNumber = v; });
  bind("studioName", (v) => { state.studio.name = v; });
  bind("studioUrl", (v) => { state.studio.url = v; });
  bind("studioCity", (v) => { state.studio.city = v; });
  bind("studioCountry", (v) => { state.studio.country = v; });
  bind("studioSameAs", (v) => {
    state.studio.sameAs = v.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);
  });
}

function triggerDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 500);
}

async function copyToClipboard(text, statusEl, label = "Copied") {
  try {
    await navigator.clipboard.writeText(text);
    flashMessage(statusEl, label);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    flashMessage(statusEl, label);
  }
}

function loadReleaseIntoUi(releaseObj, statusMsg) {
  state = normalizeRelease(cloneRelease(releaseObj));
  populateTopFields();
  renderCreditsList();
  renderTracksList();
  updateOutputs();
  if (statusMsg) flashMessage($("project-status"), statusMsg);
}

function init() {
  populateTopFields();
  renderCreditsList();
  renderTracksList();
  bindTopInputs();
  updateOutputs();

  $("add-credit-btn").addEventListener("click", () => {
    state.credits.push({
      role: "mixingEngineer",
      name: "",
      alias: "",
      instrument: "",
      url: "",
      sameAs: [],
    });
    renderCreditsList();
  });

  $("add-track-btn").addEventListener("click", () => {
    state.tracks.push({
      position: state.tracks.length + 1,
      title: "",
      duration: "",
      isrc: "",
      note: "",
      credits: [],
    });
    renderTracksList();
  });

  $("load-example-ep-btn").addEventListener("click", () => {
    loadReleaseIntoUi(EXAMPLE_INDIE_EP, "Loaded example indie EP");
  });

  $("load-example-live-btn").addEventListener("click", () => {
    loadReleaseIntoUi(EXAMPLE_LIVE_SESSION, "Loaded live session example");
  });

  $("clear-form-btn").addEventListener("click", () => {
    clearDraft();
    loadReleaseIntoUi(createEmptyRelease(), "Cleared form");
  });

  $("export-json-btn").addEventListener("click", () => {
    const slug = (state.releaseTitle || "release-credits")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const fname = slug ? `${slug}-credits.json` : "release-credits.json";
    triggerDownload(fname, serializeProject(state), "application/json;charset=utf-8");
    flashMessage($("project-status"), `Saved ${fname}`);
  });

  $("import-json-btn").addEventListener("click", () => {
    $("import-json-input").click();
  });

  $("import-json-input").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseProjectJson(text);
      if (!parsed.ok || !parsed.release) {
        flashMessage($("project-status"), parsed.error || "Invalid JSON file");
        return;
      }
      loadReleaseIntoUi(parsed.release, `Loaded ${file.name}`);
    } catch {
      flashMessage($("project-status"), "Could not read file");
    } finally {
      e.target.value = "";
    }
  });

  $("output-tabs").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-tab]");
    if (!btn) return;
    activeTab = btn.dataset.tab;
    for (const tabBtn of $("output-tabs").querySelectorAll("[data-tab]")) {
      tabBtn.setAttribute("aria-selected", tabBtn === btn ? "true" : "false");
    }
    renderActiveTab();
  });

  $("script-wrap-toggle").addEventListener("change", () => {
    renderActiveTab();
  });

  $("copy-active-btn").addEventListener("click", () => {
    copyToClipboard(getActiveOutputText(), $("copy-status"), "Copied to clipboard");
  });

  $("download-active-btn").addEventListener("click", () => {
    const meta = TAB_META[activeTab];
    const isScript = activeTab === "jsonLd" && $("script-wrap-toggle").checked;
    const filename = isScript ? "music-album-jsonld.html" : meta.filename;
    const mime = isScript ? "text/html;charset=utf-8" : meta.mime;
    triggerDownload(filename, getActiveOutputText() + "\n", mime);
    flashMessage($("copy-status"), `Downloaded ${filename}`);
  });

  $("copy-all-btn").addEventListener("click", () => {
    if (!lastResult) return;
    const bundle = [
      "=== 1. BANDCAMP CREDITS ===",
      lastResult.outputs.bandcamp,
      "",
      "=== 2. YOUTUBE DESCRIPTION ===",
      lastResult.outputs.youtube,
      "",
      "=== 3. DISTRIBUTOR CHECKLIST ===",
      lastResult.outputs.distributors,
      "",
      "=== 4. PRESS RELEASE / ONE-SHEET ===",
      lastResult.outputs.press,
      "",
      "=== 5. MUSICBRAINZ & DISCOGS ===",
      lastResult.outputs.musicbrainzDiscogs,
      "",
      "=== 6. SCHEMA.ORG JSON-LD ===",
      lastResult.outputs.jsonLdScript,
    ].join("\n");
    copyToClipboard(bundle, $("copy-status"), "Copied all 6 outputs");
  });
}

document.addEventListener("DOMContentLoaded", init);
