/**
 * Druhá obranná linie proti obejití MCADu (vlna 25 kolo 4, stopa hook2 – nález A16 z ver3): nezávislá na háku agent kitu,
 * funguje i pro Codex, ChatGPT a jiné hostitele bez háku.
 *
 * Každý soubor, který MCAD zapíše do výstupní složky CLI / MCP (`CliFileSink.write` / `writeFixed`, `mcad start`, relace
 * MCP), se zapíše do ZÁZNAMU VÝSTUPŮ `<out>/.mcad-vystupy.json` s otiskem SHA-256. `předat` (engine/ops/handover.ts přes
 * `host.outScan`) a `mcad end` projdou výstupní složku zakázky: každý soubor CADu nebo výkresu (podle přípony i podle
 * hlavičky obsahu – STEP / PDF / SVG / DXF / STL / IGES / BREP), jehož otisk v záznamu není, vznikl mimo MCAD → předání
 * BLOKOVÁNO a hlášení `bypass.suspected` (jen počet a přípony, nikdy názvy ani obsah).
 *
 * Hranice: záznam je soubor ve složce agenta – agent bez háku ho může vědomě podvrhnout (spočítat SHA-256 a zapsat JSON).
 * To už není „omyl“ ani tiché obejití; štítek původu ve STEP / PDF a `mcad overit` (přehrání deníku) zůstávají. Hák kitu
 * zápis záznamu odmítá (TAMPER).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { signOutput, trustedOutputs, vaultRecordOutput } from "../w25obejit18/out-trust";
import { noteBug } from "../w28hlaseni/quiet"; // kolo 18 (obejit, OB18-02)

export const LEDGER_FILE = ".mcad-vystupy.json";

/** přípony výstupů CADu a výkresu – shodné se seznamem háku kitu (`CAD_OUT_EXT` v mcad-guard.mjs, hlídá test) */
export const CAD_OUT_EXT = [
  "mcad", "mcad-ws", "mncad", "mncad-ws", "step", "stp", "p21", "stpz", "stpx", "iges", "igs", "stl", "3mf", "obj", "brep", "brp", "x_t", "x_b", "xmt_txt", "sat", "sab",
  "ply", "off", "glb", "gltf", "fcstd", "ifc", "jt", "3dm", "dxf", "dwg", "dwf", "dwfx", "dgn", "pdf", "svg", "svgz", "eps", "ps", "ai", "hpgl", "plt",
  "prt", "asm", "sldprt", "sldasm", "slddrw", "ipt", "iam", "idw", "par", "psm", "catpart", "catproduct", "catdrawing", "f3d", "f3z", "skp", "dae",
  "fbx", "wrl", "vrml", "x3d", "amf", "usd", "usda", "usdc", "usdz", "png", "jpg", "jpeg", "tif", "tiff", "bmp", "gif", "webp",
] as const;
const EXT_RE = new RegExp(`\\.(${CAD_OUT_EXT.join("|")})(?:\\.[A-Za-z0-9_-]{1,12})*$`, "i");

/** soubory MCADu ve složce, které nejsou výstupem CADu (fronta hlášení, protokol, záznam) */
const OWN_FILES = new Set([LEDGER_FILE, "mcad-reports.json", "mcad-sealed-reports.json", "protocol-full.txt"]);

/** hlavičky formátů CADu / výkresu v prvních bajtech souboru */
const SNIFF: [RegExp, string][] = [
  [/ISO-10303-2[18]/, "step"],
  [/^\s*%PDF-/, "pdf"],
  [/<svg[\s>]/i, "svg"],
  [/^\s*0\s*\r?\n\s*SECTION\s*\r?\n/, "dxf"],
  [/^\s*solid\b[\s\S]*\bfacet\s+normal\b/i, "stl"],
  [/^.{72}S\s{0,6}1\s*$/m, "iges"],
  [/CASCADE Topology|DBRep_DrawableShape/, "brep"],
  [/^AC10\d\d/, "dwg"],
];

/** přípona výstupu CADu / výkresu podle názvu (i `x.step.txt`) nebo null */
export function cadExtOf(name: string): string | null {
  const m = EXT_RE.exec(name);
  return m ? m[1].toLowerCase() : null;
}

/** formát podle obsahu (prvních 64 KiB) nebo null */
export function sniffCad(head: Uint8Array | string): string | null {
  const t = typeof head === "string" ? head.slice(0, 65536) : Buffer.from(head.subarray(0, 65536)).toString("latin1");
  for (const [re, f] of SNIFF) if (re.test(t)) return f;
  return null;
}

export const sha256 = (data: Uint8Array | string): string => crypto.createHash("sha256").update(data).digest("hex");

type Ledger = { v: 1; files: Record<string, string>; /** kolo 18 (OB18-02): podpis HMAC položek */ sig?: Record<string, string> };

function readLedger(dir: string): Ledger {
  try {
    const v = JSON.parse(fs.readFileSync(path.join(dir, LEDGER_FILE), "utf8")) as Ledger;
    if (v && v.v === 1 && v.files && typeof v.files === "object") return v;
  } catch (bug0) {
    noteBug(bug0, "out-ledger.readLedger");
    /* žádný nebo poškozený záznam = prázdný */
  }
  return { v: 1, files: {} };
}

/**
 * Zapíše otisk výstupu MCADu (`sha` = SHA-256 hex celého souboru) do záznamu složky `dir`. Selhání záznamu práci nezastaví
 * (výstup pak `předat` / `mcad end` označí jako cizí – bezpečnější strana).
 */
export function recordOutput(dir: string, name: string, sha: string): void {
  try {
    const l = readLedger(dir);
    l.files[sha] = path.basename(name);
    const sig = signOutput(sha, name); // kolo 18 (obejit, OB18-02): podepsaná položka; schránka zakázky mimo složku agenta
    if (sig) (l.sig ??= {})[sha] = sig;
    vaultRecordOutput(dir, sha, name);
    const f = path.join(dir, LEDGER_FILE);
    const tmp = path.join(dir, `.${LEDGER_FILE}.${process.pid}.${Date.now().toString(36)}.tmp`);
    fs.writeFileSync(tmp, JSON.stringify(l) + "\n", { mode: 0o644 });
    fs.renameSync(tmp, f);
  } catch (bug0) {
    noteBug(bug0, "out-ledger.recordOutput");
    /* viz výše */
  }
}

export type ForeignScan = {
  /** počet souborů CADu / výkresu bez záznamu MCADu */
  foreign: number;
  /** jejich přípony / formáty (seřazené, bez opakování) – jediné, co smí do hlášení */
  exts: string[];
  /** relativní cesty (jen pro místní protokol agenta, NIKDY do hlášení) */
  files: string[];
  /** prohlédnutých souborů */
  scanned: number;
};

/** projde výstupní složku (do hloubky 4, bez odkazů); soubory CADu / výkresu bez otisku v záznamu = cizí */
export function scanForeign(dir: string): ForeignScan {
  const res: ForeignScan = { foreign: 0, exts: [], files: [], scanned: 0 };
  let root: string;
  try {
    root = fs.realpathSync(dir);
  } catch {
    return res;
  }
  // kolo 18 (obejit, OB18-02): během zakázky platí jen otisky ze schránky zakázky (dopsaný otisk v záznamu nestačí)
  const known = trustedOutputs(root) ?? new Set(Object.keys(readLedger(root).files));
  const exts = new Set<string>();
  const walk = (d: string, depth: number) => {
    let list: fs.Dirent[];
    try {
      list = fs.readdirSync(d, { withFileTypes: true });
    } catch (bug0) {
      noteBug(bug0, "out-ledger.walk");
      return;
    }
    for (const e of list) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) {
        if (depth < 4) walk(p, depth + 1);
        continue;
      }
      if (!e.isFile()) continue;
      if (d === root && OWN_FILES.has(e.name)) continue;
      if (/^\..*\.tmp$/.test(e.name)) continue;
      res.scanned++;
      let data: Buffer | null = null;
      let fmt = cadExtOf(e.name);
      if (!fmt) {
        try {
          const fd = fs.openSync(p, "r");
          const head = Buffer.alloc(65536);
          const n = fs.readSync(fd, head, 0, head.length, 0);
          fs.closeSync(fd);
          fmt = sniffCad(head.subarray(0, n));
        } catch {
          fmt = null;
        }
      }
      if (!fmt) continue;
      try {
        data = fs.readFileSync(p);
      } catch {
        data = null;
      }
      if (data && known.has(sha256(data))) continue;
      res.foreign++;
      exts.add(fmt);
      res.files.push(path.relative(root, p));
    }
  };
  walk(root, 0);
  res.exts = [...exts].sort();
  res.files.sort();
  return res;
}

/** `host.outScan` pro běh s výstupní složkou (cli/job.ts) */
export const outScanOf = (dir: string) => (): ForeignScan => scanForeign(dir);
