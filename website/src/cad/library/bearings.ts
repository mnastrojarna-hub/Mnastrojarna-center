/** Valivá ložiska. */
import { tr } from "../i18n";
import { uid, type Feature } from "../types";
import { has, nums, score } from "./parse-util";
import { BEARINGS } from "./tables";
import type { Family } from "./types";
import { chamferAll, fmt, num, part, sketch, str, tube, XZ } from "./util";

const SEALS = [
  { v: "", l: tr("otevřené") },
  { v: "2Z", l: tr("2Z – plechové kryty") },
  { v: "2RS", l: tr("2RS – gumová těsnění") },
];

export const deepGrooveBearing: Family = {
  id: "bearing6",
  name: "Kuličkové ložisko jednořadé",
  group: "Ložiska",
  icon: "tube",
  standards: ["ISO 15", "DIN 625", "ČSN 02 4630"],
  keywords: ["lozisko", "kulickove lozisko", "bearing", "ball bearing", "6205", "skf", "zkl"],
  params: [
    { key: "code", label: tr("Označení"), kind: "enum", options: Object.keys(BEARINGS).map((k) => ({ v: k, l: `${k} (${BEARINGS[k].d}×${BEARINGS[k].D}×${BEARINGS[k].B})` })), default: "6205" },
    { key: "seal", label: tr("Krytí"), kind: "enum", options: SEALS, default: "2RS" },
    { key: "balls", label: tr("Modelovat kuličky"), kind: "bool", default: true, hint: tr("vypněte u velkých sestav") },
  ],
  sizes: { key: "code", columns: [{ key: "d", label: "d" }, { key: "D", label: "D" }, { key: "B", label: "B" }], rows: Object.entries(BEARINGS).map(([k, v]) => ({ code: k, ...v })) },
  parse: (q) => {
    const kw = has(q, "lozisk", "bearing", "skf", "zkl", "fag");
    const code = (q.match(/\b(6[0-3]\d{2}|6[02][4-8])(?!\d)/) ?? [])[1];
    if (!kw && !code) return null;
    if (!code && has(q, "kuzelik", "taper", "axial", "thrust", "jehl", "needle", "domek", "domecek", "ucp", "pouzdr", "bush", "kluzn", "bronz", "linear", "lm")) return null;
    if (code && !BEARINGS[code]) return kw ? { values: {}, score: 0.5, missing: code } : null; // MO28-02: „ložisko 6099“ dřív potichu dalo 6205
    const seal = /2rs|rs/.test(q) ? "2RS" : /2z|zz/.test(q) ? "2Z" : /otev|open/.test(q) ? "" : undefined;
    const values: Record<string, string> = {};
    if (code) values.code = code;
    if (seal != null) values.seal = seal;
    if (!code && kw) {
      // „ložisko d25“ → první ložisko řady 62 s tímto d
      const d = nums(q)[0];
      const hit = d ? Object.entries(BEARINGS).find(([k, b]) => k.startsWith("62") && b.d === d) : undefined;
      if (hit) values.code = hit[0];
      else if (d) return { values: seal != null ? { seal } : {}, score: 0.5, missing: String(d) };
    }
    return { values, score: score(kw, code ? 0.4 : values.code ? 0.3 : 0) || 0.6 };
  },
  describe: (v) => `Ložisko ${v.code}${v.seal ? "-" + v.seal : ""} (${BEARINGS[str(v.code)]?.d}×${BEARINGS[str(v.code)]?.D}×${BEARINGS[str(v.code)]?.B})`,
  make: (v) => {
    const code = str(v.code, "6205");
    const b = BEARINGS[code] ?? BEARINGS["6205"];
    const h = (b.D - b.d) / 2; // výška průřezu
    const dw = h * 0.58; // průměr kuličky
    const dm = (b.d + b.D) / 2;
    const innerOD = dm - dw * 0.55;
    const outerID = dm + dw * 0.55;
    const z = Math.max(7, Math.round((Math.PI * dm) / (dw * 1.6)));
    const f: Feature[] = [tube(tr("Vnitřní kroužek"), innerOD, b.d, b.B, 0, "new"), tube(tr("Vnější kroužek"), b.D, outerID, b.B, 0, "add"), chamferAll(Math.min(0.6, h * 0.08))];
    if (v.balls !== false) {
      // Oběžné dráhy v kroužcích a kuličky s malou vůlí; drží je tenká klec (kotouč uprostřed šířky), díl zůstane jedním tělesem.
      // Radiální čepy kuliček dávaly s dráhou prostorové průsečnice a 23 velikostí (608, 6010, 6030…) neprošlo přesnou kontrolou
      // tělesa (MO28-92). Klec je souosá s ložiskem: všechny průsečnice jsou přesné kružnice.
      const r = dw / 2, m = dm / 2, zc = b.B / 2, rg = r + 0.04, w = Math.min((dm - dw - b.d) / 2, (b.D - dm - dw) / 2) * 0.4;
      const t = Math.max(0.3, dw * 0.08);
      // dráha ze dvou oblouků dělených v mezeře mezi kroužky – šev kružnice pak neleží v kleci
      const groove = sketch(tr("Oběžná dráha – profil"), XZ(0), [
        { id: "e1", type: "arc", a: [m, zc - rg], b: [m + rg, zc], c: [m, zc + rg] },
        { id: "e2", type: "arc", a: [m, zc + rg], b: [m - rg, zc], c: [m, zc - rg] },
      ]);
      const ball: Feature = { id: uid(), name: tr("Kulička"), type: "sphere", radius: r, position: [m, 0, zc], mode: "add" };
      f.push(groove, { id: uid(), name: tr("Oběžné dráhy"), type: "revolve", sketchId: groove.id, angle: 360, axis: "y", mode: "cut" });
      f.push(tube(tr("Klec"), 2 * (m + r + w), 2 * (m - r - w), t, zc - t / 2, "add"));
      f.push(ball, { id: uid(), name: "Kuličky", type: "pattern", featureId: ball.id, kind: "circular", count: z, angle: 360, axis: "Z", center: [0, 0, 0] });
    }
    const seal = str(v.seal);
    if (seal) {
      const t = Math.min(0.8, b.B * 0.06);
      f.push(tube(tr("Krytí 1"), outerID + 0.2, innerOD - 0.2, t, t * 0.8, "add"), tube(tr("Krytí 2"), outerID + 0.2, innerOD - 0.2, t, b.B - t * 1.8, "add"));
    }
    return part(tr("Ložisko {0}{1}", code, seal ? "-" + seal : ""), "ocel", f, `${code}${seal ? "-" + seal : ""} – ${b.d}×${b.D}×${b.B}`, seal === "2RS" ? "#7a2e2e" : "#b9c2cc");
  },
};

export const BEARING_FAMILIES: Family[] = [deepGrooveBearing];
export const bearingDesc = (code: string) => `${code} (${BEARINGS[code]?.d}×${BEARINGS[code]?.D}×${fmt(BEARINGS[code]?.B ?? 0)})`;
export const bearingNum = (v: unknown) => num(v);
