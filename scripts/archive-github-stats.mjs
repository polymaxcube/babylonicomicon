/**
 * Archives GitHub repository metrics (stars, forks, watchers, and — when TRAFFIC_TOKEN
 * with repo/administration:read scope is provided — 14-day rolling clones, unique cloners,
 * views, unique visitors, and top referrers) into a deduplicated lifetime history JSON
 * and human-readable Markdown dashboard.
 *
 * Designed to run on a dedicated `stats` branch via `.github/workflows/archive-stats.yml`
 * so `main` stays clean for template users.
 */
import fs from "node:fs";
import path from "node:path";

const API_BASE = "https://api.github.com";

export function mergeDailySeries(existing = [], incoming = []) {
  const byDate = new Map();
  for (const row of existing) {
    if (!row?.date) continue;
    byDate.set(row.date, {
      date: row.date,
      count: Number(row.count) || 0,
      uniques: Number(row.uniques) || 0,
    });
  }
  for (const row of incoming) {
    const date = String(row.timestamp || row.date || "").slice(0, 10);
    if (!date) continue;
    const prev = byDate.get(date);
    const count = Number(row.count) || 0;
    const uniques = Number(row.uniques) || 0;
    byDate.set(date, {
      date,
      count: prev ? Math.max(prev.count, count) : count,
      uniques: prev ? Math.max(prev.uniques, uniques) : uniques,
    });
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function mergeReferrers(existing = [], incoming = []) {
  const byRef = new Map();
  for (const r of existing) {
    if (!r?.referrer) continue;
    byRef.set(r.referrer, {
      referrer: r.referrer,
      peak14dCount: Number(r.peak14dCount ?? r.count) || 0,
      peak14dUniques: Number(r.peak14dUniques ?? r.uniques) || 0,
      lastSeen: r.lastSeen || "",
    });
  }
  const today = new Date().toISOString().slice(0, 10);
  for (const r of incoming) {
    if (!r?.referrer) continue;
    const prev = byRef.get(r.referrer);
    const count = Number(r.count) || 0;
    const uniques = Number(r.uniques) || 0;
    byRef.set(r.referrer, {
      referrer: r.referrer,
      peak14dCount: prev ? Math.max(prev.peak14dCount, count) : count,
      peak14dUniques: prev ? Math.max(prev.peak14dUniques, uniques) : uniques,
      lastSeen: today,
    });
  }
  return [...byRef.values()].sort((a, b) => b.peak14dCount - a.peak14dCount);
}

export function buildStatsMarkdown(repo, history) {
  const latest = history.snapshots[history.snapshots.length - 1] ?? {
    date: new Date().toISOString().slice(0, 10),
    stars: 0,
    forks: 0,
    watchers: 0,
    openIssues: 0,
  };
  const totalClones = history.dailyClones.reduce((sum, d) => sum + d.count, 0);
  const totalViews = history.dailyViews.reduce((sum, d) => sum + d.count, 0);
  const sumDailyUniqueCloners = history.dailyClones.reduce((sum, d) => sum + d.uniques, 0);
  const sumDailyUniqueVisitors = history.dailyViews.reduce((sum, d) => sum + d.uniques, 0);

  const lines = [
    `# Babylonicomicon — Lifetime Usage Statistics`,
    ``,
    `> Auto-archived by \`.github/workflows/archive-stats.yml\` for **${repo}** (last updated \`${history.updatedAt}\`).`,
    ``,
    `## Lifetime Summary`,
    ``,
    `| Metric | Value |`,
    `|---|---:|`,
    `| Stars | **${latest.stars.toLocaleString("en-US")}** |`,
    `| Forks | **${latest.forks.toLocaleString("en-US")}** |`,
    `| Watchers / Subscribers | **${latest.watchers.toLocaleString("en-US")}** |`,
    `| Lifetime Clones (sum of daily) | **${totalClones.toLocaleString("en-US")}** |`,
    `| Lifetime Daily-Unique Cloners | **${sumDailyUniqueCloners.toLocaleString("en-US")}** |`,
    `| Lifetime Views (sum of daily) | **${totalViews.toLocaleString("en-US")}** |`,
    `| Lifetime Daily-Unique Visitors | **${sumDailyUniqueVisitors.toLocaleString("en-US")}** |`,
    `| Traffic API Status | ${history.trafficEnabled ? "Active (`TRAFFIC_TOKEN` configured)" : "Stars/Forks only — add `TRAFFIC_TOKEN` repo secret to archive clones & views"} |`,
    ``,
  ];

  if (history.referrers.length > 0) {
    lines.push(`## Top Referrers (Peak 14-Day Windows)`, ``, `| Source | Peak 14d Views | Peak 14d Uniques | Last Seen |`, `|---|---:|---:|---|`);
    for (const r of history.referrers.slice(0, 15)) {
      lines.push(`| \`${r.referrer}\` | ${r.peak14dCount} | ${r.peak14dUniques} | ${r.lastSeen} |`);
    }
    lines.push(``);
  }

  const recentDates = new Set([
    ...history.dailyClones.slice(-30).map((d) => d.date),
    ...history.dailyViews.slice(-30).map((d) => d.date),
  ]);
  const sortedDates = [...recentDates].sort((a, b) => b.localeCompare(a));
  if (sortedDates.length > 0) {
    const cloneMap = new Map(history.dailyClones.map((d) => [d.date, d]));
    const viewMap = new Map(history.dailyViews.map((d) => [d.date, d]));
    lines.push(`## Recent Daily Traffic (Last 30 Recorded Days)`, ``, `| Date | Clones | Unique Cloners | Views | Unique Visitors |`, `|---|---:|---:|---:|---:|`);
    for (const date of sortedDates) {
      const c = cloneMap.get(date) ?? { count: 0, uniques: 0 };
      const v = viewMap.get(date) ?? { count: 0, uniques: 0 };
      lines.push(`| ${date} | ${c.count} | ${c.uniques} | ${v.count} | ${v.uniques} |`);
    }
    lines.push(``);
  }

  lines.push(`## Recent Snapshots`, ``, `| Date | Stars | Forks | Watchers | Open Issues |`, `|---|---:|---:|---:|---:|`);
  for (const snap of history.snapshots.slice(-20).reverse()) {
    lines.push(`| ${snap.date} | ${snap.stars} | ${snap.forks} | ${snap.watchers} | ${snap.openIssues} |`);
  }
  lines.push(``);
  return lines.join("\n");
}

async function ghGet(url, token) {
  const res = await fetch(url, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "babylonicomicon-stats-archiver",
    },
  });
  if (!res.ok) {
    const text = await res.text();
    const err = new Error(`GitHub API ${res.status} on ${url}: ${text}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

async function main() {
  const repo = process.env.GITHUB_REPOSITORY;
  const outDir = process.env.STATS_OUT_DIR || ".";
  const baseToken = (process.env.GITHUB_TOKEN || "").trim();
  const trafficToken = (process.env.TRAFFIC_TOKEN || "").trim() || baseToken;

  if (!repo || !baseToken) {
    throw new Error("GITHUB_REPOSITORY and GITHUB_TOKEN environment variables are required.");
  }

  const historyPath = path.join(outDir, "history.json");
  const readmePath = path.join(outDir, "README.md");

  let history = {
    repo,
    updatedAt: "",
    trafficEnabled: false,
    snapshots: [],
    dailyClones: [],
    dailyViews: [],
    referrers: [],
  };
  if (fs.existsSync(historyPath)) {
    try {
      history = { ...history, ...JSON.parse(fs.readFileSync(historyPath, "utf8")) };
    } catch {
      // start fresh if corrupted
    }
  }

  const repoData = await ghGet(`${API_BASE}/repos/${repo}`, baseToken);
  const today = new Date().toISOString().slice(0, 10);
  const snap = {
    date: today,
    stars: Number(repoData.stargazers_count) || 0,
    forks: Number(repoData.forks_count) || 0,
    watchers: Number(repoData.subscribers_count) || 0,
    openIssues: Number(repoData.open_issues_count) || 0,
  };

  const existingSnapIdx = history.snapshots.findIndex((s) => s.date === today);
  if (existingSnapIdx >= 0) history.snapshots[existingSnapIdx] = snap;
  else history.snapshots.push(snap);
  history.snapshots.sort((a, b) => a.date.localeCompare(b.date));

  try {
    const [clones, views, referrers] = await Promise.all([
      ghGet(`${API_BASE}/repos/${repo}/traffic/clones`, trafficToken),
      ghGet(`${API_BASE}/repos/${repo}/traffic/views`, trafficToken),
      ghGet(`${API_BASE}/repos/${repo}/traffic/popular/referrers`, trafficToken),
    ]);
    history.dailyClones = mergeDailySeries(history.dailyClones, clones.clones || []);
    history.dailyViews = mergeDailySeries(history.dailyViews, views.views || []);
    history.referrers = mergeReferrers(history.referrers, Array.isArray(referrers) ? referrers : []);
    history.trafficEnabled = true;
  } catch (err) {
    if (err?.status === 403 || err?.status === 401) {
      console.warn(
        `[archive-stats] Traffic API returned ${err.status}: ${err.message} (hasCustomTrafficToken=${Boolean((process.env.TRAFFIC_TOKEN || "").trim())}). Archiving stars/forks/watchers only for now.`
      );
      history.trafficEnabled = false;
    } else {
      throw err;
    }
  }

  history.repo = repo;
  history.updatedAt = new Date().toISOString();

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(historyPath, JSON.stringify(history, null, 2) + "\n", "utf8");
  fs.writeFileSync(readmePath, buildStatsMarkdown(repo, history), "utf8");
  console.log(`[archive-stats] Updated ${historyPath} and ${readmePath} (trafficEnabled=${history.trafficEnabled})`);
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, "/")}` || process.argv[1]?.endsWith("archive-github-stats.mjs")) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
