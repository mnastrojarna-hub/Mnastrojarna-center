// VE28-11: do HTML CADu zapíše, co stránka stejně stáhne – části programu, výpočetní vlákno, slovník. Prohlížeč je pak žádá
// najednou s HTML; jinak se o nich dozvídá postupně (spustí část, ta teprve žádá další) a na pomalé síti to stojí přes vteřinu.
// Spouští scripts/gen-htaccess.mjs po sestavení `STATIC_EXPORT=1 next build`.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const PAGES = { cs: "cad/index.html", en: "en/cad/index.html", de: "de/cad/index.html" };
const MARK = "data-start";

/** soubory, které vlákno načítá samo (`importScripts`): vstup vlákna z odkazu v klientovi jádra a seznam částí uvnitř vstupu */
function workerFiles(dir, client) {
  const files = readdirSync(dir).filter((f) => f.endsWith(".js"));
  const byId = (id) => files.find((f) => f.startsWith(`${id}.`)) ?? files.find((f) => f.startsWith(`${id}-`));
  const plain = (id) => id.replace(/"/g, "");
  for (const c of client) {
    const id = /new Worker\([\w.]+\(new URL\([\w.]+\+[\w.]+\((\d+|"[\w-]+")\)/.exec(readFileSync(path.join(dir, path.basename(c)), "utf8"))?.[1]; // vlákno má jméno podle souboru (cisla-vlaken.mjs)
    const entry = id && byId(plain(id));
    if (!entry) continue;
    const deps = /\.O\(void 0,\[([\w",-]+)\]/.exec(readFileSync(path.join(dir, entry), "utf8"))?.[1].split(",") ?? [];
    return [entry, ...deps.map((d) => byId(plain(d))).filter(Boolean)].map((f) => `static/chunks/${f}`);
  }
  return null;
}

/** @returns {string[]} popis zápisu (jazyk a počet částí) */
export function preloadStart(out = "out", next = ".next") {
  if (!existsSync(path.join(out, PAGES.cs))) return []; // sestavení bez CADu (zkouška pravidel serveru)
  const manifest = path.join(next, "react-loadable-manifest.json");
  if (!existsSync(manifest)) throw new Error(`[předstažení] chybí ${manifest}`);
  const m = JSON.parse(readFileSync(manifest, "utf8"));
  const of = (k) => {
    if (!m[k]?.files?.length) throw new Error(`[předstažení] v sestavení není „${k}“`);
    return m[k].files;
  };
  const client = of("components/cad/cad-loader.tsx -> @/cad/client");
  const worker = workerFiles(path.join(out, "_next/static/chunks"), client.filter((f) => f.endsWith(".js")));
  if (!worker) throw new Error("[předstažení] v sestavení není výpočetní vlákno jádra");
  const done = [];
  for (const [lang, page] of Object.entries(PAGES)) {
    const file = path.join(out, page);
    const html = readFileSync(file, "utf8");
    if (html.includes(MARK)) continue;
    const dict = lang === "cs" ? [] : of(`cad/i18n/dicts.web.ts -> ./${lang}`);
    const list = [...new Set([...client, ...worker, ...dict, ...of("components/cad/cad-loader.tsx -> ./cad-app")])].map((f) => `/_next/${f}`).filter((u) => !html.includes(`src="${u}"`));
    const links = list.map((u) => `<link rel="preload" as="${u.endsWith(".css") ? "style" : "script"}" href="${u}" ${MARK}=""/>`).join("");
    writeFileSync(file, html.replace("</head>", `${links}</head>`));
    done.push(`${lang}: ${list.length} částí`);
  }
  return done;
}
