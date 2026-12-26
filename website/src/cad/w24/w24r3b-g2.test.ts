/**
 * Vlna 24, kolo 3b, stopa g2 – modelové prvky, které v protokolu TEXT/GUI (3. 12. 2026, produkce 29. 11.) selhaly oběma
 * cestami (MOD-thicken, MOD-sheet.rib, MOD-gear.wormwheel, MOD-surf.patch, MOD-surf.extend, MOD-sheet.unfold).
 *
 * Přesný scénář protokolu: R = dokument s prvkem uloženým z ručního rozhraní (myš), T = tentýž dokument bez posledního
 * prvku + textový příkaz `prvek …` z protokolu; po každém `stav` a `kontrola přesně`. Běh jde stejným enginem jako CLI
 * mncad (skutečné jádro v procesu). Kontrola z přesné kontroly: platnost (vcheck=exact), objem > 0, počet těles.
 * Dokumenty mají neutrální názvy, geometrie je ze vstupů protokolu (neutrální zkušební díly auditu).
 */
import { beforeAll, describe, expect, it } from "vitest";
import { AGENT_GUIDE } from "../agent-guide";
import type { EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import type { RunReport } from "../engine/protocol-types";
import { runReport } from "../engine/run-protocol";
import { setLang } from "../i18n";
import { realHost } from "../w22/real-host";

/** vstupy protokolu (PA_12 ř. 29–35, PA_07 ř. 36–49, PA_05b ř. 15–21, PA_10 ř. 36–42, PA_09 ř. 29–35) */
const SCEN = {
  thicken: {
    cmd: "prvek thicken faces=[0] thickness=2 mode=\"add\"",
    doc: {"app":"mnastrojarna-cad","version":2,"material":"ocel","kind":"part","name":"Plocha A","features":[{"id":"a0nkxx8","name":"Skica 1","type":"sketch","plane":{"kind":"base","name":"XY","offset":0},"entities":[{"id":"z7wbzeo","type":"line","a":[-10,0],"b":[10,0]}],"constraints":[{"id":"dwfi7tn","type":"horizontal","refs":[{"e":"z7wbzeo","k":"self"}]}],"dims":[]},{"id":"a0y5i39","name":"Skica 2","type":"sketch","plane":{"kind":"base","name":"YZ","offset":0},"entities":[{"id":"l8le7xo","type":"arc","a":[0,0],"b":[20,20],"c":[0,40]}],"constraints":[],"dims":[]},{"id":"fnhfbny","name":"Tažení plochy 1","type":"ext","ext":"surf.sweep","data":{"profileId":"a0nkxx8","pathId":"a0y5i39","frenet":false}},{"id":"frwognd","name":"Zesílit plochu 1","type":"ext","ext":"surf.thicken","data":{"thickness":2,"side":"reverse","mode":"add"},"suppressed":false},{"id":"v1plgza","name":"Zesílit 1","type":"thicken","faces":[0],"thickness":2,"mode":"add","faceSigs":{"0":{"t":"CYLINDRE","c":[-2.6858017310136364e-16,12.73239545458561,19.999999995828247],"s":1256.6370614359173,"r":20,"n":6}}}]},
  },
  rib: {
    cmd: "prvek sheet.rib sketchId=\"p3ujhnw\" width=8 height=4",
    doc: {"app":"mnastrojarna-cad","version":2,"material":"ocel","kind":"part","name":"Plech B","features":[{"id":"535o8l7","name":"Skica 1","type":"sketch","plane":{"kind":"base","name":"XY","offset":0},"entities":[{"id":"gzwahta","type":"rect","cx":0,"cy":0,"w":120,"h":80,"r":0,"angle":0}],"constraints":[],"dims":[]},{"id":"vjndgt7","name":"Základní plech 1","type":"ext","ext":"sheet.base","data":{"sketchId":"535o8l7","direction":"symmetric","t":3,"r":3,"k":0.4}},{"id":"zhxjobt","name":"Skica 2","type":"sketch","plane":{"kind":"base","name":"XY","offset":0},"entities":[{"id":"5ug53o0","type":"circle","cx":-30,"cy":0,"r":10},{"id":"vcjxxmj","type":"rect","cx":20,"cy":0,"w":20,"h":20,"r":0,"angle":0}],"constraints":[],"dims":[]},{"id":"7hj075p","name":"Výřez 1","type":"ext","ext":"sheet.cut","data":{"sketchId":"zhxjobt"}},{"id":"071ychn","name":"Rohová úleva 1","type":"ext","ext":"sheet.relief","data":{"point":[0,0,0],"kind":"rect","size":10,"axis":{"kind":"faceNormal","ref":{"kind":"face","index":1,"sig":{"t":"PLANE","c":[0.16034250481386003,1.5824772422348013e-15,1.5],"s":8885.84073464102}}},"pointRef":{"kind":"vertex","index":5,"sig":{"t":"V","c":[-60,40,1.5],"s":0}}}},{"id":"p3ujhnw","name":"Skica 3","type":"sketch","plane":{"kind":"custom","origin":[0.323026,-0.105803,1.5],"normal":[0,0,1],"xDir":[1,0,0],"label":"Plocha 5"},"entities":[{"id":"ntqrv0d","type":"line","a":[-30,24],"b":[30,24]}],"constraints":[],"dims":[]},{"id":"jhnccfw","name":"Prolis (žebro) 1","type":"ext","ext":"sheet.rib","data":{"sketchId":"p3ujhnw","width":8,"height":4}}]},
  },
  worm: {
    cmd: "prvek gear.wormwheel m=2 z=30 q=10 z1=1 b=0 x=0 hand=\"right\" alpha=20 bore=0 keyway=ne hubD=0 hubL=0 hubSide=\"top\" setScrew=\"\" holesN=0 holesD=0 holesPcd=0 webT=0 aw=0 jn=0 out=\"wheel\" mode=\"new\" position=[0,0,0] axis={\"kind\":\"axis\",\"axis\":\"Z\"} turn=0",
    doc: {"app":"mnastrojarna-cad","version":2,"material":"ocel","kind":"part","name":"Kolo C","features":[{"id":"kr96ddb","name":"Šnekové kolo m2 z30","type":"ext","ext":"gear.wormwheel","data":{"m":2,"z":30,"q":10,"z1":1,"b":0,"x":0,"hand":"right","alpha":20,"bore":0,"keyway":false,"hubD":0,"hubL":0,"hubSide":"top","setScrew":"","holesN":0,"holesD":0,"holesPcd":0,"webT":0,"aw":0,"jn":0,"out":"wheel","mode":"new","position":[0,0,0],"axis":{"kind":"axis","axis":"Z"},"turn":0}}]},
  },
  patch: {
    cmd: "prvek surf.patch edges=[0,1,3,4,5,6]",
    doc: {"app":"mnastrojarna-cad","version":2,"material":"ocel","kind":"part","name":"Plocha D","features":[{"id":"sakvm7e","name":"Skica 1","type":"sketch","plane":{"kind":"base","name":"YZ","offset":0},"entities":[{"id":"xu7p84z","type":"line","a":[0,0],"b":[10,0]},{"id":"doip8cm","type":"line","a":[10,0],"b":[10,5]}],"constraints":[{"id":"x4x7nfd","type":"fixed","refs":[{"e":"xu7p84z","k":"a"}],"value":[0,0]},{"id":"s0gua5c","type":"fixed","refs":[{"e":"xu7p84z","k":"b"}],"value":[10,0]},{"id":"k6b1y1b","type":"fixed","refs":[{"e":"doip8cm","k":"a"}],"value":[10,0]},{"id":"007nvts","type":"fixed","refs":[{"e":"doip8cm","k":"b"}],"value":[10,5]}],"dims":[]},{"id":"3gfkytj","name":"Vysunutí 1","type":"extrude","sketchId":"sakvm7e","distance":20,"symmetric":false,"reverse":false,"mode":"new","thin":{"side":"mid","t1":2},"dir":{"kind":"axis","axis":"X"},"suppressed":true},{"id":"2v7xlqh","name":"Plošné vysunutí 1","type":"ext","ext":"surf.extrude","data":{"sketchId":"sakvm7e","distance":20,"symmetric":false,"reverse":false}},{"id":"lcpqxae","name":"Záplata z hran 1","type":"ext","ext":"surf.patch","data":{"edges":[0,1,3,4,5,6],"edgesSigs":{"0":{"t":"LINE","c":[10,0,0],"s":20,"n":7},"1":{"t":"LINE","c":[0,5,0],"s":10,"n":7},"3":{"t":"LINE","c":[20,5,0],"s":10,"n":7},"4":{"t":"LINE","c":[0,10,2.5],"s":5,"n":7},"5":{"t":"LINE","c":[10,10,5],"s":20,"n":7},"6":{"t":"LINE","c":[20,10,2.5],"s":5,"n":7}}}}]},
  },
  extend: {
    cmd: "prvek surf.extend faces=[0] length=10",
    doc: {"app":"mnastrojarna-cad","version":2,"material":"ocel","kind":"part","name":"Plocha E","features":[{"id":"1wj8inn","name":"Skica 1","type":"sketch","plane":{"kind":"base","name":"XY","offset":0},"entities":[{"id":"tti10z0","type":"circle","cx":0,"cy":0,"r":20}],"constraints":[],"dims":[]},{"id":"v51ebbd","name":"Skica 2","type":"sketch","plane":{"kind":"base","name":"XY","offset":40},"entities":[{"id":"cthrcke","type":"circle","cx":0,"cy":0,"r":10}],"constraints":[],"dims":[]},{"id":"f4m1big","name":"Šablonování 1","type":"loft","sketchIds":["v51ebbd"],"ruled":false,"mode":"new","startDir":{"kind":"angle","deg":30,"keepSide":true},"startLen":8,"endPoint":{"kind":"csys"},"suppressed":true},{"id":"zccqtz3","name":"Skica 3","type":"sketch","plane":{"kind":"base","name":"XY","offset":20},"entities":[{"id":"eqv6zq8","type":"circle","cx":0,"cy":0,"r":26}],"constraints":[],"dims":[]},{"id":"f6nu71c","name":"Šablonování ploch 1","type":"ext","ext":"surf.loft","data":{"sketchIds":["v51ebbd","zccqtz3","1wj8inn"],"ruled":false},"suppressed":true},{"id":"rl505g4","name":"Plošné vysunutí 1","type":"ext","ext":"surf.extrude","data":{"sketchId":"1wj8inn","distance":20,"symmetric":false,"reverse":false}},{"id":"q08a45b","name":"Prodloužit plochu 1","type":"ext","ext":"surf.extend","data":{"faces":[0],"length":10,"facesSigs":{"0":{"t":"CYLINDRE","c":[-7.105427357601002e-15,-2.1845138684072123e-15,10],"s":2513.2741228718346,"r":20,"n":1}}}}]},
  },
  unfold: {
    cmd: "prvek sheet.unfold ",
    doc: {"app":"mnastrojarna-cad","version":2,"material":"ocel","kind":"part","name":"Plech F","features":[{"id":"535o8l7","name":"Skica 1","type":"sketch","plane":{"kind":"base","name":"XY","offset":0},"entities":[{"id":"gzwahta","type":"rect","cx":0,"cy":0,"w":120,"h":80,"r":0,"angle":0}],"constraints":[],"dims":[]},{"id":"vjndgt7","name":"Základní plech 1","type":"ext","ext":"sheet.base","data":{"sketchId":"535o8l7","direction":"symmetric","t":3,"r":3,"k":0.4}},{"id":"zhxjobt","name":"Skica 2","type":"sketch","plane":{"kind":"base","name":"XY","offset":0},"entities":[{"id":"5ug53o0","type":"circle","cx":-30,"cy":0,"r":10},{"id":"vcjxxmj","type":"rect","cx":20,"cy":0,"w":20,"h":20,"r":0,"angle":0}],"constraints":[],"dims":[]},{"id":"7hj075p","name":"Výřez 1","type":"ext","ext":"sheet.cut","data":{"sketchId":"zhxjobt"}},{"id":"071ychn","name":"Rohová úleva 1","type":"ext","ext":"sheet.relief","data":{"point":[0,0,0],"kind":"rect","size":10,"axis":{"kind":"faceNormal","ref":{"kind":"face","index":1,"sig":{"t":"PLANE","c":[0.16034250481386003,1.5824772422348013e-15,1.5],"s":8885.84073464102}}},"pointRef":{"kind":"vertex","index":5,"sig":{"t":"V","c":[-60,40,1.5],"s":0}}}},{"id":"p3ujhnw","name":"Skica 3","type":"sketch","plane":{"kind":"custom","origin":[0.323026,-0.105803,1.5],"normal":[0,0,1],"xDir":[1,0,0],"label":"Plocha 5"},"entities":[{"id":"ntqrv0d","type":"line","a":[-30,24],"b":[30,24]}],"constraints":[],"dims":[]},{"id":"jhnccfw","name":"Prolis (žebro) 1","type":"ext","ext":"sheet.rib","data":{"sketchId":"p3ujhnw","width":6,"height":2},"suppressed":true},{"id":"j1lfsf1","name":"Skica 4","type":"sketch","plane":{"kind":"base","name":"XY","offset":0},"entities":[{"id":"2pqvhw3","type":"line","a":[-30,24],"b":[30,24]}],"constraints":[],"dims":[]},{"id":"g979xny","name":"Prolis (žebro) 2","type":"ext","ext":"sheet.rib","data":{"sketchId":"j1lfsf1","width":8,"height":4},"suppressed":true},{"id":"1tm88hf","name":"Lem 1","type":"ext","ext":"sheet.hem","data":{"edges":[9],"length":8,"kind":"teardrop","radius":2,"closeAngle":45,"flip":false,"position":"bendOutside","edgeGeom":[null],"edgesSigs":{"9":{"t":"LINE","c":[60,0,1.5],"s":80,"n":33}}}},{"id":"a9dg4km","name":"Rozvinout 1","type":"ext","ext":"sheet.unfold","data":{}}]},
  },
} as const;
type Key = keyof typeof SCEN;

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

const R = (k: Key) => `${SCEN[k].doc.name} R`;
const T = (k: Key) => `${SCEN[k].doc.name} T`;
/** skript obou cest; `extra` = další řádky na konec (nad dokumentem T) */
function script(k: Key, extra: string[] = []): string {
  const { doc, cmd } = SCEN[k];
  const t = { ...doc, name: T(k), features: doc.features.slice(0, -1) };
  return [JSON.stringify({ ...doc, name: R(k) }), "stav", "kontrola přesně", JSON.stringify(t), cmd, "stav", "kontrola přesně", ...extra].join("\n");
}
const run = async (text: string) => runReport(new MemoryWorkspace(), text, host());

type Check = { V: number; solids: number; valid: string; vcheck: string; min: number[]; max: number[]; holes: string };
/** poslední řádek přesné kontroly dokumentu (`= Lx check "<doc>" part V=… solids=… valid=… vcheck=…`) */
function check(r: RunReport, doc: string, nth = -1): Check {
  const all = r.entries.filter((e) => e.code === "check" && e.doc === doc && e.text.startsWith("part "));
  const e = all.at(nth);
  expect(e, `kontrola ${doc}: ${JSON.stringify(r.entries.filter((x) => x.doc === doc).map((x) => x.text))}`).toBeTruthy();
  const t = e!.text;
  const m = (re: RegExp) => re.exec(t)?.[1] ?? "";
  const bb = /bbox=([-\d.,]+)\.\.([-\d.,]+)/.exec(t);
  const holes = r.entries.filter((x) => x.code === "check" && x.doc === doc && x.line === e!.line && x.text.startsWith("holes=")).map((x) => x.text).join("\n");
  return { V: Number(m(/ V=([-\d.]+)cm3/)), solids: Number(m(/solids=(\d+)/)), valid: m(/valid=(\w+)/), vcheck: m(/vcheck=(\w+)/), min: bb![1].split(",").map(Number), max: bb![2].split(",").map(Number), holes };
}
const codes = (r: RunReport, doc: string, code: string) => r.entries.filter((e) => e.doc === doc && e.code === code).map((e) => e.text);
const exactOk = (c: Check, solids: number) => {
  expect(c.valid).toBe("1");
  expect(c.vcheck).toBe("exact");
  expect(c.solids).toBe(solids);
};

describe("MOD-thicken – Zesílit válcovou plochu zesílené plochy (dřív záporný objem −2 387,6 mm³)", () => {
  it("obě cesty: 1 platné těleso, kladný objem = půlmezikruží R18..22 × 20, nástroj přidá 2 387,6 mm³", async () => {
    const r = await run(script("thicken"));
    const v = (Math.PI * (22 ** 2 - 18 ** 2) * 20) / 2 / 1000; // cm³
    for (const doc of [R("thicken"), T("thicken")]) {
      const c = check(r, doc);
      exactOk(c, 1);
      expect(c.V).toBeGreaterThan(0);
      expect(Math.abs(c.V - v)).toBeLessThan(0.001);
      expect(codes(r, doc, "feature.warning")).toEqual([]);
    }
    expect(r.entries.some((e) => e.doc === T("thicken") && e.level === "ok" && /Zesílení 1 \(thicken\) · přidáno 2387,6 mm³/.test(e.text))).toBe(true);
  }, 120_000);
});

describe("MOD-sheet.rib – Prolis (žebro) ze skici na ploše plechu (dřív zmizel celý díl: 0 těles, V = 0)", () => {
  it("obě cesty: plech zůstane 1 platným tělesem, výstupek 60 × 8 × 4 přidá objem a výšku", async () => {
    const r = await run(script("rib"));
    for (const doc of [R("rib"), T("rib")]) {
      const c = check(r, doc);
      exactOk(c, 1);
      // plech před žebrem 26,583 cm³ (deska 120 × 80 × 3 − Ø20 − 20 × 20 − úleva); zaoblený výstupek < hranol 1,92 cm³
      expect(c.V).toBeGreaterThan(26.583 + 1);
      expect(c.V).toBeLessThan(26.583 + 1.92);
      expect(c.max[2]).toBeCloseTo(1.5 + 4, 3);
      expect(codes(r, doc, "feature.failed")).toEqual([]);
    }
  }, 120_000);
});

describe("MOD-gear.wormwheel – šnekové kolo m2 z30 q10 z1=1 pravé (dřív přesná kontrola: 90 vadných ploch)", () => {
  // vlna 24 kolo 4, stopa x3b (PAIR-08): boky kola = obálka šneku (dřív šroubová evolventa, 43,179 cm³) – zuby mimo střední
  // rovinu jsou silnější (řez šneku tam protíná závit na větším poloměru), objem 45,243 cm³ = integrál přesných ploch řezů
  // obálky (Simpson, 121 řezů: 45 242,9 mm³). Mezistav s jednou záplatou přes dno a oba boky měl 45,698 – záplata se v ostrém
  // rohu boku a dna daleko od střední roviny vlnila
  it("obě cesty: těleso přesně platné, 1 těleso, objem 45,243 cm³ (obálka šneku, x3b)", async () => {
    const r = await run(script("worm"));
    for (const doc of [R("worm"), T("worm")]) {
      const c = check(r, doc);
      exactOk(c, 1);
      expect(Math.abs(c.V - 45.243)).toBeLessThan(0.002);
      expect(codes(r, doc, "check.invalid")).toEqual([]);
    }
  }, 240_000);
  // vlna 24 kolo 4 (TG2-PRESNA-KONTROLA, GEAR-09): rozhoduje STEP, jak ho načte příjemce (bez přepočtu tolerancí). Stopa x2:
  // zápis STEP zpřesní p-křivky hran (odchylka 3D křivky od plochy pod 1e-7 mm) → soubor po zpětném načtení přesně platný,
  // ✓ věrná kopie s doloženou poznámkou o zpřesnění (dřív 90 vadných ploch z 242 → ✗ out.reload-invalid). Stopa x3b: kolo
  // jako obálka šneku má 2 záplaty na zub a pás bez booleovského odběru hrdla – p-křivky jsou přesné už ze stavby, zpřesnění
  // při zápisu nemusí nastat; pokud nastane, poznámka má dál stejný tvar
  it("export STEP kola (cesta textem): kontrola zpětným načtením ✓ věrná kopie, žádné out.reload-invalid", async () => {
    const r = await run(script("worm", ["export step"]));
    expect(codes(r, T("worm"), "out.reload-invalid")).toEqual([]);
    const ok = r.entries.filter((e) => e.level === "ok" && /kontrola STEP: .*→ věrná kopie modelu/.test(e.text));
    expect(ok.length).toBe(1);
    expect(ok[0].text).toMatch(/→ věrná kopie modelu(?: · p-křivky zpřesněny při zápisu: hran \d+ \(odchylka 3D křivek od ploch [\d,]+e-\d+ → [\d,]+e-8 mm\))?/);
    expect(r.entries.filter((e) => e.doc === T("worm") && e.level === "error").map((e) => e.text)).toEqual([]);
  }, 240_000);
});

describe("MOD-surf.patch – Záplata z hran po celém okraji plochy tvaru L (dřív model přesně neplatný, valid=0)", () => {
  // vlna 24 kolo 4, x3a (PL-020): G0 výplň prostorové smyčky = Coonsova plocha s přesnými hranicemi – projde (dřív odmítnuta)
  it("obě cesty: přesně neplatná záplata se odmítne s vysvětlením, model zůstane přesně platný; G0 výplň téže smyčky (Coons) i G1 výplň projdou", async () => {
    const t = { ...SCEN.patch.doc, features: SCEN.patch.doc.features.slice(0, -1) };
    const r = await run(
      script("patch", [
        JSON.stringify({ ...t, name: "Výplň G0" }),
        'prvek surf.fill edges=[0,1,3,4,5,6] continuity="G0"',
        "kontrola přesně",
        JSON.stringify({ ...t, name: "Výplň G1" }),
        'prvek surf.fill edges=[0,1,3,4,5,6] continuity="G1"',
        "kontrola přesně",
      ]),
    );
    for (const doc of [R("patch"), T("patch")]) {
      expect(codes(r, doc, "feature.failed").join("\n")).toMatch(/Záplata z hran: plocha proložená touto prostorovou smyčkou je přesnou kontrolou neplatná .* záplata odmítnuta, model zůstává v posledním platném stavu/);
      const c = check(r, doc);
      exactOk(c, 0); // otevřené plochy: 0 těles, ale přesně platné (dřív valid=0)
      expect([...c.min, ...c.max]).toEqual([0, 0, 0, 20, 10, 5]); // plocha L beze změny
    }
    expect(codes(r, "Výplň G0", "feature.failed")).toEqual([]);
    exactOk(check(r, "Výplň G0"), 0);
    expect(codes(r, "Výplň G0", "check.invalid")).toEqual([]);
    expect(codes(r, "Výplň G1", "feature.failed")).toEqual([]);
    exactOk(check(r, "Výplň G1"), 0);
  }, 180_000);

  it("výplň kruhového otvoru v rovině: obě půlkruhové hrany (G0 / G1 / G2) = přesně platná výplň; jen jedna = neuzavřená smyčka, odmítnuta", async () => {
    const plate = { app: "mnastrojarna-cad", version: 2, material: "ocel", kind: "part", features: [
      { id: "s1", name: "Skica 1", type: "sketch", plane: { kind: "base", name: "XY", offset: 0 }, entities: [{ id: "r1", type: "rect", cx: 0, cy: 0, w: 60, h: 60, r: 0, angle: 0 }, { id: "c1", type: "circle", cx: 0, cy: 0, r: 10 }], constraints: [], dims: [] },
      { id: "p1", name: "Rovinná plocha 1", type: "ext", ext: "surf.planar", data: { sketchId: "s1" } },
    ] };
    // hrany 0–3 obdélník, 4 a 5 půlkruhy otvoru
    const cases: [string, string, string][] = [["Otvor G0", "[4,5]", "G0"], ["Otvor G1", "[4,5]", "G1"], ["Otvor G2", "[4,5]", "G2"], ["Půlkruh G1", "[4]", "G1"]];
    const r = await run(cases.flatMap(([n, e, g]) => [JSON.stringify({ ...plate, name: n }), `prvek surf.fill edges=${e} continuity="${g}"`, "kontrola přesně"]).join("\n"));
    for (const [doc] of cases.slice(0, 3)) {
      expect(codes(r, doc, "feature.failed"), doc).toEqual([]);
      expect(codes(r, doc, "feature.warning"), doc).toEqual([]);
      exactOk(check(r, doc), 0);
    }
    expect(codes(r, "Půlkruh G1", "feature.failed").join("\n")).toMatch(/Výplň N-stran: vybrané hrany netvoří uzavřenou smyčku .* výplň odmítnuta/);
    exactOk(check(r, "Půlkruh G1"), 0);
    expect(codes(r, "Půlkruh G1", "check.invalid")).toEqual([]);
  }, 180_000);

  it("návod pro AI: odmítnutí přesně neplatné výplně / záplaty a celá smyčka otvoru", () => {
    expect(AGENT_GUIDE).toMatch(/Výplň \(\\?`?surf\.fill\\?`?\) i záplata \(\\?`?surf\.patch\\?`?\), kterou přesná kontrola neuzná, se odmítne ✗/);
    expect(AGENT_GUIDE).toMatch(/kružnice otvoru jsou dvě půlkruhové hrany/);
  });
});

describe("MOD-surf.extend – Prodloužit válcovou plochu o 10 mm (dřív „k.get is not a function“)", () => {
  it("obě cesty: prvek se postaví, plášť R20 výšky 20 se prodlouží na obou koncích (Z −10…30), plocha přesně platná", async () => {
    const r = await run(script("extend"));
    for (const doc of [R("extend"), T("extend")]) {
      expect(codes(r, doc, "feature.failed")).toEqual([]);
      expect(r.entries.filter((e) => e.doc === doc).map((e) => e.text).join("\n")).not.toMatch(/is not a function/);
      const c = check(r, doc);
      exactOk(c, 0);
      expect([...c.min, ...c.max]).toEqual([-20, -20, -10, 20, 20, 30]);
    }
    expect(r.entries.some((e) => e.doc === T("extend") && e.level === "ok" && /Prodloužit plochu \(ext\)/.test(e.text))).toBe(true);
  }, 120_000);
});

describe("MOD-sheet.unfold – rozvin plechu s výřezy ze střední roviny a lemem (dřív výřezy vynechány, 0 děr)", () => {
  it("obě cesty: bez varování o vynechaném výřezu; rozvin = (obrys − úleva − Ø20 − 20 × 20) · 3 a díra Ø20 zůstane", async () => {
    const r = await run(script("unfold"));
    for (const doc of [R("unfold"), T("unfold")]) {
      expect(codes(r, doc, "feature.warning")).toEqual([]);
      const c = check(r, doc);
      exactOk(c, 1);
      expect(c.max[2] - c.min[2]).toBeCloseTo(3, 6); // rovná tabule tloušťky 3
      const flat = (((c.max[0] - c.min[0]) * (c.max[1] - c.min[1]) - 25 - Math.PI * 100 - 400) * 3) / 1000;
      expect(Math.abs(c.V - flat)).toBeLessThan(0.002);
      expect(c.holes).toMatch(/hole d=20 through=1/);
    }
  }, 120_000);
});
