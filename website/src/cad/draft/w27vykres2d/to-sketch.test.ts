/** Výkres → skica 3D dílu (DD27-10): pohledy, rámeček, kóty, osy, mezery, jednotky a počátek. */
import { describe, expect, it } from "vitest";
import "../index";
import { runScript } from "../commands";
import { emptyDraftDoc, newDraftModel } from "../doc";
import { sessionFor } from "../session";
import { checkProfile } from "../../profile-check";
import { applyDraftText } from "../agent";
import { sketchPart } from "./part-doc";
import { draftToSketch } from "./to-sketch";

const model = (script: string, units: "mm" | "in" = "mm") => {
  const m = newDraftModel({ units });
  const r = runScript(m, sessionFor(m), script);
  const bad = r.results.filter((x) => !x.ok);
  if (bad.length) throw new Error(bad.map((x) => `${x.cmd}: ${x.error}`).join("; "));
  return r.model;
};
/** list A3 s rámečkem a razítkem, nárys desky 120 × 80 (čáry, oblouk, díry v bloku, mezera 0,02) a bokorys 12 × 80 */
const SHEET = `obdélník 0,0 420,297; obdélník 10,10 410,287; čára 230,10 230,50; čára 230,50 410,50; čára 230,30 410,30; text 240,35 4 0 "DESKA";
  čára 60,120 180,120; čára 180,120 180,190; oblouk 180,190 177.071068,197.071068 170,200; čára 170,200.02 60,200; čára 60,200 60,120; čára 60,120 180,120;
  kružnice 120,160 15; kružnice 75,135 4.5; blok DIRA 75,135 last; vložit DIRA 165,135;
  obdélník 260,120 272,200; kóta-lineární 60,120 180,120 120,105;
  hladina nová OSY typčáry CENTER; hladina aktuální OSY; čára 120,110 120,210; hladina nová SKRYTE typčáry HIDDEN; hladina aktuální SKRYTE; čára 100,120 100,200`;

describe("výkres jako skica", () => {
  it("z listu s rámečkem vezme největší pohled, spojí mezeru a zavře obrysy", () => {
    const s = draftToSketch(model(SHEET));
    expect(s.views).toHaveLength(2);
    expect(s.left).toMatchObject({ dims: 1, texts: 1, axes: 1, hidden: 1, duplicate: 1 });
    expect(s.left.frame).toBeGreaterThanOrEqual(11);
    expect(s.size![0]).toBeCloseTo(120, 6);
    expect(s.profile.loops).toHaveLength(4);
    expect(s.profile.openIds).toEqual([]);
    expect(s.profile.issues).toEqual([]);
    expect(s.joined).toBe(1);
    const c = s.entities.filter((e) => e.type === "circle").map((e) => (e.type === "circle" ? [e.cx, e.cy, e.r].map((v) => +v.toFixed(6)) : []));
    expect(c).toContainEqual([60, 40, 15]);
    expect(c).toContainEqual([105, 15, 4.5]);
  });
  it("samotná deska s poměrem stran listu (120 × 80, 297 × 210) není rámeček: obrys zůstane", () => {
    for (const [w, h] of [[120, 80], [297, 210]]) {
      const s = draftToSketch(model(`obdélník 0,0 ${w},${h}; kružnice 60,40 15; kružnice 15,15 4.5; čára ${w / 2},0 ${w / 2},10`), {});
      expect([s.left.frame, s.size, s.entities.filter((e) => e.type === "circle").length]).toEqual([0, [w, h], 2]);
    }
  });
  it("druhý pohled, všechny pohledy a výběr", () => {
    const m = model(SHEET);
    const b = draftToSketch(m, { view: 1 });
    expect(b.size!.map((v) => +v.toFixed(6))).toEqual([12, 80]);
    expect(draftToSketch(m, { view: -1 }).profile.loops).toHaveLength(5);
    const hole = m.entities.filter((e) => e.type === "circle").map((e) => e.id);
    expect(draftToSketch(m, { ids: hole, origin: "center" }).entities).toMatchObject([{ type: "circle", cx: 0, cy: 0, r: 15 }]);
  });
  it("palce se převedou na mm, měřítko a počátek ve středu; osy jako pomocné čáry", () => {
    const m = model("obdélník 0,0 2,1; hladina nová OSY typčáry CENTER; hladina aktuální OSY; čára 1,-1 1,2", "in");
    const s = draftToSketch(m, { origin: "center", scale: 2, axes: true });
    expect(s.size).toEqual([101.6, 50.8]);
    const xs = s.entities.filter((e) => !e.construction).flatMap((e) => (e.type === "line" ? [e.a[0], e.b[0]] : []));
    expect(Math.min(...xs)).toBeCloseTo(-50.8, 9);
    expect(s.entities.filter((e) => e.construction)).toHaveLength(1);
    expect(s.profile.loops).toHaveLength(1);
  });
  it("velká mezera zůstane a je vidět, kde; s větší tolerancí se zavře", () => {
    const m = model("čára 0,0 50,0; čára 50,0 50,30; čára 50,30 0,30.4; čára 0,30 0,0");
    const a = draftToSketch(m);
    expect(a.profile.loops).toHaveLength(0);
    expect(a.profile.issues.some((i) => i.kind === "gap")).toBe(true);
    expect(draftToSketch(m, { gap: 0.5 }).profile.loops).toHaveLength(1);
  });
  it("lomená čára s oblouky, elipsa a křivka", () => {
    const s = draftToSketch(model("obdélník zaoblení 10 0,0 120,80; elipsa střed 40,40 60,40 10; spline 80,20 90,30 100,20 90,10 80,20"), { view: -1 });
    expect(s.entities.filter((e) => e.type === "arc")).toHaveLength(4);
    expect(s.entities.some((e) => e.type === "ellipse")).toBe(true);
    expect(s.profile.loops.length).toBeGreaterThanOrEqual(2);
  });
});

describe("rotační díl a příkaz", () => {
  it("vnější obrys hřídele nad osou: čáry osazení uvnitř zmizí, obrys je uzavřený", () => {
    const m = model("obdélník 0,-10 30,10; obdélník 30,-15 80,15; čára 80,12 82,10; čára 80,-12 82,-10; čára 82,-10 82,10; hladina nová OSY typčáry CENTER; hladina aktuální OSY; čára -5,0 90,0");
    const p = sketchPart(m, "hřídel", { then: { kind: "revolve", axis: "x" } });
    const f = p.features[0];
    if (f.type !== "sketch") throw new Error("skica");
    const r = checkProfile(f.entities);
    expect(r.loops).toHaveLength(1);
    expect(r.openIds).toEqual([]);
    const ys = f.entities.flatMap((e) => (e.type === "line" ? [e.a[1], e.b[1]] : []));
    expect(Math.max(...ys)).toBe(15);
    expect(Math.min(...ys)).toBe(0);
    expect(f.entities).toHaveLength(8);
    expect(p.features[1]).toMatchObject({ type: "revolve", axis: "x", angle: 360 });
  });
  it("koule a zaoblení zůstanou oblouky", () => {
    const p = sketchPart(model("kružnice 0,0 10"), "koule", { then: { kind: "revolve", axis: "y" } });
    const e = p.features[0].type === "sketch" ? p.features[0].entities : [];
    expect(e.filter((x) => x.type === "arc")).toHaveLength(1);
    expect(checkProfile(e).loops).toHaveLength(1);
  });
  it("textem: nový díl i přidání do otevřeného dílu; neuzavřený obrys vysunout nejde", async () => {
    const d = { ...emptyDraftDoc("deska"), draft: model(SHEET) };
    const r = await applyDraftText(d, "použít-jako-skicu vysunout 12");
    expect(r.log.join("\n")).toContain("✓ nový díl „deska – díl“");
    expect(r.newDoc?.features.map((f) => f.type)).toEqual(["sketch", "extrude"]);
    expect(r.newDoc?.features[1]).toMatchObject({ distance: 12, mode: "new" });
    const q = await applyDraftText(d, 'použít-jako-skicu pohled 2 rovina XZ vysunout 5 odebrat do "deska – díl"', { docs: () => [r.newDoc!] });
    expect(q.into?.doc.features).toHaveLength(4);
    expect(q.into?.doc.features[3]).toMatchObject({ mode: "cut" });
    const bad = await applyDraftText({ ...d, draft: model("čára 0,0 10,0; čára 10,0 10,10") }, "použít-jako-skicu vysunout 5");
    expect(bad.results[0].ok).toBe(false);
  });
});
