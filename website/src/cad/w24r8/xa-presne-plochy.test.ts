/**
 * Vlna 24 kolo 8, stopa xa – RES7-XV-KUZEL, RES7-XV-TV034: analytické plochy (kužel, koule, anuloid) po zápisu STEP
 * a zpětném načtení přesně platné, objem = model. Oprava je v jednom místě exportu (writeStepFile → formats/step-surfaces.ts
 * + práh zpřesnění p-křivek ve formats/step-pcurves.ts), obecně – ne podle názvu dílu:
 *  - KUZEL: zaoblení u špičky kužele dává „vřetenový“ anuloid (velký poloměr < malý); zapisovač ho jako TOROIDAL_SURFACE
 *    zapsat nesmí a převede ho na rotační plochu s APROXIMOVANOU tvořicí kružnicí (B-splajn 1e-6) → hrany od plochy ~4e-7,
 *    čtečka odhadne toleranci z 23 vzorků, přesná kontrola mezi nimi najde víc (1 z 5 ploch vadná). Teď se plocha předá
 *    zapisovači jako rotační plocha s přesnou kružnicí (SURFACE_OF_REVOLUTION + CIRCLE).
 *  - TV034: průnik kužele s koulí – hrany průsečnice mají toleranci 1,23e-7, tedy pod dřívějším prahem zpřesnění 1,5e-7,
 *    a p-křivky na kouli se od 3D křivek odchylují ~1,2e-7 → po načtení 3 ze 7 ploch vadné. Práh je teď 1,0001e-7 (zpřesní
 *    se i hrany s tolerancí těsně nad výchozí); totéž dřív u kvádru ∩ koule (1/7), koule rozříznuté přes šev (2/4)
 *    a otvoru v plášti válce přes šev (1/5).
 * Doklad na sadě koulí / kuželů / anuloidů / válců (průnik, odebrání, sjednocení, zaoblení, sražení na kuželi, koule s otvorem),
 * znovuotevření souboru (`otevřít` + `kontrola přesně`) a brána exportu na synteticky poškozeném souboru (step-damage.ts).
 * Neutrální geometrie a názvy.
 */
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import { setLang } from "../i18n";
import { buildDoc } from "../build";
import { exactCheck, solidsVolume } from "../check";
import { writeStepFile } from "../formats/export";
import { exactStepSurfaces, exactTorusEntry, splitSurfaces } from "../formats/step-surfaces";
import { memoryFileSource, type EngineHost, type MemoryFiles } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { finalizeReport } from "../engine/protocol";
import { runReport } from "../engine/run-protocol";
import { realHost } from "../w22/real-host";
import type { CadDoc } from "../types";
import { damageStepEdge, damagedStepKernel } from "./step-damage";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

const docOf = async (text: string): Promise<CadDoc> => {
  if (text.startsWith("{")) return JSON.parse(text) as CadDoc;
  const ws = new MemoryWorkspace();
  await runReport(ws, text, { ...host(), inputs: memoryFileSource({}) });
  return ws.present();
};
const bodyOf = async (text: string) => (await buildDoc(await docOf(text))).body as r.Shape3D;
const stats = (s: r.AnyShape) => {
  const x = exactCheck(s);
  return { valid: x.valid, bad: x.badFaces, faces: x.faces, vol: solidsVolume(s) };
};
const reload = async (bytes: Uint8Array) => stats((await r.importSTEP(new Blob([bytes as BlobPart]))) as r.Shape3D);
const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);
const run = async (text: string, inputs: Record<string, Uint8Array> = {}, kernel?: (k: EngineHost["kernel"]) => EngineHost["kernel"]) => {
  const ws = new MemoryWorkspace();
  const base = host();
  const h = { ...base, kernel: kernel ? kernel(base.kernel) : base.kernel, inputs: memoryFileSource(inputs) };
  const rep = finalizeReport(await runReport(ws, text, h), { full: true });
  return { r: rep, ws, h, out: (h.files as MemoryFiles).files };
};

const CONE = 'nový díl "Kužel Z"\nkužel 20 5 30\nzaoblit 2';
/** průnik dvou kuželů se zakulacenou špičkou (kužel Ø40 → 0 × 50 v ose Y + koule R8 ve špičce, kopie tělesa posunutá k počátku) */
const TWO_CONES = JSON.stringify({
  app: "mnastrojarna-cad", version: 2, kind: "part", name: "Průnik kuželů", material: "ocel",
  features: [
    { id: "k1", name: "Kužel A", type: "cone", radius1: 20, radius2: 0, height: 50, position: [0, 0, 0], axis: "Y", mode: "new" },
    { id: "s1", name: "Koule A", type: "sphere", radius: 8, position: [0, 0, 0], mode: "add", positionRef: { kind: "vertex", index: 1, sig: { t: "V", c: [9.999999747378752e-5, 40, 4.440892098500626e-15], s: 0 } } },
    { id: "c1", name: "Kopie A", type: "copyBody", source: "", translate: [50, 0, 0], newName: "Těleso B" },
    {
      id: "t1", name: "Posun A", type: "transform", translate: [10, 0, 0], rotateAxis: "Z", rotateAngle: 0, scale: 1, body: "Těleso B",
      translateRef: { a: { kind: "edge", index: 0, at: "center", sig: { t: "CIRCLE", c: [30, 2.7192621468937822e-31, -2.4492935982947065e-15], s: 125.66370614359172, r: 20 } }, b: { kind: "csys" } },
    },
    { id: "p1", name: "Průnik A", type: "combine", target: "", tool: "Těleso 1", op: "intersect", keepTool: false },
  ],
  activeBody: "Těleso B",
});

describe("formats/step-surfaces.ts – záznamy textu BREP", () => {
  // P(u,v) anuloidu (OCCT Geom_ToroidalSurface) a rotační plochy (kružnice C(v) otočená kolem osy o úhel u, Rodrigues)
  type V = [number, number, number];
  const add = (a: V, b: V, k = 1): V => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
  const crs = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dt = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const torus = (n: number[], u: number, v: number): V => {
    const [O, Z, X, Y] = [0, 3, 6, 9].map((i) => n.slice(i, i + 3) as V);
    const k = n[12] + n[13] * Math.cos(v);
    return add(add(add(O, X, k * Math.cos(u)), Y, k * Math.sin(u)), Z, n[13] * Math.sin(v));
  };
  const revolution = (entry: string, u: number, v: number): V => {
    const [axL, crL] = entry.split("\n").map((l) => l.split(" ").map(Number));
    expect(axL[0]).toBe(7);
    expect(crL[0]).toBe(2);
    const O = axL.slice(1, 4) as V;
    const A = axL.slice(4, 7) as V;
    const C = crL.slice(1, 4) as V;
    const Xc = crL.slice(7, 10) as V;
    const Yc = crL.slice(10, 13) as V;
    const p = add(add(C, Xc, crL[13] * Math.cos(v)), Yc, crL[13] * Math.sin(v));
    const w = add(p, O, -1);
    const rot = add(add(add([0, 0, 0], w, Math.cos(u)), crs(A, w), Math.sin(u)), A, dt(A, w) * (1 - Math.cos(u)));
    return add(O, rot);
  };
  const tok = (n: number[]) => ["5", ...n.map(String)];

  it("exactTorusEntry: vřetenový anuloid (R < r) → rotační plocha s kružnicí, tytéž body P(u, v) (pravotočivá i levotočivá soustava)", () => {
    const sx = Math.SQRT1_2;
    const cases = [
      [1, 2, 3, 0, 0, 1, 1, 0, 0, 0, 1, 0, 1.5, 2], // osa Z, pravotočivá
      [0, 0, 0, 0, 0, 1, 1, 0, 0, 0, -1, 0, 0.5, 2], // levotočivá (Y = −Z × X)
      [5, -1, 2, sx, 0, sx, sx, 0, -sx, 0, 1, 0, 3, 4], // šikmá osa
    ];
    for (const n of cases) {
      const e = exactTorusEntry(tok(n));
      expect(e, String(n)).not.toBeNull();
      for (const [u, v] of [[0, 0], [1, 2], [2.5, -1], [4, 3], [6, 5.5]]) {
        const a = torus(n, u, v);
        const b = revolution(e!, u, v);
        expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), `${n} u=${u} v=${v}`).toBeLessThan(1e-12);
      }
    }
  });
  it("exactTorusEntry: běžný anuloid (R > r) zůstane (null), R = 0 → koule téže soustavy, jiný záznam null", () => {
    expect(exactTorusEntry(tok([0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 1, 0, 10, 2]))).toBeNull();
    expect(exactTorusEntry(tok([0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 1, 0, 2, 2]))).toBeNull();
    expect(exactTorusEntry(tok([1, 2, 3, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 4]))).toBe("4 1 2 3 0 0 1 1 0 0 0 1 0 4");
    expect(exactTorusEntry(["4", "0", "0", "0", "0", "0", "1", "1", "0", "0", "0", "1", "0", "4"])).toBeNull();
    expect(exactTorusEntry(["5", "0", "0"])).toBeNull();
  });
  it("splitSurfaces: rozdělení podle počtu čísel záznamu (i rotační plocha s křivkou), nesedí-li počet → null", () => {
    const plane = "1 0 0 0 0 0 1 1 0 0 0 1 0".split(" ");
    const torusT = tok([0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 1, 0, 1, 2]);
    const rev = "7 0 0 0 0 0 1 2 1 0 0 0 -1 0 1 0 0 0 0 1 2".split(" ");
    expect(splitSurfaces([...plane, ...torusT, ...rev], 3)?.map((t) => t[0])).toEqual(["1", "5", "7"]);
    expect(splitSurfaces([...plane, ...torusT], 3)).toBeNull();
    expect(splitSurfaces([...plane, "0"], 1)).toBeNull();
    const ext = "6 0 0 1 7 0 0 1 2 2 0 0 0 1 0 0 0 1 1 1".split(" "); // vysunutí B-splajnu
    expect(splitSurfaces([...ext, ...plane], 2)?.map((t) => t.length)).toEqual([20, 13]);
    expect(splitSurfaces(["99", "1"], 1)).toBeNull();
  });
});

describe("RES7-XV-KUZEL: zaoblený kužel – STEP po načtení přesně platný, objem = model", () => {
  it("kužel 20 5 30 + zaoblit 2: vřetenový anuloid zapsán přesně (SURFACE_OF_REVOLUTION s CIRCLE), soubor 0 vadných ploch; bez úprav (refine: false) 1 z 5 vadná", { timeout: 300_000 }, async () => {
    const body = await bodyOf(CONE);
    const m = stats(body);
    expect(m.valid).toBe(true);
    const fix = exactStepSurfaces(body);
    expect(fix?.tori).toBe(1);
    (fix?.shape as { delete?: () => void } | undefined)?.delete?.();
    const bytes = writeStepFile(body);
    const text = new TextDecoder().decode(bytes);
    // rotační plocha s přesnou tvořicí kružnicí (dřív B_SPLINE_CURVE_WITH_KNOTS jako tvořicí křivka)
    expect(text).toMatch(/SURFACE_OF_REVOLUTION\('',#(\d+),#\d+\);[\s\S]*?#\1 = CIRCLE\(/);
    const f = await reload(bytes);
    expect(f, JSON.stringify(f)).toMatchObject({ valid: true, bad: 0, faces: 5 });
    expect(rel(f.vol, m.vol)).toBeLessThan(1e-9);
    // stav zapisovače bez úprav: přesně ta vada z RES7-XV-KUZEL (doklad, že test opravu měří)
    const raw = await reload(writeStepFile(body, undefined, { refine: false }));
    expect(raw).toMatchObject({ valid: false, bad: 1, faces: 5 });
  });
});

describe("RES7-XV-TV034: průnik dvou kuželů se zakulacenou špičkou – STEP po načtení přesně platný, objem = model", () => {
  it("model přesně platný (≈ 11 946 mm³); soubor 0 vadných ploch, objem = model; bez úprav (refine: false) vadné plochy koule", { timeout: 300_000 }, async () => {
    const body = await bodyOf(TWO_CONES);
    const m = stats(body);
    expect(m.valid).toBe(true);
    expect(Math.abs(m.vol - 11_946)).toBeLessThan(1);
    const f = await reload(writeStepFile(body));
    expect(f, JSON.stringify(f)).toMatchObject({ valid: true, bad: 0, faces: m.faces });
    expect(rel(f.vol, m.vol)).toBeLessThan(1e-7);
    const raw = await reload(writeStepFile(body, undefined, { refine: false }));
    expect(raw.valid).toBe(false);
    expect(raw.bad).toBeGreaterThan(0);
  });
});

describe("sada koulí, kuželů a anuloidů: model přesně platný → STEP po načtení přesně platný, objem = model", () => {
  const SET: Record<string, string> = {
    "kužel 20 2 30 + zaoblit 3": 'nový díl "A2"\nkužel 20 2 30\nzaoblit 3',
    "kužel 20 10 30 + zaoblit 1": 'nový díl "A3"\nkužel 20 10 30\nzaoblit 1',
    "kužel se špičkou + zaoblit 2": 'nový díl "A4"\nkužel 20 0 30\nzaoblit 2',
    "koule ∩ kužel": 'nový díl "C1"\nkoule 30\nkužel 30 0 30 v 0 0 -10 průnik',
    "koule − kužel": 'nový díl "C2"\nkoule 30\nkužel 16 4 40 v 0 0 -20 odebrat',
    "koule + kužel": 'nový díl "C3"\nkoule 30\nkužel 20 0 20 v 0 0 10',
    "koule s otvorem v ose": 'nový díl "D1"\nkoule 30\nválec 10 40 v 0 0 -20 odebrat',
    "koule s otvorem bokem": 'nový díl "D3"\nkoule 30\nválec 8 40 v 0 -20 3 osa Y odebrat',
    "koule s otvorem mimo šev": 'nový díl "V1"\nkoule 30\nválec 6 40 v 5 -6 -20 odebrat',
    "koule se slepým otvorem přes šev": 'nový díl "V2"\nkoule 30\nválec 6 20 v 5 0 0 odebrat',
    "kužel + srazit 2": 'nový díl "F1"\nkužel 30 10 20\nsrazit 2',
    "kužel + srazit 1": 'nový díl "F2"\nkužel 20 5 30\nsrazit 1',
    "kvádr ∩ koule": 'nový díl "G1"\nkvádr 20 20 20 střed\nkoule 26 průnik',
    "koule rozříznutá přes šev": 'nový díl "K7"\nkoule 30\nkvádr 40 4 40 v -20 -2 -20 odebrat',
    "válec s otvorem v plášti přes šev": 'nový díl "KA"\nválec 30 30\nválec 6 40 v 15 0 15 osa Y odebrat',
    "kužel + koule ve špičce": 'nový díl "L1"\nkužel 40 0 50 osa Y\nkoule 16 v 0 50 0',
    "anuloid řezaný kvádrem": 'nový díl "I1"\nskica XZ: kružnice 6 v 10 0\nrotovat 360 osa Z\nkvádr 40 40 10 v -20 -20 0 odebrat',
  };
  it("17 dílů: soubor 0 vadných ploch a objem = model (rel. < 1e-6); kvádr ∩ koule, koule rozříznutá přes šev a otvor v plášti válce dřív 1/7, 2/4, 1/5 vadné", { timeout: 600_000 }, async () => {
    const bad: string[] = [];
    for (const [name, text] of Object.entries(SET)) {
      const body = await bodyOf(text);
      const m = stats(body);
      expect(m.valid, name).toBe(true);
      const f = await reload(writeStepFile(body));
      if (!f.valid || rel(f.vol, m.vol) > 1e-6) bad.push(`${name}: ${JSON.stringify({ m, f })}`);
    }
    expect(bad).toEqual([]);
  });
});

describe("doklad otevřením: uložený STEP → otevřít → kontrola přesně (0 vadných ploch), týž objem; export z otevřeného souboru ✓", () => {
  for (const [name, text, vol] of [
    ["zaoblený kužel", CONE, 4029.9],
    ["průnik kuželů", TWO_CONES, 11_946],
  ] as const) {
    it(name, { timeout: 300_000 }, async () => {
      const a = await run(`${text}\nexport step "dil"`);
      const fa = a.r.full ?? "";
      expect(fa, fa).toMatch(/→ věrná kopie modelu/);
      expect(fa).not.toMatch(/out\.reload-invalid|out\.check-failed/);
      const file = [...a.out.values()].find((f) => /\.step$/i.test(f.file.name));
      expect(file, fa).toBeTruthy();
      const b = await run('otevřít "dil.step"\nkontrola přesně\nexport step', { "dil.step": file!.data });
      const fb = b.r.full ?? "";
      expect(fb, fb).toMatch(/valid=1 vcheck=exact/);
      expect(fb).toMatch(/→ věrná kopie modelu/);
      expect(fb).not.toMatch(/out\.reload-invalid|out\.check-failed|geom\.exact-invalid/);
      const d = b.ws.present();
      const built = await b.h.kernel.build(d);
      expect(Math.abs(built.metrics!.volume - vol)).toBeLessThan(1);
    });
  }
});

describe("brána exportu zůstává: synteticky poškozený STEP (step-damage.ts) → ✗ out.reload-invalid", () => {
  it("damageStepEdge: kvádr – soubor po načtení přesně neplatný (2 vadné plochy u poškozené hrany), těleso a objem zachované", { timeout: 300_000 }, async () => {
    const body = await bodyOf('nový díl "Kvádr P"\nkvádr 40 30 20');
    const text = new TextDecoder().decode(writeStepFile(body));
    expect((await reload(new TextEncoder().encode(text))).valid).toBe(true);
    const dm = damageStepEdge(text);
    expect(dm).not.toBeNull();
    const f = await reload(new TextEncoder().encode(dm!));
    expect(f).toMatchObject({ valid: false, bad: 2, faces: 6 });
    expect(rel(f.vol, 24_000)).toBeLessThan(1e-5);
    expect(damageStepEdge("ISO-10303-21;\nDATA;\nENDSEC;\n")).toBeNull();
  });
  it("vadný zápis (damagedStepKernel): model přesně platný, soubor ne → export ✗ out.reload-invalid, check=fail, nikdy „věrná kopie“; kontrola přesně step týž verdikt", { timeout: 300_000 }, async () => {
    const { r: rep } = await run('nový díl "Kvádr P"\nkvádr 40 30 20\nexport step\nkontrola přesně step', {}, (k) => damagedStepKernel(k));
    const full = rep.full ?? "";
    // export i kontrola přesně step: týž verdikt (jeden řádek „L3,L4 ×2“)
    expect(full, full).toMatch(/^✗ L3,L4 ×2 out\.reload-invalid "Kvádr P": kontrola STEP: .*vadných ploch 2 z 6/m);
    expect(full).not.toMatch(/→ věrná kopie modelu/);
    expect(rep.protocol).toMatch(/check=fail/);
    expect(full).toMatch(/valid=1 vcheck=exact/);
  });
});
