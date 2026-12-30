/** Jen pro testy: co se na webu stáhne se vstupním souborem – běhové importy na začátku souborů i s náhradami z scripts/rezy-startu.mjs. */
import fs from "node:fs";
import path from "node:path";
// @ts-expect-error – sestavovací skript bez typů
import { cutOf } from "../../../scripts/rezy-startu.mjs";

export const SRC = path.resolve(__dirname, "../..");
const file = (base: string): string | null => [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find((f) => fs.existsSync(f) && fs.statSync(f).isFile()) ?? null;
const bare = (f: string) => path.relative(SRC, f).replace(/\\/g, "/").replace(/\.tsx?$/, "");

export type Import = { names: string; from: string; to: string | null };
/** importy souboru; `to` = soubor po náhradě (balíčky null, `replicad` má náhradu) */
export function importsOf(f: string, web = true): Import[] {
  const out: Import[] = [];
  for (const m of fs.readFileSync(f, "utf8").matchAll(/^(?:import|export)\s+(?!type\b)([^;"]*?\sfrom\s+)?"([^"]+)"/gm)) {
    const names = (m[1] ?? "").replace(/\sfrom\s+$/, "").trim();
    const list = /^\{([^}]*)\}$/.exec(names);
    if (list && list[1].split(",").map((x) => x.trim()).filter(Boolean).every((x) => x.startsWith("type "))) continue;
    const base = m[2].startsWith("@/") ? path.join(SRC, m[2].slice(2)) : m[2].startsWith(".") ? path.resolve(path.dirname(f), m[2]) : null;
    const to = base && file(base);
    if (base && !to) continue;
    const cut: string | null = web ? cutOf(bare(f), to ? bare(to) : m[2]) : null;
    out.push({ names, from: to ? bare(to) : m[2], to: cut ? file(path.join(SRC, cut)) : to?.replace(/\/i18n\/dicts\.ts$/, web ? "/i18n/dicts.web.ts" : "$&") ?? null }); // slovníky: next.config.mjs
  }
  return out;
}

/** soubor → kdo ho přivedl */
export function startFiles(entry: string): Map<string, string> {
  const first = path.join(SRC, entry);
  const from = new Map<string, string>([[first, ""]]);
  const queue = [first];
  for (let f = queue.pop(); f; f = queue.pop())
    for (const { to } of importsOf(f))
      if (to && !from.has(to)) {
        from.set(to, f);
        queue.push(to);
      }
  return from;
}

/** řetěz importů od vstupu k souboru; prázdný = při startu se nestahuje */
export function chainTo(from: Map<string, string>, f: string): string[] {
  const chain: string[] = [];
  for (let x = path.join(SRC, f); x && from.has(x); x = from.get(x)!) chain.push(bare(x));
  return chain;
}
