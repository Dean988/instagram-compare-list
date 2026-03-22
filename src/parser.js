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

export function normalizeUsername(value) {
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

export function parseUsernamesFromContent(content, fileName = "") {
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

export function compareUsernames({ following = [], followers = [] }) {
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
