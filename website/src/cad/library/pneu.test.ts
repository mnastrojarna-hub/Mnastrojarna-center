/** PN28-01 až 04 – díly pneumatiky: rozměry proti normě změřené na tělese, přípojky na povrchu, pístnice bez průniku, popis se přečte zpět. */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildDoc } from "../build";
import { setLang } from "../i18n";
import { defaults, familyById, LIBRARY, makeFromText, makeStandard, search, withDefaults, type Values } from "./index";
import { portsOf } from "./pneu-ports";
import { ISO15552, ISO21287, ISO6432, MOUNT15552 } from "./pneu-tables";

beforeAll(async () => {
  r.setOC((await (opencascade as unknown as (o: object) => Promise<unknown>)({ locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"), print: () => undefined, printErr: () => undefined })) as never);
}, 60_000);

const PNEU = LIBRARY.filter((f) => f.group === "Pneumatika a hydraulika");
const fam = (id: string) => familyById(id)!;
async function built(id: string, v: Values) {
  const f = fam(id);
  const doc = makeStandard(f, withDefaults(f, v));
  const res = await buildDoc(doc);
  expect(res.status.filter((s) => !s.ok).map((s) => `${doc.name}: ${doc.features.find((q) => q.id === s.id)?.name} ${s.error}`)).toEqual([]);
  expect(res.metrics!.volume).toBeGreaterThan(0);
  return { doc, res };
}
const SHAPES: [string, Values[]][] = PNEU.map((f) => {
  const k = f.params.find((p) => p.key === "kind" || p.key === "size" || p.key === "act" || p.key === "bore");
  const list: Values[] = k?.kind === "enum" ? k.options.map((o) => ({ [k.key]: o.v })) : [{}];
  return [f.id, list];
});

describe("tvary", () => {
  it.each(SHAPES)("%s se postaví jako jedno platné těleso ve všech druzích", async (id, list) => {
    for (const v of list) {
      const { doc, res } = await built(id, v);
      expect(res.metrics!.solids ?? 1, `${doc.name} ${JSON.stringify(v)}`).toBe(id === "pneuAct" ? res.metrics!.solids : 1);
      const [lo, hi] = res.metrics!.bbox;
      const ports = portsOf(doc);
      expect(ports.length, doc.name).toBeGreaterThan(0);
      expect(new Set(ports.map((p) => p.id)).size, `${doc.name}: stejná označení přípojek`).toBe(ports.length);
      for (const p of ports) for (let i = 0; i < 3; i++) expect(p.at[i] > lo[i] - 0.6 && p.at[i] < hi[i] + 0.6, `${doc.name}: ${p.label} mimo díl`).toBe(true);
      expect(doc.supply).toMatchObject({ kind: "buy" });
      expect(doc.props?.number, doc.name).toBeTruthy();
    }
  }, 240_000);
  it("rodina, která tvar neurčuje normou, to o sobě řekne", () => {
    for (const f of PNEU) if (f.standards.includes("obecný obrys")) expect(f.simple, f.id).toBeTruthy();
    expect(makeStandard(fam("pneuAct"), defaults(fam("pneuAct"))).props?.note).toContain("obrys");
  });
});

describe("rozměry válců proti normě", () => {
  it.each(Object.keys(ISO15552).map(Number))("ISO 15552 Ø%i: délka, přesah pístnice, vysunutí", async (bore) => {
    const c = ISO15552[bore];
    const { res } = await built("cyl15552", { bore: String(bore), stroke: 80, extended: true });
    const b = res.metrics!.bbox;
    expect(b[0][2]).toBeCloseTo(-c.VA, 3);
    expect(b[1][2]).toBeCloseTo(c.L8 + 80 + c.WH + 80 + c.A, 3);
    expect(b[1][0] - b[0][0]).toBeCloseTo(c.E, 3);
  }, 60_000);
  it("součty upevnění souhlasí: MS1 SA = L8 + 2·AU, MP2 XD = WH + L8 + FL", () => {
    const SA = { 32: 142, 40: 161, 50: 170, 63: 185, 80: 210, 100: 220, 125: 250 } as Record<number, number>;
    const XD = { 32: 142, 40: 160, 50: 170, 63: 190, 80: 210, 100: 230, 125: 275 } as Record<number, number>;
    for (const [k, m] of Object.entries(MOUNT15552)) {
      const c = ISO15552[Number(k)];
      expect(c.L8 + 2 * m.AU).toBe(SA[Number(k)]);
      expect(c.WH + c.L8 + m.FL).toBe(XD[Number(k)]);
    }
  });
  it("ISO 21287 ZB = ZA + WH a ISO 6432 XC od oka k osazení pístnice", async () => {
    for (const k of ["20", "63"]) {
      const c = ISO21287[Number(k)];
      const { res } = await built("cyl21287", { bore: k, stroke: 20 });
      expect(res.metrics!.bbox[1][2] - res.metrics!.bbox[0][2]).toBeCloseTo(c.ZA + 20 + c.WH, 3);
    }
    const c = ISO6432[16];
    const { doc } = await built("cyl6432", { bore: "16", stroke: 40 });
    expect(portsOf(doc).find((p) => p.join === "M6")!.at[2]).toBeCloseTo(c.XC + 40, 6);
  }, 60_000);
  it.each([["cyl15552", "32"], ["cyl15552", "200"], ["cyl21287", "20"], ["cyl21287", "100"], ["cyl6432", "8"], ["cyl6432", "25"]])("%s Ø%s: těleso a pístnice se nikde neprotnou a dohromady dají celý válec", async (id, bore) => {
    const v = { bore, stroke: 30 };
    const all = (await built(id, v)).res.metrics!.volume;
    const body = (await built(id, { ...v, part: "body" })).res.metrics!.volume;
    const rod = (await built(id, { ...v, part: "rod" })).res.metrics!.volume;
    expect(Math.abs(all - body - rod) / all).toBeLessThan(1e-4);
    const far = (await built(id, { ...v, extended: true })).res.metrics!.volume;
    expect(Math.abs(far - all) / all).toBeLessThan(1e-3);
  }, 90_000);
});

it("popis dílu se v příkazu normálie přečte zpět na tentýž díl", () => {
  for (const f of PNEU) for (const v of SHAPES.find((s) => s[0] === f.id)![1]) {
    const full = withDefaults(f, v);
    const back = search(f.describe(full), 2)[0];
    expect(back?.family.id, f.describe(full)).toBe(f.id);
    const key = Object.keys(v)[0];
    if (key) expect(back.values[key], f.describe(full)).toBe(v[key]);
  }
});

describe("označení z návodu pro AI a jazyky", () => {
  it("každé označení z tabulky návodu najde díl pneumatiky a vloží ho", async () => {
    const { AGENT_GUIDE } = await import("../agent-guide");
    const t = AGENT_GUIDE.slice(AGENT_GUIDE.indexOf("## Díly pneumatiky v sestavě"), AGENT_GUIDE.indexOf("nová sestava \"Jednotka\"", AGENT_GUIDE.indexOf("## Díly pneumatiky v sestavě")));
    const rows = t.split("\n").filter((l) => /^\| (?!co |--)/.test(l));
    const list = rows.flatMap((l) => [...l.matchAll(/`([^`]+)`/g)].map((m) => m[1].replace(/ \[.*/, ""))).filter((x) => x !== "vysunutý");
    expect(list.length).toBeGreaterThan(38);
    const wrong = list.filter((x) => makeFromText(x)?.result.family.group !== "Pneumatika a hydraulika");
    expect(wrong).toEqual([]);
  });
  it.each(["en", "de"] as const)("válec z okna v jazyce %s se příkazem vloží se stejnými hodnotami", (lang) => {
    setLang(lang);
    try {
      for (const [id, v] of [["cyl15552", { bore: "63", stroke: 120, extended: true }], ["cyl21287", { bore: "40", stroke: 30, male: true }], ["cyl6432", { bore: "16", stroke: 40 }]] as [string, Values][]) {
        const text = fam(id).describe(withDefaults(fam(id), v));
        const hit = makeFromText(text)?.result;
        expect(hit?.family.id, text).toBe(id);
        expect(hit?.values, text).toMatchObject(v);
      }
    } finally {
      setLang("cs");
    }
  });
  it.each([
    ["rod clevis M16x1.5", "iso8140"], ["cylinder clevis 50 MP2", "cylMount"], ["rod eye ISO 8139 M16x1.5", "iso8139"], ["compact cylinder ISO 21287 32x25", "cyl21287"], ["directional valve 5/2 G1/4", "valveInline"], ["NAMUR valve 5/2", "valveNamur"],
    ["filter regulator G1/4", "airUnit"], ["silencer G1/4", "pneuSilencer"], ["check valve G1/4", "pneuInline"], ["quick coupling G1/4", "pneuCoupling"], ["suction cup 40 G1/8", "suctionCup"], ["pressure gauge 50 G1/8", "pneuGauge"], ["parallel gripper 20x10", "pneuAct"],
    ["Gabelkopf M16x1,5", "iso8140"], ["Gelenkkopf ISO 8139 M16x1,5", "iso8139"], ["Kompaktzylinder ISO 21287 32x25", "cyl21287"], ["Wegeventil 5/2 G1/4", "valveInline"], ["Filterregler G1/4", "airUnit"], ["Schalldämpfer G1/4", "pneuSilencer"],
    ["Rückschlagventil G1/4", "pneuInline"], ["Schnellkupplung G1/4", "pneuCoupling"], ["Saugnapf 40 G1/8", "suctionCup"], ["Manometer 50 G1/8", "pneuGauge"], ["Parallelgreifer 20x10", "pneuAct"], ["clevis pin 16x50", "din1444"],
  ])("anglicky a německy: %s", (text, id) => expect(makeFromText(text)?.result.family.id).toBe(id));
});

describe("neověřené hodnoty", () => {
  it.each(["cylMount", "valveNamur", "valveIso", "subBase", "pneuHose", "tubeFit", "pushfit", "pneuCoupling", "cyl21287", "cyl6432"])("%s: poznámka dílu říká NEOVĚŘENO", (id) => {
    const f = fam(id);
    const d = makeStandard(f, withDefaults(f, {}));
    expect(`${f.simple}`).toContain("NEOVĚŘENO");
    expect(d.props?.note).toContain("NEOVĚŘENO");
  });
});
