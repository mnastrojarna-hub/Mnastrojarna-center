/** PN28-04 – příkazy přípojek: čtení cs/en/de, spojení čelem k sobě, dráha hadice a její poloměr, celý běh v jádře. */
import { describe, expect, it } from "vitest";
import { computeBom, emptyAssembly, partComponent } from "../assembly";
import { makeFromText } from "../library";
import { hoseIn, HOSES } from "../library/pneu-tables";
import { add, dot, len, scale, sub } from "../mates-kin";
import type { CadDoc, Vec3 } from "../types";
import { hoseGap, layHose, minRadius, rerouteHoses, routeHose } from "./hose";
import { bound, findPort, joinParts, occupant } from "./join";
import { parsePneuPartLine } from "./parse";

const asm = (...q: [string, Vec3?][]): CadDoc => ({ ...emptyAssembly("Zkouška"), components: q.map(([t, at]) => partComponent(makeFromText(t)!.doc, { position: at ?? [0, 0, 0] })) });
const lock = (doc: CadDoc, a: number, b: number): CadDoc => ({ ...doc, mates: [...(doc.mates ?? []), { id: `m${a}${b}`, type: "lock", a: { compId: doc.components![a].id, face: 0 }, b: { compId: doc.components![b].id, face: 0 } } as never] });

describe("příkaz", () => {
  it("česky, anglicky a německy stejné zadání", () => {
    const join = { k: "join", a: { comp: "A", port: "1" }, b: { comp: "B b", port: "závit" }, turn: 90, gap: 2 };
    for (const t of ['pneumatika spojit "A" 1 "B b" závit natočení 90 mezera 2', 'pneumatics join "A" 1 "B b" závit angle 90 gap 2', 'pneumatik verbinden "A" 1 "B b" závit drehung 90 abstand 2']) expect(parsePneuPartLine(t)).toEqual(join);
    const hose = { k: "hose", d: 8, a: { comp: "#1", port: "1" }, b: { comp: "#2", port: "4" }, radius: 30.5, via: [[0, 0, 100], [10, -5, 50]] };
    for (const t of ['pneumatika hadice 8 "#1" 1 "#2" 4 poloměr 30,5 přes 0 0 100 10 -5 50', 'pneumatics hose 8 #1 1 #2 4 radius 30.5 via 0 0 100 10 -5 50', "pneumatik schlauch 8 #1 1 #2 4 radius 30,5 über 0 0 100 10 -5 50"]) expect(parsePneuPartLine(t)).toEqual(hose);
    expect(parsePneuPartLine("pneumatika hadice obnovit")).toEqual({ k: "reroute" });
    expect(parsePneuPartLine("pneumatics ports")).toEqual({ k: "ports" });
  });
  it("výpočet válce je jiný příkaz a špatný zápis řekne, co chybí", () => {
    expect(parsePneuPartLine("pneumatika válec 50/20 zdvih 200 hadice 6")).toBeNull();
    expect(() => parsePneuPartLine('pneumatika hadice "A" 1 "B" 2')).toThrow(/průměr hadice/);
    expect(() => parsePneuPartLine('pneumatika spojit "A" 1 "B"')).toThrow(/chybí díl/);
    expect(() => parsePneuPartLine('pneumatika hadice 8 "A" 1 "B" 2 přes 1 2')).toThrow(/trojice/);
    expect(() => parsePneuPartLine('pneumatika spojit "A" 1 "B" 2 kolem 3')).toThrow(/kolem/);
  });
});

describe("spojení", () => {
  const turned: Vec3 = [30, -40, 75];
  it("přípojky dosednou na sebe osami proti sobě i u natočeného dílu", () => {
    const d = asm(["nástrčné šroubení 8 G1/4", [500, 1, 2]], ["válec ISO 15552 50x100"]);
    d.components![1].placement.rotation = turned;
    const j = joinParts(d, { comp: "#1", port: "závit" }, { comp: "#2", port: "1" }, 30);
    const [a, b] = [findPort(j.doc, { comp: "#1", port: "závit" }), findPort(j.doc, { comp: "#2", port: "1" })];
    expect(len(sub(a.at, b.at))).toBeLessThan(1e-6);
    expect(dot(a.z, b.z)).toBeCloseTo(-1, 9);
    expect(j.doc.components![1]).toBe(d.components![1]);
  });
  it("co k sobě nepatří, nespojí – a řekne proč", () => {
    const d = asm(["nástrčné šroubení 8 G1/8"], ["válec ISO 15552 50x100"], ["válec ISO 15552 50x100"]);
    expect(() => joinParts(d, { comp: "#1", port: "závit" }, { comp: "#2", port: "1" })).toThrow(/stejný rozměr/);
    expect(() => joinParts(d, { comp: "#2", port: "1" }, { comp: "#3", port: "1" })).toThrow(/chybí mezi nimi/);
    expect(() => joinParts(d, { comp: "#2", port: "9" }, { comp: "#3", port: "1" })).toThrow(/má: 1/);
  });
  it("přisune i to, co je k dílu připojené; ukotvený díl zůstane a přijede druhý", () => {
    let d = lock(asm(["nástrčné šroubení 8 G1/4", [9, 9, 9]], ["rozvaděč 5/2 G1/4", [300, 0, 0]], ["válec ISO 15552 50x100"]), 0, 1);
    expect(bound(d, d.components![0].id).size).toBe(2);
    const before = sub(d.components![1].placement.position, d.components![0].placement.position);
    const j = joinParts(d, { comp: "#1", port: "závit" }, { comp: "#3", port: "2" });
    expect(len(sub(j.doc.components![1].placement.position, j.doc.components![0].placement.position))).toBeCloseTo(len(before), 6);
    d = { ...d, components: d.components!.map((c, i) => (i === 1 ? { ...c, fixed: true } : c)) };
    const k = joinParts(d, { comp: "#1", port: "závit" }, { comp: "#3", port: "2" });
    expect(k.doc.components![1]).toBe(d.components![1]);
    expect(k.doc.components![2].placement.position).not.toEqual([0, 0, 0]);
  });
  it("vidlice na pístnici nechá venku závit, který se do ní nevejde", () => {
    const d = asm(["vidlice na pístnici M16x1,5", [200, 0, 0]], ["válec ISO 15552 50x100"]);
    expect(joinParts(d, { comp: "#1", port: "závit" }, { comp: "#2", port: "pístnice" }).gap).toBe(4);
    expect(joinParts(d, { comp: "#1", port: "závit" }, { comp: "#2", port: "pístnice" }, 0, 10).gap).toBe(10);
  });
  it("díly vložené přes sebe nejsou spojené, spojené ano", () => {
    const d = asm(["vidlice válce 50 MP2"], ["válec ISO 15552 50x100"]);
    const p = findPort(d, { comp: "#2", port: "vzadu" });
    expect(occupant(d, p)).toBeNull();
    expect(occupant(lock(d, 0, 1), p)?.comp.id).toBe(d.components![0].id);
  });
});

describe("hadice", () => {
  const up: Vec3 = [0, 0, 1];
  const cases: [string, Vec3, Vec3, Vec3, Vec3][] = [
    ["proti sobě v ose", [0, 0, 0], up, [0, 0, 200], [0, 0, -1]], ["proti sobě mimo osu", [0, 0, 0], up, [60, 0, 300], [0, 0, -1]], ["obě nahoru", [0, 0, 0], up, [150, 0, 40], up],
    ["do pravého úhlu", [0, 0, 0], up, [200, 0, 200], [-1, 0, 0]], ["obě nahoru blízko sebe", [0, 0, 0], up, [20, 0, 0], up], ["zády k sobě", [0, 0, 0], up, [0, 0, -100], [0, 0, -1]], ["mimoběžně", [0, 0, 0], up, [120, 90, 30], [0, -1, 0]],
  ];
  it.each(cases)("%s: drží poloměr, vychází kolmo ze šroubení a končí v něm", (_n, a, za, b, zb) => {
    const d = 8;
    const R = minRadius(d);
    const r = routeHose({ at: a, z: za }, { at: b, z: zb }, d, R)!;
    expect(r).not.toBeNull();
    for (const s of r.path.segs) if (s.kind === "bend") expect(s.r).toBeGreaterThanOrEqual(R - 1e-9);
    expect(len(sub(r.pts[0], add(a, scale(za, -hoseIn(d)))))).toBeLessThan(1e-9);
    expect(len(sub(r.pts[r.pts.length - 1], add(b, scale(zb, -hoseIn(d)))))).toBeLessThan(1e-9);
    expect(r.path.length).toBeGreaterThan(len(sub(a, b)));
  });
  it("kde se poloměr nevejde, dráhu nevymyslí", () => {
    expect(routeHose({ at: [0, 0, 0], z: up }, { at: [30, 0, 20], z: [0, 0, -1] }, 8, 400, [[10, 0, 10]])).toBeNull();
  });
  it("po posunu dílu se pozná, že nesedí, a vede se znovu", () => {
    const d = asm(["nástrčné šroubení 8 G1/4"], ["nástrčné šroubení 8 G1/4", [200, 0, 0]]);
    const [a, b] = ["#1", "#2"].map((c) => findPort(d, { comp: c, port: "hadice" }));
    const h = layHose(a, b, 8, HOSES[8].R, []);
    const c = partComponent(h.doc, { position: h.at }, { hose: { a: { comp: a.comp.id, port: a.id }, b: { comp: b.comp.id, port: b.id }, d: 8, radius: HOSES[8].R, via: [] } });
    const full: CadDoc = { ...d, components: [...d.components!, c] };
    expect(hoseGap(full, c)).toBeLessThan(1e-6);
    expect(rerouteHoses(full).done).toEqual([]);
    const moved: CadDoc = { ...full, components: full.components!.map((x, i) => (i === 1 ? { ...x, placement: { position: [260, 30, 0], rotation: [0, 0, 0] } } : x)) };
    expect(hoseGap(moved, c)).toBeGreaterThan(50);
    const n = rerouteHoses(moved);
    expect(n.done).toHaveLength(1);
    expect(hoseGap(n.doc, n.doc.components![2])).toBeLessThan(1e-6);
    const lost = { ...moved, components: [moved.components![0], moved.components![2]] };
    expect(rerouteHoses(lost).failed[0].why).toContain("není");
  });
});

describe("kusovník", () => {
  const info = () => ({ massKg: 1 });
  it("válec s pístnicí je jeden řádek s celou hmotností, dva válce jeden řádek se 2 ks", () => {
    const d = asm(["válec ISO 15552 50x100"], ["tlumič hluku G1/8"], ["válec ISO 15552 50x100"], ["tlumič hluku G1/8"]);
    d.components![1] = { ...d.components![1], inside: d.components![0].id };
    d.components![3] = { ...d.components![3], inside: d.components![2].id };
    const rows = computeBom(d, info);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ qty: 2, massKg: 2, kind: "buy" });
    expect(computeBom(d, info, { structured: true })).toHaveLength(1);
    expect(computeBom({ ...d, components: [d.components![1]] }, info)).toHaveLength(1);
  });
});
