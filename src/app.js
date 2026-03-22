const INSTAGRAM_URL_RE =
  /https?:\/\/(?:www\.)?instagram\.com\/(?:_u\/)?([^/?#"'<>]+)/i;

const ENTITY_MAP = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": "\"",
  "&#39;": "'",
  "&nbsp;": " "
};

function decodeHtmlEntities(value) {
  return value.replace(
    /&(amp|lt|gt|quot|#39|nbsp);/g,
    (entity) => ENTITY_MAP[entity] ?? entity
  );
}

function stripTags(value) {
  return value.replace(/<[^>]+>/g, " ");
}

function normalizeUsername(value) {
  if (typeof value !== "string") {
    return "";
  }

  let cleaned = decodeHtmlEntities(stripTags(value))
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .trim();

  if (!cleaned) {
    return "";
  }

  const urlMatch = cleaned.match(INSTAGRAM_URL_RE);
  if (urlMatch?.[1]) {
    cleaned = urlMatch[1];
  }

  cleaned = cleaned
    .replace(/^@+/, "")
    .replace(/[?#].*$/, "")
    .replace(/\/+$/, "")
    .replace(/^[^A-Za-z0-9._]+/, "")
    .replace(/[^A-Za-z0-9._]+$/, "")
    .trim()
    .toLowerCase();

  if (!/^[a-z0-9._]+$/.test(cleaned)) {
    return "";
  }

  if (cleaned.length > 30 || cleaned.startsWith("__deleted__")) {
    return "";
  }

  return cleaned;
}

function uniqueSorted(values) {
  return [...new Set(values)].sort((left, right) =>
    left.localeCompare(right, "en", { sensitivity: "base" })
  );
}

function parseInstagramHtml(content) {
  const headingMatches = [...content.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi)];
  const headingUsernames = headingMatches
    .map((match) => normalizeUsername(match[1]))
    .filter(Boolean);

  if (headingUsernames.length > 0) {
    return {
      format: "instagram-html-following",
      usernames: uniqueSorted(headingUsernames)
    };
  }

  const linkUsernames = [];
  for (const match of content.matchAll(
    /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
  )) {
    const href = match[1];
    if (!/instagram\.com/i.test(href)) {
      continue;
    }

    const fromText = normalizeUsername(match[2]);
    const fromHref = normalizeUsername(href);
    const candidate = fromText || fromHref;
    if (candidate) {
      linkUsernames.push(candidate);
    }
  }

  if (linkUsernames.length > 0) {
    return {
      format: "instagram-html-followers",
      usernames: uniqueSorted(linkUsernames)
    };
  }

  return null;
}

function collectJsonCandidates(node, bucket) {
  if (node == null) {
    return;
  }

  if (typeof node === "string") {
    bucket.push(node);
    return;
  }

  if (Array.isArray(node)) {
    for (const item of node) {
      collectJsonCandidates(item, bucket);
    }
    return;
  }

  if (typeof node === "object") {
    if (typeof node.username === "string") {
      bucket.push(node.username);
    }

    if (typeof node.value === "string") {
      bucket.push(node.value);
    }

    if (typeof node.href === "string") {
      bucket.push(node.href);
    }

    for (const value of Object.values(node)) {
      collectJsonCandidates(value, bucket);
    }
  }
}

function parseJson(content) {
  const parsed = JSON.parse(content);
  const candidates = [];
  collectJsonCandidates(parsed, candidates);

  const usernames = uniqueSorted(
    candidates.map((item) => normalizeUsername(item)).filter(Boolean)
  );

  if (usernames.length === 0) {
    return null;
  }

  return {
    format: "json",
    usernames
  };
}

function parseLooseText(content) {
  const usernames = uniqueSorted(
    content
      .split(/[\r\n,;\t]+/g)
      .map((chunk) => normalizeUsername(chunk))
      .filter(Boolean)
  );

  if (usernames.length === 0) {
    return null;
  }

  return {
    format: "text",
    usernames
  };
}

function parseUsernamesFromContent(content, fileName = "") {
  if (typeof content !== "string" || content.trim() === "") {
    throw new Error(`Il file ${fileName || "selezionato"} e vuoto.`);
  }

  const looksLikeHtml =
    /<html/i.test(content) || /<a\b/i.test(content) || /<h2\b/i.test(content);
  const looksLikeJson =
    fileName.toLowerCase().endsWith(".json") || /^[\[{]/.test(content.trim());

  if (looksLikeHtml) {
    const parsedHtml = parseInstagramHtml(content);
    if (!parsedHtml || parsedHtml.usernames.length === 0) {
      throw new Error(
        `Il file ${fileName || "HTML caricato"} non sembra contenere username Instagram validi.`
      );
    }

    return {
      fileName,
      format: parsedHtml.format,
      usernames: parsedHtml.usernames,
      count: parsedHtml.usernames.length
    };
  }

  let parsed = null;
  if (looksLikeJson) {
    try {
      parsed = parseJson(content);
    } catch {
      parsed = null;
    }
  }

  parsed ||= parseLooseText(content);

  if (!parsed || parsed.usernames.length === 0) {
    throw new Error(
      `Non sono riuscito a trovare username validi in ${fileName || "questo file"}.`
    );
  }

  return {
    fileName,
    format: parsed.format,
    usernames: parsed.usernames,
    count: parsed.usernames.length
  };
}

function compareUsernames({ following = [], followers = [] }) {
  const normalizedFollowing = uniqueSorted(
    following.map((username) => normalizeUsername(username)).filter(Boolean)
  );
  const normalizedFollowers = uniqueSorted(
    followers.map((username) => normalizeUsername(username)).filter(Boolean)
  );
  const followersSet = new Set(normalizedFollowers);

  const nonFollowers = normalizedFollowing.filter(
    (username) => !followersSet.has(username)
  );

  return {
    following: normalizedFollowing,
    followers: normalizedFollowers,
    nonFollowers,
    counts: {
      following: normalizedFollowing.length,
      followers: normalizedFollowers.length,
      nonFollowers: nonFollowers.length
    }
  };
}

const state = {
  following: {
    files: [],
    usernames: []
  },
  followers: {
    files: [],
    usernames: []
  },
  comparison: null,
  filter: ""
};

const elements = {
  followingInput: document.querySelector("#followingInput"),
  followersInput: document.querySelector("#followersInput"),
  followingFiles: document.querySelector("#followingFiles"),
  followersFiles: document.querySelector("#followersFiles"),
  followingCount: document.querySelector("#followingCount"),
  followersCount: document.querySelector("#followersCount"),
  nonFollowersCount: document.querySelector("#nonFollowersCount"),
  resultsGrid: document.querySelector("#resultsGrid"),
  resultsMeta: document.querySelector("#resultsMeta"),
  statusBar: document.querySelector("#statusBar"),
  filterInput: document.querySelector("#filterInput"),
  copyButton: document.querySelector("#copyButton"),
  exportButton: document.querySelector("#exportButton"),
  resetAllButton: document.querySelector("#resetAllButton"),
  dropzones: [...document.querySelectorAll(".dropzone")]
};

function setStatus(message, tone = "neutral") {
  elements.statusBar.textContent = message;
  elements.statusBar.dataset.tone = tone;
}

function uniqueCount(usernames) {
  return compareUsernames({ following: usernames, followers: [] }).counts.following;
}

function renderFileList(container, files, count) {
  if (files.length === 0) {
    container.innerHTML = "";
    return;
  }

  container.innerHTML = files
    .map(
      (file) =>
        `<li><span>${file.fileName}</span><small>${file.count} username</small></li>`
    )
    .join("");

  if (count > 0) {
    container.insertAdjacentHTML(
      "beforeend",
      `<li class="file-summary"><span>Totale unico</span><small>${count}</small></li>`
    );
  }
}

function updateStats() {
  const counts = state.comparison?.counts ?? {
    following: uniqueCount(state.following.usernames),
    followers: uniqueCount(state.followers.usernames),
    nonFollowers: 0
  };

  elements.followingCount.textContent = counts.following;
  elements.followersCount.textContent = counts.followers;
  elements.nonFollowersCount.textContent = counts.nonFollowers;
}

function currentFilteredResults() {
  const results = state.comparison?.nonFollowers ?? [];
  const query = state.filter.trim().toLowerCase();

  if (!query) {
    return results;
  }

  return results.filter((username) => username.includes(query));
}

function renderResults() {
  const comparison = state.comparison;
  if (!comparison) {
    elements.resultsMeta.textContent =
      "Carica i due gruppi di file e il confronto partira in automatico.";
    elements.resultsGrid.innerHTML = `
      <article class="empty-state">
        <p>Nessun dato caricato.</p>
      </article>
    `;
    updateStats();
    return;
  }

  const filtered = currentFilteredResults();
  const total = comparison.nonFollowers.length;
  const suffix =
    filtered.length === total
      ? `${total} profili trovati`
      : `${filtered.length} su ${total} profili visibili`;

  elements.resultsMeta.textContent =
    total === 0
      ? "Perfetto: tutte le persone che segui risultano anche nei tuoi followers."
      : `Confronto completato. ${suffix}.`;

  if (filtered.length === 0) {
    elements.resultsGrid.innerHTML = `
      <article class="empty-state">
        <p>Nessun username corrisponde al filtro attuale.</p>
      </article>
    `;
    updateStats();
    return;
  }

  elements.resultsGrid.innerHTML = filtered
    .map(
      (username, index) => `
        <article class="result-card">
          <span class="result-rank">${String(index + 1).padStart(2, "0")}</span>
          <div>
            <p class="result-name">@${username}</p>
            <a
              class="result-link"
              href="https://www.instagram.com/${username}/"
              target="_blank"
              rel="noreferrer"
            >
              Apri profilo
            </a>
          </div>
        </article>
      `
    )
    .join("");

  updateStats();
}

function recomputeComparison() {
  if (state.following.usernames.length === 0 || state.followers.usernames.length === 0) {
    state.comparison = null;
    renderResults();
    return;
  }

  state.comparison = compareUsernames({
    following: state.following.usernames,
    followers: state.followers.usernames
  });

  setStatus(
    `Confronto finito: ${state.comparison.counts.nonFollowers} profili non reciproci trovati.`,
    "success"
  );
  renderResults();
}

async function loadBucket(kind, fileList) {
  const files = [...fileList];
  if (files.length === 0) {
    return;
  }

  setStatus(`Sto leggendo ${files.length} file ${kind}...`);

  const parsedFiles = await Promise.all(
    files.map(async (file) => {
      const content = await file.text();
      return parseUsernamesFromContent(content, file.name);
    })
  );

  const mergedFiles = [...state[kind].files, ...parsedFiles];
  const merged = mergedFiles.flatMap((item) => item.usernames);
  state[kind] = {
    files: mergedFiles,
    usernames: merged
  };

  renderFileList(
    kind === "following" ? elements.followingFiles : elements.followersFiles,
    mergedFiles,
    uniqueCount(merged)
  );

  if (kind === "following") {
    elements.followingInput.value = "";
  } else {
    elements.followersInput.value = "";
  }

  recomputeComparison();
}

function resetApp() {
  state.following = { files: [], usernames: [] };
  state.followers = { files: [], usernames: [] };
  state.comparison = null;
  state.filter = "";
  elements.filterInput.value = "";
  elements.followingFiles.innerHTML = "";
  elements.followersFiles.innerHTML = "";
  setStatus("Aspetto i file per iniziare il confronto.");
  renderResults();
}

async function handleFiles(kind, fileList) {
  try {
    await loadBucket(kind, fileList);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Errore sconosciuto durante il parsing.";
    setStatus(message, "error");
  }
}

function downloadResults() {
  const results = state.comparison?.nonFollowers ?? [];
  if (results.length === 0) {
    setStatus("Non c'e nulla da esportare al momento.", "error");
    return;
  }

  const blob = new Blob([results.join("\n")], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "instagram-non-followers.txt";
  link.click();
  URL.revokeObjectURL(url);
  setStatus("File TXT esportato con successo.", "success");
}

async function copyResults() {
  const results = state.comparison?.nonFollowers ?? [];
  if (results.length === 0) {
    setStatus("Non c'e nessuna lista da copiare.", "error");
    return;
  }

  try {
    await navigator.clipboard.writeText(results.join("\n"));
    setStatus("Lista copiata negli appunti.", "success");
  } catch {
    setStatus("Copiatura non riuscita. Prova con Esporta TXT.", "error");
  }
}

function setupDropzone(dropzone, kind) {
  for (const eventName of ["dragenter", "dragover"]) {
    dropzone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dropzone.dataset.active = "true";
    });
  }

  for (const eventName of ["dragleave", "drop"]) {
    dropzone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dropzone.dataset.active = "false";
    });
  }

  dropzone.addEventListener("drop", (event) => {
    const files = event.dataTransfer?.files;
    if (files && files.length > 0) {
      handleFiles(kind, files);
    }
  });
}

elements.followingInput.addEventListener("change", (event) => {
  handleFiles("following", event.currentTarget.files);
});

elements.followersInput.addEventListener("change", (event) => {
  handleFiles("followers", event.currentTarget.files);
});

elements.filterInput.addEventListener("input", (event) => {
  state.filter = event.currentTarget.value;
  renderResults();
});

elements.copyButton.addEventListener("click", copyResults);
elements.exportButton.addEventListener("click", downloadResults);
elements.resetAllButton.addEventListener("click", resetApp);

for (const dropzone of elements.dropzones) {
  setupDropzone(dropzone, dropzone.dataset.kind);
}

renderResults();
