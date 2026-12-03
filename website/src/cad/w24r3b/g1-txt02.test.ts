/**
 * Vlna 24, kolo 3b, stopa g1 – TXT-02 (protokol TEXT/GUI): deska 80 × 60 × 20 s průchozí dírou Ø10 v [40, 30, 20], po
 * `smrštění 2` (prvek měřítka 1,02 kolem počátku) přesná kontrola hlásila ⚠ check.hole-missing „Díra 1“, ačkoli Měřit díry
 * našlo Ø10,2 v [40,8; 30,6; 20,4]. Poloha, směr a průměr prvku díry se teď převádí pozdějšími transformacemi; `smrštění`
 * funguje i v CLI (mění jen dokument).
 */
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import type { EngineHost } from "../engine/host";
import { holeTable } from "../engine/check";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { finalizeReport } from "../engine/protocol";
import { runReport } from "../engine/run-protocol";
import type { MeasureCyl } from "../measure";
import { emptyDoc, type CadDoc, type Feature } from "../types";
import { realHost } from "../w22/real-host";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

const hole: Feature = { id: "h1", name: "Díra 1", type: "hole", diameter: 10, depth: 0, through: true, position: [40, 30, 20], axis: "Z" } as unknown as Feature;
const cyl = (c: [number, number], d: number, z: [number, number], axis: [number, number, number] = [0, 0, 1]): MeasureCyl => ({ diameter: d, radius: d / 2, axis, from: [c[0], c[1], z[0]], to: [c[0], c[1], z[1]], length: z[1] - z[0], span: 360, faces: [7], entry: [c[0], c[1], z[1]], drill: [0, 0, -1], through: true });

describe("TXT-02: díra po smrštění / transformaci zůstává spojená s prvkem díry", () => {
  it("scénář protokolu v CLI: smrštění 2 → kontrola přesně bez check.hole-missing, díra Ø10,2 v [40,8; 30,6; 20,4] spojená s „Díra 1“", { timeout: 300_000 }, async () => {
    const text = ['nový díl "Deska s dírou"', "kvádr 80 60 20", "díra 10 skrz v 40 30 20", "kontrola přesně", "měřit díry", "smrštění 2", "kontrola přesně", "kontrola díry polohy", "měřit díry"].join("\n");
    const ws = new MemoryWorkspace();
    const r = finalizeReport(await runReport(ws, text, host()), { full: true });
    const full = r.full ?? "";
    expect(full).not.toMatch(/host\.app-only/);
    expect(full).not.toMatch(/check\.hole-missing/);
    expect(full).not.toMatch(/bez prvku díry/);
    expect(full).toMatch(/= L7 check .* V=100\.209cm3 .* bbox=0,0,0\.\.81\.6,61\.2,20\.4 solids=1 valid=1 vcheck=exact holes=1/);
    expect(full).toMatch(/hole d=10\.2 through=1 n=1 at=40\.8,30\.6,20\.4 dir=-Z/);
    expect(full).toMatch(/D1 d=10\.2mm .* entry=40\.8,30\.6,20\.4/);
    const tr = ws.present().features.find((f) => f.type === "transform");
    expect(tr).toMatchObject({ type: "transform", scale: 1.02 });
  });

  it("holeTable: měřítko, otočení a posun po díře – prvek se spojí, bez nich by chyběl", () => {
    const base: CadDoc = { ...emptyDoc("Deska"), features: [{ id: "b", name: "Kvádr 1", type: "box", size: [80, 60, 20], position: [0, 0, 0], centered: false, mode: "new" } as unknown as Feature, hole] };
    // bez transformace
    expect(holeTable(base, [cyl([40, 30], 10, [0, 20])]).missing).toEqual([]);
    // měřítko 1,02 kolem počátku
    const sc: CadDoc = { ...base, features: [...base.features, { id: "t", name: "Smrštění +2 %", type: "transform", translate: [0, 0, 0], rotateAxis: "Z", rotateAngle: 0, scale: 1.02 } as Feature] };
    const a = holeTable(sc, [cyl([40.8, 30.6], 10.2, [0, 20.4])]);
    expect(a.missing).toEqual([]);
    expect(a.holes[0].feature).toBe("Díra 1");
    // otočení o 90° kolem Z a posun o [5, 0, 0]: (40, 30) → (−30, 40) → (−25, 40)
    const rt: CadDoc = { ...base, features: [...base.features, { id: "t2", name: "Přesun 1", type: "transform", translate: [5, 0, 0], rotateAxis: "Z", rotateAngle: 90, scale: 1 } as Feature] };
    const b = holeTable(rt, [cyl([-25, 40], 10, [0, 20])]);
    expect(b.missing).toEqual([]);
    expect(b.holes[0].feature).toBe("Díra 1");
    // díra na původním místě po posunu = skutečně chybí (posun se nepřehlíží)
    expect(holeTable(rt, [cyl([40, 30], 10, [0, 20])]).missing).toEqual([{ feature: "Díra 1", missing: 1, expected: 1 }]);
  });
});
