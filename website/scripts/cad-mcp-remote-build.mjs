#!/usr/bin/env node
/**
 * Svazek vzdáleného MCP serveru MCADu pro Supabase Edge Functions (vlna 27, PL26-01).
 *
 *   node scripts/cad-mcp-remote-build.mjs [--out public/cad/mcp] [--fn <složka funkce>] [--quiet]
 *
 * Vstup je src/cad/w27mcp/server.ts, tedy tentýž parser, lint, jádro 2D výkresu a nápověda jako v MCADu. Aby se svazek vešel do limitu
 * nástěnky Supabase (5 MB) a rychle startoval:
 *  – knihovny jádra a formátů (replicad, jspdf, pdf.js, acad-ts…) nahradí prázdná náhrada, která vyhodí MCAD_NO_KERNEL;
 *  – dynamické importy (soubory DWG / DXF / PDF) nahradí odmítnutý Promise s týmž textem – kontrola zápisu takový příkaz
 *    označí „provede až MCAD“, nikdy chybou ani úspěchem;
 *  – ze slovníků en / de zůstanou jen klíče, které se v kódu svazku vyskytují, a jsou stlačené.
 *
 * Výstup (generuje se v prebuild, není v gitu):
 *   server.mjs    svazek s exportem makeServer
 *   vlozit.txt    celá funkce k vložení do nástěnky Supabase (krátký soubor, server.mjs načte z webu)
 *   version.json  { version, bytes, sha256 }
 * S `--fn` navíc doplní do kopie složky funkce (supabase-cad/functions/mcad-mcp) svazek a verzi pro nasazení přes CLI.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import zlib from "node:zlib";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "src");
const ENTRY = path.join(SRC, "cad/w27mcp/server.ts");
/** limit Supabase je 5 MB včetně režie: 4,67 mil. B prošlo, 4,78 mil. B server odmítl (413) – strop musí být pod tím */
export const MAX_BYTES = 4_500_000;
export const PUBLIC_URL = "https://www.mnastrojarna.cz/cad/mcp/server.mjs";
const STUB = /^(replicad|replicad-opencascadejs|jspdf|html2canvas|canvg|dompurify|pako|pdfjs-dist|@node-projects\/acad-ts|three|occt-import-js|gsap)(\/|$)/;
const DYN = "mcad-no-kernel";

/** všechny řetězce kódu (literály a šablony) – klíče slovníku, které svazek může použít */
function stringsOf(ast, out) {
  const walk = (n) => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) return n.forEach(walk);
    if (n.type === "Literal" && typeof n.value === "string") out.add(n.value);
    else if (n.type === "TemplateElement" && n.value) out.add(n.value.cooked ?? n.value.raw);
    for (const k in n) if (k !== "type" && k !== "start" && k !== "end") walk(n[k]);
  };
  walk(ast);
}

/**
 * Texty (návod pro agenty, dokumentace, hlášky) od 30 znaků se ve svazku nahradí odkazem do seznamu, který se stlačí se slovníky.
 * Šablona s `${…}` zůstane, vymění se jen její dlouhé textové úseky.
 */
function liftTexts(code, ast, min = 30) {
  const texts = [];
  const index = new Map();
  const cuts = [];
  const lift = (n, value, wrap) => {
    if (typeof value !== "string" || value.length < min) return;
    let at = index.get(value);
    if (at === undefined) index.set(value, (at = texts.push(value) - 1));
    cuts.push({ from: n.start, to: n.end, to_: wrap(`__mT[${at}]`) });
  };
  const walk = (n, key) => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) return n.forEach((x) => walk(x, key));
    if (n.type === "TaggedTemplateExpression" || n.type === "ExpressionStatement" && n.directive) return;
    if (n.type === "Literal" && key !== "key" && key !== "source") lift(n, n.value, (x) => ` ${x}`);
    else if (n.type === "TemplateLiteral" && !n.expressions.length) return lift(n, n.quasis[0].value.cooked, (x) => ` ${x}`);
    else if (n.type === "TemplateLiteral")
      for (const q of n.quasis) {
        // meze úseku bez oddělovačů – ověří se shodou se zdrojovým textem
        const at = [0, 1, 2].map((d) => q.start + d).find((a) => code.startsWith(q.value.raw, a));
        if (at !== undefined) lift({ start: at, end: at + q.value.raw.length }, q.value.cooked, (x) => `\${${x}}`);
      }
    for (const k in n) if (k !== "type" && k !== "start" && k !== "end" && !(k === "quasis" || (k === "key" && !n.computed))) walk(n[k], k);
  };
  walk(ast, "");
  let out = "";
  let pos = 0;
  for (const c of cuts.sort((a, b) => a.from - b.from)) {
    out += code.slice(pos, c.from) + c.to_;
    pos = c.to;
  }
  return { code: out + code.slice(pos), texts };
}

export async function bundleRemote(o = {}) {
  const require = createRequire(path.join(ROOT, "package.json"));
  const at = (m) => pathToFileURL(require.resolve(m)).href;
  const { rolldown } = await import(at("rolldown"));
  const { parseAst } = await import(at("rolldown/parseAst"));
  const dictFile = (id) => /[\\/]cad[\\/]i18n[\\/](en|de)\.ts$/.test(id);
  const run = async (dicts) => {
    /** jméno exportu náhrady ← všechna jména, která si kód ze stubovaných knihoven bere */
    const names = new Map();
    const add = (lib, n) => /^[\w$]+$/.test(n) && (names.get(lib) ?? names.set(lib, new Set()).get(lib)).add(n);
    for (const f of walkTs(SRC)) {
      const text = fs.readFileSync(f, "utf8");
      for (const m of text.matchAll(/import\s+(?!type\b)(?:[\w$]+\s*,\s*)?\{([^}]*)\}\s*from\s*"([^"]+)"/g)) if (STUB.test(m[2])) for (const x of m[1].split(",")) add(m[2], x.trim().replace(/^type\s+.*/, "").split(/\s+as\s+/)[0].trim());
    }
    // `import * as r from "replicad"` s rozebráním jmen: všechny skutečné exporty knihovny
    const rep = fs.readFileSync(path.join(ROOT, "node_modules/replicad/dist/replicad.js"), "utf8");
    for (const x of (/export\s*\{([^}]*)\}\s*;?\s*(?:\/\/.*)?\s*$/.exec(rep)?.[1] ?? "").split(",")) add("replicad", x.trim().split(/\s+as\s+/).pop().trim());
    const b = await rolldown({
      input: ENTRY,
      platform: "browser",
      cwd: ROOT,
      logLevel: "silent",
      resolve: { alias: { "@": SRC } },
      external: (id) => id === DYN || id.startsWith("node:"),
      plugins: [
        {
          name: "mcad-remote",
          resolveId: (id) => (STUB.test(id) ? `\0stub:${id}` : null),
          resolveDynamicImport: () => ({ id: DYN, external: true }),
          load(id) {
            if (id.startsWith("\0stub:")) return { code: `const f=function(){throw new Error("MCAD_NO_KERNEL")};export default f;${[...(names.get(id.slice(6)) ?? [])].filter((n) => n !== "default").map((n) => `export const ${n}=function(){throw new Error("MCAD_NO_KERNEL")};`).join("")}`, moduleType: "js" };
            const d = dicts && dictFile(id) ? dicts.get(path.basename(id, ".ts")) : null;
            return d ? { code: d, moduleType: "ts" } : null;
          },
        },
      ],
    });
    const r = await b.generate({ format: "esm", codeSplitting: false, minify: !!dicts });
    await b.close?.();
    const chunk = r.output.find((x) => x.type === "chunk" && x.isEntry);
    if (r.output.filter((x) => x.type === "chunk").length !== 1) throw new Error("svazek má mít jediný soubor");
    return { code: chunk.code, modules: Object.keys(chunk.modules), sizes: Object.entries(chunk.modules).map(([k, m]) => [m.renderedLength, k]), imports: chunk.imports };
  };
  // 1. průchod: které řetězce kód svazku (bez slovníků) obsahuje
  const first = await run(new Map([["en", stubDict("en")], ["de", stubDict("de")]]));
  const used = new Set();
  stringsOf(parseAst(first.code), used);
  // 2. průchod: slovníky jen s použitými klíči
  const pruned = new Map();
  const packed = {};
  for (const lang of ["en", "de"]) {
    const src = fs.readFileSync(path.join(SRC, `cad/i18n/${lang}.ts`), "utf8");
    const obj = await dictOf(src);
    const keep = Object.fromEntries(Object.entries(obj.value).filter(([k]) => used.has(k)));
    pruned.set(lang, `${obj.head}(globalThis as any).__mcadDict.${lang};`);
    packed[lang] = keep;
  }
  const res = await run(pruned);
  const lifted = liftTexts(res.code, parseAst(res.code));
  let code = lifted.code.replace(new RegExp(`import\\((["'\`])${DYN}\\1\\)`, "g"), 'Promise.reject(new Error("MCAD_NO_KERNEL"))');
  const bad = [...code.matchAll(/(?:^|[;}\s])import\s*(?:[\w{*][^;"']*from\s*)?["'`]([^"'`\n]+)["'`]/g)].map((m) => m[1]);
  if (res.imports.filter((x) => x !== DYN).length || code.includes(DYN)) throw new Error(`svazek nesmí nic importovat: ${[...res.imports, ...bad].slice(0, 5).join(", ")}`);
  // hostitel bez `process` (Edge runtime): kód čte jen nepovinné proměnné prostředí
  // slovníky a dlouhé texty stlačené (na třetinu) – rozbalí se jednou při startu
  // český klíč je uložený jednou pro oba jazyky a překlady leží hned u něj (menší a lépe se stlačí)
  const rows = [...new Set([...Object.keys(packed.en), ...Object.keys(packed.de)])].map((k) => [k, packed.en[k] ?? 0, packed.de[k] ?? 0]);
  // text, který je zároveň klíčem slovníku, je v seznamu jen číslem řádku
  const rowOf = new Map(rows.map(([k], i) => [k, i]));
  const z = zlib.deflateRawSync(Buffer.from(JSON.stringify({ d: rows, t: lifted.texts.map((t) => rowOf.get(t) ?? t) })), { level: 9 }).toString("base64");
  code = [
    "globalThis.process??={env:{}};globalThis.process.env??={};",
    `{const x=JSON.parse(await new Response(new Blob([Uint8Array.from(atob("${z}"),c=>c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text());const d=i=>Object.fromEntries(x.d.flatMap(r=>r[i]===0?[]:[[r[0],r[i]]]));globalThis.__mcadDict={en:d(1),de:d(2)};globalThis.__mcadText=x.t.map(t=>typeof t==="number"?x.d[t][0]:t)}var __mT=globalThis.__mcadText;`,
    code,
  ].join("\n");
  const sha = crypto.createHash("sha256").update(code).digest("hex");
  const out = { code, sha256: sha, version: `0.1.0-${sha.slice(0, 8)}`, modules: res.modules, sizes: res.sizes, bytes: Buffer.byteLength(code) };
  if (out.bytes > MAX_BYTES) throw new Error(`svazek má ${out.bytes} B, limit nástěnky Supabase je 5 MB`);
  if (o.log) o.log(`mcp-remote ${out.version}: ${(out.bytes / 1048576).toFixed(2)} MB, ${out.modules.length} modulů`);
  return out;
}

function* walkTs(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walkTs(p);
    else if (/\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) yield p;
  }
}
/** slovník je soubor `export const xx: … = { … };` */
async function dictOf(src) {
  const i = src.search(/export const \w+/);
  const eq = src.indexOf("=", i);
  const body = src.slice(eq + 1).trim().replace(/;?\s*$/, "");
  return { head: src.slice(i, eq + 1), value: new Function(`return (${body})`)() };
}
const stubDict = (lang) => {
  const src = fs.readFileSync(path.join(SRC, `cad/i18n/${lang}.ts`), "utf8");
  const i = src.search(/export const \w+/);
  return `${src.slice(i, src.indexOf("=", i) + 1)}{};`;
};

/** krátký soubor funkce k vložení do nástěnky Supabase */
export const pasteFile = (version) => `// MCAD – vzdálený MCP server (verze ${version}). Celý tento soubor vložte do funkce „mcad-mcp“ v Supabase projektu MCAD.
// Nastavení funkce: vypnout „Verify JWT“ (server je veřejný a žádné tajné údaje nemá). Postup: supabase-cad/MCP-NASAZENI.md
import { makeServer } from "${PUBLIC_URL}?v=${version}";

const runtime = (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime;
Deno.serve(makeServer({ version: "${version}", ...(runtime ? { waitUntil: (p: Promise<unknown>) => runtime.waitUntil(p) } : {}) }));
`;

export async function buildRemote({ out = path.join(ROOT, "public/cad/mcp"), fn, log } = {}) {
  const b = await bundleRemote({ log });
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "server.mjs"), b.code);
  fs.writeFileSync(path.join(out, "vlozit.txt"), pasteFile(b.version));
  fs.writeFileSync(path.join(out, "version.json"), JSON.stringify({ version: b.version, bytes: b.bytes, sha256: b.sha256 }) + "\n");
  if (fn) {
    fs.writeFileSync(path.join(fn, "server.mjs"), b.code);
    fs.writeFileSync(path.join(fn, "version.mjs"), `export default ${JSON.stringify(b.version)};\n`);
  }
  return b;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (n) => (process.argv.includes(n) ? path.resolve(process.argv[process.argv.indexOf(n) + 1]) : undefined);
  await buildRemote({ out: arg("--out"), fn: arg("--fn"), log: process.argv.includes("--quiet") ? undefined : (l) => console.log(l) });
}
