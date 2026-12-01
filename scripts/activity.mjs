// Renders assets/activity-light.svg and assets/activity-dark.svg from real GitHub data.
// Runs daily via .github/workflows/activity.yml. No dependencies (Node 20+).
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const LOGIN = process.env.GH_LOGIN || "Aryan-Who-Codes";
const TOKEN = process.env.GITHUB_TOKEN;
const font = (f) => readFileSync(new URL(`./fonts/${f}`, import.meta.url)).toString("base64");
const FONTS = `@font-face{font-family:A9;src:url(data:font/woff2;base64,${font("a900.woff2")}) format("woff2")}
@font-face{font-family:JB;font-weight:600;src:url(data:font/woff2;base64,${font("jb600.woff2")}) format("woff2")}
@font-face{font-family:JB;font-weight:500;src:url(data:font/woff2;base64,${font("jb500.woff2")}) format("woff2")}`;

const THEMES = {
  light: { bg: "#F3F1EC", panel: "#FFFFFF", ink: "#16152B", mut: "#5A5D66", pri: "#4636D9", acc: "#FFB08A", line: "#E7E5EE", empty: "#ECEAE4" },
  dark: { bg: "#0D1117", panel: "#161B22", ink: "#F0F6FC", mut: "#9198A1", pri: "#8B7CFF", acc: "#FFB08A", line: "#2A313B", empty: "#1F262F" },
};

async function fetchData() {
  if (process.env.MOCK) return mock();
  const query = `query($login:String!){user(login:$login){
    contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{date contributionCount}}}}
    repositories(first:100,ownerAffiliations:OWNER,isFork:false,privacy:PUBLIC){nodes{languages(first:6,orderBy:{field:SIZE,direction:DESC}){edges{size node{name}}}}}}}`;
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables: { login: LOGIN } }),
  });
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  const u = json.data.user;
  const days = u.contributionsCollection.contributionCalendar.weeks.flatMap((w) => w.contributionDays);
  const langs = {};
  for (const r of u.repositories.nodes) for (const e of r.languages.edges) langs[e.node.name] = (langs[e.node.name] || 0) + e.size;
  return { total: u.contributionsCollection.contributionCalendar.totalContributions, days, langs };
}

function mock() {
  const days = []; const now = new Date();
  for (let i = 364; i >= 0; i--) { const d = new Date(now - i * 864e5); const r = Math.random();
    days.push({ date: d.toISOString().slice(0, 10), contributionCount: r < 0.35 ? 0 : Math.floor(r * r * 14) }); }
  return { total: days.reduce((a, d) => a + d.contributionCount, 0), days, langs: { TypeScript: 62, JavaScript: 21, CSS: 9, Python: 5, Dart: 3 } };
}

function streaks(days) {
  let longest = 0, run = 0;
  for (const d of days) { run = d.contributionCount > 0 ? run + 1 : 0; longest = Math.max(longest, run); }
  let current = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    if (days[i].contributionCount > 0) current++;
    else if (i === days.length - 1) continue; // today may not have activity yet
    else break;
  }
  return { longest, current };
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");

function render(t, data) {
  const c = THEMES[t]; const W = 880, H = 260;
  const weeks = 26, cell = 13, gap = 3.5;
  const recent = data.days.slice(-weeks * 7);
  const max = Math.max(1, ...recent.map((d) => d.contributionCount));
  const level = (n) => (n === 0 ? 0 : Math.min(4, Math.ceil((n / max) * 4)));
  const op = [0, 0.3, 0.55, 0.8, 1];
  let cells = "";
  recent.forEach((d, i) => {
    const x = 32 + Math.floor(i / 7) * (cell + gap), y = 70 + (i % 7) * (cell + gap), l = level(d.contributionCount);
    const fill = l === 0 ? c.empty : c.pri;
    cells += `<rect class="c" style="animation-delay:${(Math.floor(i / 7) * 0.03).toFixed(2)}s" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3" fill="${fill}" fill-opacity="${l === 0 ? 1 : op[l]}"><title>${d.date}: ${d.contributionCount}</title></rect>`;
  });
  const s = streaks(data.days);
  const langs = Object.entries(data.langs).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const lsum = langs.reduce((a, [, v]) => a + v, 0) || 1;
  const palette = [c.pri, c.acc, c.ink, c.mut];
  let bx = 520, bar = "", legend = "";
  langs.forEach(([name, v], i) => {
    const w = (v / lsum) * 328;
    bar += `<rect x="${bx.toFixed(1)}" y="172" width="${Math.max(w - 2, 2).toFixed(1)}" height="10" rx="3" fill="${palette[i]}" fill-opacity="${i === 3 ? 0.6 : 1}"/>`;
    bx += w;
    const lx = 524 + (i % 2) * 170, ly = 208 + Math.floor(i / 2) * 20;
    legend += `<circle cx="${lx}" cy="${ly}" r="4.5" fill="${palette[i]}" fill-opacity="${i === 3 ? 0.6 : 1}"/><text x="${lx + 11}" y="${ly + 4.5}" font-family="JB" font-weight="500" font-size="12" fill="${c.mut}">${esc(name)} ${Math.round((v / lsum) * 100)}%</text>`;
  });
  const stat = (x, n, label) => `<text x="${x}" y="122" font-family="A9" font-size="34" letter-spacing="-1.4" fill="${c.ink}">${n}</text><text x="${x}" y="146" font-family="JB" font-weight="500" font-size="12.5" fill="${c.mut}">${label}</text>`;
  const updated = new Date().toISOString().slice(0, 10);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="GitHub activity: ${data.total} contributions in the last year, longest streak ${s.longest} days, current streak ${s.current} days. Top languages: ${langs.map(([n]) => n).join(", ")}.">
<style>${FONTS}@keyframes in{from{opacity:0;transform:scale(.4)}to{opacity:1;transform:none}}.c{transform-box:fill-box;transform-origin:center;opacity:0;animation:in .35s ease forwards}@keyframes live{0%,100%{opacity:1}50%{opacity:.25}}.lv{animation:live 1.6s ease-in-out infinite}@media (prefers-reduced-motion:reduce){.c{animation:none;opacity:1}.lv{animation:none}}</style>
<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="16" fill="${c.panel}" stroke="${c.line}" stroke-width="1.5"/>
<text x="32" y="44" font-family="JB" font-weight="600" font-size="14" fill="${c.pri}">last 26 weeks</text>
<circle class="lv" cx="${W - 190}" cy="39" r="4.5" fill="#22A35A"/><text x="${W - 178}" y="44" font-family="JB" font-weight="600" font-size="13" fill="${c.mut}">live · ${updated}</text>
${cells}
<line x1="490" y1="70" x2="490" y2="220" stroke="${c.line}" stroke-width="1.5"/>
${stat(520, data.total, "contributions")}${stat(668, s.longest + "d", "best streak")}${stat(772, s.current + "d", "streak now")}
${bar}${legend}
</svg>`;
}

const data = await fetchData();
mkdirSync(new URL("../assets/", import.meta.url), { recursive: true });
for (const t of ["light", "dark"]) writeFileSync(new URL(`../assets/activity-${t}.svg`, import.meta.url), render(t, data));
console.log(`activity panel updated: ${data.total} contributions`);
