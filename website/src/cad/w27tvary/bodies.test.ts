/** TV27-02 až 05: vložený díl jako těleso, Umístit k, odečtení s vůlí, pole a mazání celých těles. */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildDoc, buildShape } from "../build";
import "../asm-kernel";
import { bodiesAt } from "../bodies";
import { newExtFeature, newFeature } from "../defaults";
import type { Ref } from "../refs";
import { sigOf as entitySig } from "../ref-resolve";
import { registerExt } from "../ext/registry";
import { emptyDoc, type CadDoc, type Feature, type Vec3 } from "../types";
import { DROP, PLACE } from "./bodies-ext";
import { INSERT, bodyNameFor, insertFeature, insertOf, insertState, insertWhy, refreshInserts } from "./insert";
import { WHOLE_BODY } from "../pattern-sources";
import { PRISM } from "./solids";
import { bodyFeature, type BodyAct } from "./actions";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
}, 60_000);

type F<T> = Extract<Feature, { type: T }>;
const docOf = (name: string, features: Feature[]): CadDoc => ({ ...emptyDoc(name), features });
const nf = <T extends Feature["type"]>(type: T, p: Partial<F<T>>, d = docOf("x", [])): F<T> => ({ ...(newFeature(d, type as never) as F<T>), ...p });
const box = (x: number, y: number, z: number, at: Vec3 = [0, 0, 0], p: object = {}) => nf("box", { size: [x, y, z], position: at, centered: false, ...p } as never);
const cyl = (d: number, h: number, p: object = {}) => nf("cylinder", { radius: d / 2, height: h, axis: "Z", position: [0, 0, 0], ...p } as never);
const hole = (d: number, at: Vec3) => nf("hole", { diameter: d, position: at, through: true, axis: "Z" } as never);
/** deska 60×40×10 s dírou Ø10 v bodě [20; 15] */
const plate = (at: Vec3 = [20, 15, 10]) => docOf("Deska", [box(60, 40, 10), hole(10, at)]);
/** čep Ø10 × 30 s hlavou Ø16 × 5 nahoře */
const pin = (d = 10) => docOf("Čep", [cyl(d, 30), cyl(16, 5, { position: [0, 0, 30], mode: "add" })]);
const build = async (d: CadDoc) => {
  const res = await buildDoc(d);
  return { res, st: res.status[res.status.length - 1], of: (n: string) => (res.bodies ?? []).find((b) => b.name === n) };
};
const PI = Math.PI;

/** odkaz na plochu / hranu tělesa podle podmínky, s otiskem – jako klik v modelu */
async function pick(d: CadDoc, body: string, kind: "face" | "edge", ok: (c: Vec3, t: string, r: number | undefined) => boolean): Promise<Ref> {
  const only: CadDoc = { ...d, features: [...d.features] };
  const shapes = await bodyShapes(only);
  const s = shapes.get(body)!;
  const list = kind === "face" ? s.faces : s.edges;
  for (let i = 0; i < list.length; i++) {
    const sig = entitySig(s as never, kind, i) as { t: string; c: Vec3; r?: number };
    if (ok(sig.c, sig.t, sig.r)) return { kind, index: i, body, sig } as unknown as Ref;
  }
  throw new Error(`entita nenalezena: ${body} ${kind}`);
}
let seq = 0;
let caught: Map<string, r.Shape3D> | null = null;
registerExt({ ext: "test.catch", label: "test", tab: "tools", group: "x", hidden: true, make: () => ({}), build: (_d, c) => ((caught = new Map([...(c.bodies ?? [])].map(([n, x]) => [n, x.clone() as r.Shape3D]))), null) });
async function bodyShapes(d: CadDoc) {
  caught = null;
  await buildDoc({ ...d, features: [...d.features, { id: `catch${++seq}`, name: "c", type: "ext", ext: "test.catch", data: {} }] });
  return caught as unknown as Map<string, r.Shape3D>;
}
const place = (body: string, pairs: unknown[], more: object = {}): Feature => ({ ...(newExtFeature(docOf("x", []), PLACE) as F<"ext">), data: { body, pairs, ...more } });
const comb = (target: string, tool: string, op: "add" | "cut" | "intersect", p: object = {}) => nf("combine", { target, tool, op, keepTool: false, ...p });

describe("vložený díl jako těleso (TV27-02)", () => {
  it("vloží díl jako další těleso, názvy se nekříží, objem sedí a soubor je samostatný", async () => {
    const d = plate();
    const f = insertFeature(d, pin(), "tab");
    expect(f.body).toBe("Čep");
    const d2 = { ...d, features: [...d.features, f] };
    expect(bodiesAt(d2)).toMatchObject({ names: ["Těleso 1", "Čep"], active: "Čep" });
    expect(bodyNameFor(d2, "Čep")).toBe("Čep 2");
    const { of, st } = await build(JSON.parse(JSON.stringify(d2)) as CadDoc);
    expect(st.ok, st.error).toBe(true);
    expect(of("Čep")!.volume).toBeCloseTo(PI * 25 * 30 + PI * 64 * 5, 2);
    expect(of("Těleso 1")!.volume).toBeCloseTo(24000 - PI * 25 * 10, 2);
  });
  it("změna otevřeného zdroje se nabídne, nikdy neprovede sama", async () => {
    const src = pin();
    const f = insertFeature(plate(), src, "tab");
    const d = { ...plate(), features: [...plate().features, f] };
    const open = (p: CadDoc | null) => () => p;
    expect(insertState(f, open(src))).toBe("current");
    expect(insertState(f, open(null))).toBe("closed");
    const wide = pin(12);
    expect(insertState(f, open(wide))).toBe("stale");
    const got = refreshInserts(d, open(wide));
    expect(got.done).toEqual(["Čep"]);
    const g = got.doc.features[2] as F<"ext">;
    expect(g.body).toBe("Čep");
    expect(insertState(g, open(wide))).toBe("current");
    expect(insertState(insertFeature(plate(), pin(), "file"), open(wide))).toBe("own");
    expect(insertOf(f).doc.features).toHaveLength(2);
  });
  it("sestava a prázdný díl vložit nejdou – s důvodem", () => {
    expect(insertWhy(plate(), { ...pin(), kind: "assembly" })).toMatch(/je sestava/);
    expect(insertWhy(plate(), docOf("Nic", []))).toMatch(/prázdný/);
    expect(() => insertFeature(plate(), docOf("Nic", []), "tab")).toThrow(/prázdný/);
  });
  it("díl vložený do dílu, který se vkládá dál, drží", async () => {
    const inner = { ...plate(), features: [...plate().features, insertFeature(plate(), pin(), "tab")] };
    const outer = docOf("Vnější", [box(5, 5, 5)]);
    const { st, of } = await build({ ...outer, features: [...outer.features, insertFeature(outer, inner, "tab")] });
    expect(st.ok, st.error).toBe(true);
    expect(of("Deska")!.volume).toBeGreaterThan(20000);
  });
});

describe("Umístit k (TV27-03)", () => {
  const two = (d = plate(), p = pin()) => ({ ...d, features: [...d.features, insertFeature(d, p, "tab", { place: { position: [100, 50, 7], rotation: [20, 35, 0] } })] });
  const center = async (d: CadDoc, body: string) => {
    const s = (await bodyShapes(d)).get(body)!;
    const [a, b] = s.boundingBox.bounds as [Vec3, Vec3];
    return { lo: a.map((v) => +v.toFixed(4)), hi: b.map((v) => +v.toFixed(4)) };
  };
  it("osa do osy a plocha na plochu posadí čep do díry; po změně rozměrů sedí dál", async () => {
    const d = two();
    const pinCyl = await pick(d, "Čep", "face", (_c, t, rr) => t === "CYLINDRE" && Math.abs((rr ?? 0) - 5) < 1e-6);
    const holeCyl = await pick(d, "Těleso 1", "face", (_c, t) => t === "CYLINDRE");
    const shapes = await bodyShapes(d);
    // spodek hlavy = mezikruží (plocha Ø16 mínus Ø10)
    const head = shapes.get("Čep")!.faces.findIndex((f) => f.geomType === "PLANE" && Math.abs(r.measureArea(f) - PI * (64 - 25)) < 1e-3);
    const headRef = { kind: "face", index: head, body: "Čep", sig: entitySig(shapes.get("Čep") as never, "face", head) } as unknown as Ref;
    const top = await pick(d, "Těleso 1", "face", (c, t) => t === "PLANE" && Math.abs(c[2] - 10) < 1e-6);
    const pl = place("Čep", [{ a: pinCyl, b: holeCyl }, { a: headRef, b: top }]);
    const d2 = { ...d, features: [...d.features, pl] };
    const { st } = await build(d2);
    expect(st.ok, st.error).toBe(true);
    const c = await center(d2, "Čep");
    expect([c.lo[0], c.hi[0], c.lo[1], c.hi[1]]).toEqual([12, 28, 7, 23]);
    expect([c.lo[2], c.hi[2]]).toEqual([-20, 15]); // hlava dosedla na horní plochu desky (z = 10)
    // změna: díra jinam, deska tlustší, čep silnější – pořád sedí
    const moved = { ...d2, features: d2.features.map((f) => (f.type === "box" ? { ...f, size: [60, 40, 14] as Vec3 } : f.type === "hole" ? { ...f, position: [35, 22, 14] as Vec3 } : f)) };
    const m = await center(moved, "Čep");
    expect([m.lo[0], m.hi[0], m.lo[1], m.hi[1], m.lo[2], m.hi[2]]).toEqual([27, 43, 14, 30, -16, 19]);
    // opačně: hlava dolů
    const flip = { ...d, features: [...d.features, place("Čep", [{ a: pinCyl, b: holeCyl, flip: true }])] };
    expect((await build(flip)).st.ok).toBe(true);
  });
  it("kružnice na kružnici dosedne jediným párem, odsazení nechá mezeru", async () => {
    const d = two();
    const shapes = await bodyShapes(d);
    const pinS = shapes.get("Čep")!;
    // hrana pod hlavou: kružnice Ø10 mezi dříkem a hlavou – je blíž středu hlavy než spodní hrana dříku
    const circ = pinS.edges.map((e, i) => ({ e, i })).filter(({ i }) => { const s = entitySig(pinS as never, "edge", i) as { t: string; r?: number }; return s.t === "CIRCLE" && Math.abs((s.r ?? 0) - 5) < 1e-6; });
    const [lo, hi] = pinS.boundingBox.bounds as [Vec3, Vec3];
    void lo; void hi;
    const headFace = pinS.faces.find((f) => f.geomType === "PLANE" && Math.abs(r.measureArea(f) - PI * (64 - 25)) < 1e-3)!;
    const under = circ.find(({ e }) => r.measureDistanceBetween(e, headFace) < 1e-6)!;
    const a = { kind: "edge", index: under.i, body: "Čep", sig: entitySig(pinS as never, "edge", under.i) } as unknown as Ref;
    const b = await pick(d, "Těleso 1", "edge", (c, t) => t === "CIRCLE" && Math.abs(c[2] - 10) < 1e-6);
    const got = [];
    for (const [offset, flip] of [[0, false], [0, true], [2, false]] as const) {
      const d2 = { ...d, features: [...d.features, place("Čep", [{ a, b, offset, flip }])] };
      const { st } = await build(d2);
      expect(st.ok, st.error).toBe(true);
      got.push(await center(d2, "Čep"));
    }
    expect([got[0].lo[0], got[0].hi[0], got[0].lo[1]]).toEqual([12, 28, 7]);
    const seats = [got[0], got[1]].map((g) => [g.lo[2], g.hi[2]].join()).sort();
    expect(seats).toEqual(["-20,15", "5,40"]); // dřík dolů i nahoru, vždy na horní hraně díry
  });
  it("dvě díry na dva kolíky (řešič vazeb) a natočení", async () => {
    const a = docOf("Deska", [box(80, 40, 10), hole(6, [20, 20, 10]), hole(6, [60, 20, 10])]);
    const b = docOf("Kryt", [box(80, 40, 4), hole(6, [20, 20, 4]), hole(6, [60, 20, 4])]);
    const d = { ...a, features: [...a.features, insertFeature(a, b, "tab", { place: { position: [15, 90, 40], rotation: [0, 0, 30] } })] };
    const sh = await bodyShapes(d);
    const holes = (n: string) => sh.get(n)!.faces.flatMap((f, i) => (f.geomType === "CYLINDRE" ? [{ i, c: (entitySig(sh.get(n) as never, "face", i) as { c: Vec3 }).c, ref: { kind: "face", index: i, body: n, sig: entitySig(sh.get(n) as never, "face", i) } as unknown as Ref }] : [])).sort((p, q) => p.c[0] - q.c[0]);
    const [k, h] = [holes("Kryt"), holes("Těleso 1")];
    const top = await pick(d, "Těleso 1", "face", (c, t) => t === "PLANE" && Math.abs(c[2] - 10) < 1e-6);
    const bottom = await pick(d, "Kryt", "face", (c, t) => t === "PLANE" && Math.abs(c[2] - 40) < 1e-6);
    const d2 = { ...d, features: [...d.features, place("Kryt", [{ a: k[0].ref, b: h[0].ref }, { a: k[1].ref, b: h[1].ref }, { a: bottom, b: top }])] };
    const { st } = await build(d2);
    expect(st.ok, st.error).toBe(true);
    const c = await center(d2, "Kryt");
    expect([...c.lo, ...c.hi].map((v) => +v.toFixed(2))).toEqual([0, 0, 10, 80, 40, 14]);
    const t = { ...d, features: [...d.features, place("Kryt", [{ a: bottom, b: top }], { turn: 45 })] };
    expect((await build(t)).st.ok).toBe(true);
  });
  it("chyby řeknou, co vybrat: chybí plocha, plocha s osou, stejné těleso, zmizelá plocha, jediné těleso", async () => {
    const d = two();
    const err = async (f: Feature, base: CadDoc = d) => (await build({ ...base, features: [...base.features, f] })).st.error ?? "";
    const c = await pick(d, "Čep", "face", (_c, t) => t === "CYLINDRE");
    const top = await pick(d, "Těleso 1", "face", (q, t) => t === "PLANE" && Math.abs(q[2] - 10) < 1e-6);
    expect(await err(place("Čep", [{ a: null, b: null }]))).toMatch(/chybí plocha nebo osa posouvaného tělesa/);
    expect(await err(place("Čep", [{ a: c, b: null }]))).toMatch(/chybí plocha nebo osa, ke které/);
    expect(await err(place("Čep", [{ a: c, b: top }]))).toMatch(/plocha a na druhém osa/);
    expect(await err(place("Čep", [{ a: c, b: c }]))).toMatch(/druhou vyberte na jiném tělese/);
    expect(await err(place("Čep", [{ a: { ...c, index: 99, sig: undefined } as Ref, b: top }]))).toMatch(/Umístit k:.*vyberte ji znovu/);
    expect(await err(place("Těleso 1", [{ a: c, b: top }]), plate())).toMatch(/potřebuje dvě tělesa/);
  });
});

describe("Sloučit, odečíst, průnik (TV27-04)", () => {
  const two = (at: Vec3) => docOf("D", [box(40, 40, 10), { ...cyl(10, 30, { position: at, mode: "new" }), body: "Čep" } as Feature]);
  it("odečte s vůlí na stranu, nástroj zmizí nebo zůstane", async () => {
    const d = two([20, 20, -5]);
    for (const [cl, dia] of [[0, 10], [0.1, 10.2]] as const) {
      const { st, res } = await build({ ...d, features: [...d.features, comb("Těleso 1", "Čep", "cut", { keepTool: !!cl, ...(cl ? { clearance: cl } : {}) })] });
      expect(st.ok, st.error).toBe(true);
      expect(res.bodies!.map((b) => b.name)).toEqual(cl ? ["Těleso 1", "Čep"] : ["Těleso 1"]);
      expect(res.bodies![0].volume).toBeCloseTo(16000 - (PI / 4) * dia * dia * 10, 2);
    }
    const hex = docOf("D", [box(40, 40, 10), { ...(newExtFeature(docOf("x", []), PRISM) as F<"ext">), body: "Klíč", data: { ...(newExtFeature(docOf("x", []), PRISM) as F<"ext">).data, n: 6, size: 18, height: 30, at: [20, 20, -5], position: [20, 20, -5], mode: "new" } } as Feature]);
    const g = await build({ ...hex, features: [...hex.features, comb("Těleso 1", "Klíč", "cut", { clearance: 0.2 })] });
    expect(g.st.ok, g.st.error).toBe(true);
    expect(g.of("Těleso 1")!.volume).toBeCloseTo(16000 - (Math.sqrt(3) / 2) * 18.4 ** 2 * 10, 2);
  });
  it("nepotkají se → řekne mezeru a co s tím", async () => {
    const d = two([80, 20, 0]);
    const cut = await build({ ...d, features: [...d.features, comb("Těleso 1", "Čep", "cut")] });
    expect(cut.st.warning).toMatch(/neprotínají – je mezi nimi mezera 35 mm/);
    const inter = await build({ ...d, features: [...d.features, comb("Těleso 1", "Čep", "intersect")] });
    expect(inter.st.error).toMatch(/mezera 35 mm/);
    const add = await build({ ...d, features: [...d.features, comb("Těleso 1", "Čep", "add")] });
    expect(add.st.warning).toMatch(/dva oddělené kusy/);
  });
});

describe("celá tělesa: pole, zrcadlení, smazání (TV27-05)", () => {
  it("pole celého tělesa s vynechaným kusem", async () => {
    const d = docOf("D", [box(10, 10, 10), hole(4, [5, 5, 10])]);
    const p = nf("pattern" as "box", {} as never) as unknown;
    void p;
    const f = { id: "p", name: "Pole", type: "pattern", featureId: WHOLE_BODY, featureIds: [WHOLE_BODY], kind: "linear", count: 4, spacing: 20, direction: [1, 0, 0], skip: [2] } as Feature;
    const { st, res } = await build({ ...d, features: [...d.features, f] });
    expect(st.ok, st.error).toBe(true);
    expect(res.metrics!.volume).toBeCloseTo(3 * (1000 - PI * 4 * 10), 2);
  });
  it("smaže neaktivní těleso, poslední a aktivní ne", async () => {
    const d = docOf("D", [box(10, 10, 10), { ...cyl(4, 8, { position: [40, 0, 0], mode: "new" }), body: "Čep" } as Feature]);
    const drop = (body: string): Feature => ({ id: "x", name: "S", type: "ext", ext: DROP, data: { body } });
    const { res, st } = await build({ ...d, features: [...d.features, drop("Těleso 1")] });
    expect(st.ok, st.error).toBe(true);
    expect(res.bodies!.map((b) => b.name)).toEqual(["Čep"]);
    expect(bodiesAt({ features: [...d.features, drop("Těleso 1")] }).names).toEqual(["Čep"]);
    expect((await build({ ...d, features: [...d.features, drop("Čep")] })).st.error).toMatch(/je právě aktivní/);
    expect((await build({ ...d, features: [d.features[0], drop("Těleso 1")] })).st.error).toMatch(/jediné těleso/);
  });
  it("vložený díl projde celým řetězem: vložit, umístit, odečíst, STEP objem", async () => {
    const d = docOf("Deska", [box(60, 40, 10)]);
    const d1 = { ...d, features: [...d.features, insertFeature(d, pin(), "tab", { place: { position: [30, 20, -10] } }), comb("Těleso 1", "Čep", "cut")] };
    const { st } = await build(d1);
    expect(st.ok, st.error).toBe(true);
    const s = await buildShape(d1);
    expect(r.measureVolume(s.body as never)).toBeCloseTo(24000 - PI * 25 * 10, 2);
    expect(d1.features[1]).toMatchObject({ type: "ext", ext: INSERT });
  });
  it("STEP výsledku (deska mínus vložený díl) se načte zpět se stejným objemem", async () => {
    const d = docOf("Deska", [box(60, 40, 10)]);
    const s = await buildShape({ ...d, features: [...d.features, insertFeature(d, pin(), "tab", { place: { position: [30, 20, -10] } }), comb("Těleso 1", "Čep", "cut", { clearance: 0.1 })] });
    const back = await r.importSTEP((s.body as unknown as { blobSTEP: () => Blob }).blobSTEP());
    expect(r.measureVolume(back as never)).toBeCloseTo(24000 - PI * 5.1 ** 2 * 10, 2);
  });
  it("akce s tělesem: každá použije kliknuté těleso a prvek jde postavit; bez druhého tělesa řekne proč", async () => {
    const one = docOf("D", [box(20, 20, 20)]);
    const two = docOf("D", [box(20, 20, 20), box(20, 20, 20, [10, 0, 0], { mode: "new", body: "Těleso 2" })]);
    const use: Record<BodyAct, (f: Feature) => unknown> = {
      place: (f) => (f as F<"ext">).data.body, move: (f) => f.body, rotate: (f) => f.body, scale: (f) => f.body, copy: (f) => (f as F<"copyBody">).source,
      pattern: (f) => f.body, mirror: (f) => f.body, add: (f) => (f as F<"combine">).target, cut: (f) => (f as F<"combine">).target, intersect: (f) => (f as F<"combine">).target, drop: (f) => (f as F<"ext">).data.body,
    };
    for (const a of Object.keys(use) as BodyAct[]) {
      expect("why" in bodyFeature(docOf("D", []), a), a).toBe(true);
      expect("why" in bodyFeature(one, a), a).toBe(["place", "add", "cut", "intersect", "drop"].includes(a));
      const r2 = bodyFeature(two, a, "Těleso 1", 20);
      if ("why" in r2) throw new Error(r2.why);
      expect(use[a](r2.f), a).toBe("Těleso 1");
      if (a !== "place") {
        const { st } = await build({ ...two, features: [...two.features, r2.f] });
        expect(st.ok, `${a}: ${st.error}`).toBe(true);
      }
    }
  });
});
