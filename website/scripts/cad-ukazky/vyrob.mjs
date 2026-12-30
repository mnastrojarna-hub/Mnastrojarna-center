// Vlna 27 (UK27): výroba ukázkových modelů od nuly. Skript příkazů MCADu → CLI → .mcad → soubor ukázky s předpočítanými
// sítěmi dílů public/cad/ukazky/<název>.mnu. Nejdřív sestavte CLI: node scripts/cad-cli-build.mjs
// Sestavy dostanou i hotové pohledy výkresu <název>.mnv (první otevření výkresu bez výpočtu); --jen-pohledy = jen ty, z hotové .mnu; --jen-vazby = jen plochy vazeb do hotové .mnu.
// Použití: node scripts/cad-ukazky/vyrob.mjs [název …] [--jen-skript] [--jen-zapect] [--jen-pohledy] [--jen-vazby] [--slozka <pracovní složka>]
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { load, WEB } from "../cad-harness/bundle.mjs";

const radky = (soubor) => fs.readFileSync(path.join(import.meta.dirname, soubor), "utf8").split("\n").filter(Boolean);
/** název souboru → příkazy (dokument, který má ukázka otevřít, je v relaci poslední aktivní) */
export const UKAZKY = {
  "postupovy-nastroj": async () => { const m = await import("./nastroj-skript.mjs"); return [...m.dily(), ...m.sestava(), ...m.pohyb(), ...m.vykres()]; },
  prevodovka: async () => { const m = await import("./prevodovka.mjs"); return [...m.skript(), ...m.sestava(), ...m.vykres()]; },
  svarenec: async () => { const m = await import("./svarenec.mjs"); return [...m.svarenec(), ...m.svary(), ...m.obrabeni(), ...m.vykres()]; },
  "plechovy-kryt": async () => radky("kryt.txt"),
  "hridel-prevodovky": async () => { const m = await import("./hridel.mjs"); return [...m.hridel(), ...m.vykres()]; },
};
const arg = process.argv.slice(2), volba = (n) => arg.includes(n);
const iSl = arg.indexOf("--slozka");
const SLOZKA = path.resolve(iSl >= 0 ? arg.splice(iSl, 2)[1] : path.join(os.tmpdir(), "mcad-ukazky"));
const jmena = arg.filter((a) => !a.startsWith("--"));
const CLI = path.join(WEB, "public/cad/cli");
const CIL = path.join(WEB, "public/cad/ukazky");

async function pohledy(n) {
  const { bakeSheetsOf } = await load("example-bake.ts");
  const p = await bakeSheetsOf(WEB, new Uint8Array(fs.readFileSync(path.join(CIL, `${n}.mnu`))));
  if (p.diff.length) { console.log(`${n}: přehraný list se liší od jádra:\n  ${p.diff.join("\n  ")}`); process.exit(1); }
  fs.writeFileSync(path.join(CIL, `${n}.mnv`), p.bytes);
  console.log(`${n}.mnv ${(p.bytes.length / 1e6).toFixed(2)} MB · jádro ${(p.ms / 1000).toFixed(0)} s · přehrání ${(p.replayMs / 1000).toFixed(2)} s`);
}

if (import.meta.main) {
  fs.mkdirSync(SLOZKA, { recursive: true });
  fs.mkdirSync(CIL, { recursive: true });
  for (const n of jmena.length ? jmena : Object.keys(UKAZKY)) {
    const txt = path.join(SLOZKA, `${n}.txt`), out = path.join(SLOZKA, n);
    if (volba("--jen-pohledy")) { await pohledy(n); continue; }
    if (volba("--jen-vazby")) {
      const { bakeMateFacesOf } = await load("example-bake.ts");
      const r = await bakeMateFacesOf(WEB, new Uint8Array(fs.readFileSync(path.join(CIL, `${n}.mnu`))));
      fs.writeFileSync(path.join(CIL, `${n}.mnu`), r.bytes);
      console.log(`${n}.mnu ${(r.bytes.length / 1e6).toFixed(2)} MB · ploch vazeb ${r.faces}`);
      continue;
    }
    if (!volba("--jen-zapect")) {
      fs.writeFileSync(txt, (await UKAZKY[n]()).join("\n") + "\n");
      if (volba("--jen-skript")) continue;
      const mcad = path.join(CLI, JSON.parse(fs.readFileSync(path.join(CLI, "latest.json"), "utf8")).version, "mcad.mjs");
      fs.rmSync(out, { recursive: true, force: true });
      const r = spawnSync(process.execPath, [mcad, "run", txt, "--out", out, "--formats", "mcad", "--full", "--timeout", "2400", "--max-mem", "6000"], { encoding: "utf8", maxBuffer: 1 << 28 });
      fs.writeFileSync(path.join(SLOZKA, `${n}.log`), r.stdout + r.stderr);
      if (r.status === null || !fs.existsSync(out)) { console.log(`${n}: CLI skončilo ${r.signal ?? r.status}`); process.exit(1); }
      const chyby = r.stdout.split("\n").filter((l) => /^[✗⚠]/.test(l));
      console.log(`${n}: ${chyby.length ? `\n  ${chyby.map((l) => l.slice(0, 260)).join("\n  ")}` : "bez výhrad"}`);
      if (chyby.some((l) => l.startsWith("✗"))) process.exit(1);
    }
    const f = fs.readdirSync(out).find((x) => x.endsWith(".mcad"));
    const raw = fs.readFileSync(path.join(out, f)); // velký projekt je od VE28-12 zabalený
    const doc = JSON.parse((raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw) : raw).toString("utf8"));
    const { bake } = await load("example-bake.ts");
    const b = await bake(WEB, doc.doc ?? doc);
    fs.writeFileSync(path.join(CIL, `${n}.mnu`), b.bytes);
    console.log(`${n}.mnu ${(b.bytes.length / 1e6).toFixed(2)} MB · dílů ${b.parts.length} · instancí ${b.leaves.length || 1}`);
    if (b.leaves.length) await pohledy(n);
  }
}
