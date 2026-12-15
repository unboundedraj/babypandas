/**
 * Builds src/games/charades/movies.json from Wikidata (CC0).
 * Run: node scripts/build-charades-movies.mjs
 *
 * Candidates are films with enough Wikipedia language editions (sitelinks).
 * Popularity is the film's English Wikipedia page views over the last 60
 * days (MediaWiki API, prop=pageviews, public). We keep the most viewed films per
 * origin, one per title, and mark the most viewed ones as "easy".
 */
import { writeFileSync } from "node:fs";

const ENDPOINT = "https://query.wikidata.org/sparql";
const UA = "babypandas-dataset-builder/1.0 (open-source game)";
const PER_ORIGIN = 1000;
const EASY_SHARE = 0.4;
/** Most-linked candidates per origin whose page views we look up. */
const CANDIDATES = 2500;

const ORIGINS = {
  // Hindi-language films from India.
  bollywood: { country: "Q668", language: "Q1568", minLinks: 6 },
  // English-language films from the United States.
  hollywood: { country: "Q30", language: "Q1860", minLinks: 25 },
};

function query({ country, language, minLinks }) {
  return `SELECT ?film ?title ?article (MIN(?y) AS ?year) (MAX(?l) AS ?links) WHERE {
  ?film wdt:P31 wd:Q11424; wdt:P364 wd:${language}; wdt:P495 wd:${country}; wikibase:sitelinks ?l.
  FILTER(?l >= ${minLinks})
  ?film rdfs:label ?title. FILTER(LANG(?title) = "en")
  ?article schema:about ?film; schema:isPartOf <https://en.wikipedia.org/>.
  OPTIONAL { ?film wdt:P577 ?date. BIND(YEAR(?date) AS ?y) }
} GROUP BY ?film ?title ?article`;
}

async function fetchOrigin(name) {
  const url = `${ENDPOINT}?query=${encodeURIComponent(query(ORIGINS[name]))}`;
  console.log(`${name}: asking Wikidata…`);
  const res = await fetch(url, { headers: { Accept: "application/sparql-results+json", "User-Agent": UA }, signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  const json = await res.json();
  return json.results.bindings.map((b) => ({
    title: b.title.value.trim(),
    year: b.year ? Number(b.year.value) : null,
    links: Number(b.links.value),
    article: decodeURIComponent(b.article.value.split("/wiki/")[1]),
  }));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * English Wikipedia views over the last 60 days, 50 articles per request
 * (MediaWiki API, prop=pageviews), following "continue" until every article
 * in the batch has its numbers.
 */
async function viewsFor(articles) {
  const totals = new Map(articles.map((a) => [a.replaceAll("_", " "), 0]));
  let cont = {};
  for (let page = 0; page < 20; page++) {
    const q = new URLSearchParams({ action: "query", prop: "pageviews", titles: articles.map((a) => a.replaceAll("_", " ")).join("|"), format: "json", formatversion: "2", ...cont });
    let json;
    for (let attempt = 0; attempt < 6; attempt++) {
      try {
        const res = await fetch(`https://en.wikipedia.org/w/api.php?${q}`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(30_000) });
        if (res.ok) {
          json = await res.json();
          break;
        }
        await sleep((Number(res.headers.get("retry-after")) || 5) * 1000);
      } catch {
        await sleep(3000 * (attempt + 1));
      }
    }
    if (!json) throw new Error("Wikipedia API did not answer");
    // Titles may come back normalized or redirected; map them back.
    const alias = new Map();
    for (const n of json.query?.normalized ?? []) alias.set(n.to, n.from);
    for (const r of json.query?.redirects ?? []) alias.set(r.to, alias.get(r.from) ?? r.from);
    for (const p of json.query?.pages ?? []) {
      const views = Object.values(p.pageviews ?? {}).reduce((n, v) => n + (v ?? 0), 0);
      const key = totals.has(p.title) ? p.title : alias.get(p.title);
      if (key && totals.has(key)) totals.set(key, Math.max(totals.get(key), views));
    }
    if (!json.continue) break;
    cont = json.continue;
    await sleep(300);
  }
  return totals;
}

async function addViews(rows) {
  for (let i = 0; i < rows.length; i += 50) {
    const batch = rows.slice(i, i + 50);
    const totals = await viewsFor(batch.map((r) => r.article));
    for (const r of batch) r.views = totals.get(r.article.replaceAll("_", " ")) ?? 0;
    if ((i / 50) % 10 === 9) console.log(`  page views: ${Math.min(i + 50, rows.length)} of ${rows.length}`);
    await sleep(300);
  }
}

// Titles an actor can act out: printable, not too long, no trailing "(film)".
const usable = (t) =>
  t.length >= 1 && t.length <= 48 && !/\(|\)|^Q\d+$|\bfilm\b/i.test(t) && /^[\p{L}\p{N} '’:,.!?&\-–]+$/u.test(t);

const out = {};
for (const name of Object.keys(ORIGINS)) {
  const rows = (await fetchOrigin(name)).filter((r) => usable(r.title) && r.year && r.year >= 1930 && r.year <= 2026);
  rows.sort((x, y) => y.links - x.links);
  rows.length = Math.min(rows.length, CANDIDATES);
  await addViews(rows);
  const best = new Map();
  for (const r of rows) {
    const key = r.title.toLowerCase();
    const prev = best.get(key);
    if (!prev || r.views > prev.views) best.set(key, r);
  }
  const top = [...best.values()].sort((a, b) => b.views - a.views || a.title.localeCompare(b.title)).slice(0, PER_ORIGIN);
  const easyCount = Math.round(top.length * EASY_SHARE);
  out[name] = top
    .map((r, i) => [r.title, r.year, i < easyCount ? 1 : 0])
    .sort((a, b) => a[0].localeCompare(b[0]));
  console.log(`${name}: ${rows.length} usable rows, kept ${top.length} (${easyCount} easy)`);
}

writeFileSync(
  new URL("../src/games/charades/movies.json", import.meta.url),
  JSON.stringify({
    source: "Wikidata (CC0), built by scripts/build-charades-movies.mjs",
    format: "[title, year, easy (1|0)]",
    ...out,
  }) + "\n",
);
