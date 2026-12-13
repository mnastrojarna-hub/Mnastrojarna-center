/**
 * Vlna 25, kolo 9 (a18b): odložené nálezy A18 z kola 8.
 *   - F1: krátký textový příkaz pro prvek Rozříznout (CS „rozříznout“, EN „split“ = tlačítko Split, DE „trennen“);
 *     dřív jen `prvek split …`, `split YZ offset 15` skončilo ✗ neznámý příkaz;
 *   - F6: formulář Rozdělit na tělesa / Rozříznout otevřel rovinu XY v poloze 0 – na dílu od Z = 0 hned chyba
 *     „Rovina těleso nerozdělí“; teď je výchozí poloha střed obálky dílu (cad-app → withCenteredSplit).
 */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { parseAgentText, type AgentProgram } from "../agent";
import { buildDoc } from "../build";
import { newFeature } from "../defaults";
import { emptyDoc, type CadDoc, type Feature } from "../types";
import { centeredPlaneOffset, withCenteredSplit } from "./split-default";
import "../ext/index";
import "../feat/index";

const norm = (p: AgentProgram) => JSON.stringify(p.ops, (k, v) => (k === "id" || k === "line" || k === "lines" ? undefined : v));
const feat = (line: string) => {
  const p = parseAgentText(line);
  expect(p.errors, line).toEqual([]);
  const op = p.ops[0] as { k: string; feature: Feature };
  expect(op.k).toBe("feature");
  return op.feature;
};
const err = (line: string) => parseAgentText(line).errors.map((e) => (typeof e === "string" ? e : JSON.stringify(e))).join(" | ");

describe("F1: rozříznout = split = trennen (prvek Rozříznout jako tlačítko Split)", () => {
  it("cs / en / de / bez diakritiky / „podle“ dávají týž prvek split", () => {
    const want = feat("rozříznout YZ odsazení 15");
    expect(want).toMatchObject({ type: "split", plane: "YZ", offset: 15, keep: "negative" });
    for (const l of ["split YZ offset 15", "trennen YZ versatz 15", "rozriznout YZ odsazeni 15 mm", "rozřízni podle YZ odsazení 15", "split by YZ offset 15"])
      expect(norm(parseAgentText(l)), l).toBe(norm(parseAgentText("rozříznout YZ odsazení 15")));
  });
  it("obráceně = ponechat stranu +osy (jako přepínač Ponechat ve formuláři)", () => {
    expect(feat("rozříznout XY odsazení 5 obráceně")).toMatchObject({ plane: "XY", offset: 5, keep: "positive" });
    expect(feat("split XZ offset 3 reverse")).toMatchObject({ plane: "XZ", offset: 3, keep: "positive" });
  });
  it("neznámá rovina, chybějící rovina, dvě odsazení = ✗ s návodem (nikdy tiše XY)", () => {
    expect(err("rozříznout ZY odsazení 15")).toMatch(/neznámé slovo „ZY“.*XY\|XZ\|YZ/);
    expect(err("split odsazení 15")).toMatch(/chybí rovina/);
    expect(err("rozříznout XY 5 7")).toMatch(/jedno číslo/);
    for (const l of ["rozříznout ZY odsazení 15", "split odsazení 15"]) expect(parseAgentText(l).ops).toEqual([]);
  });
  it("rozdělit (dvě tělesa) zůstává jiným příkazem; nástroj skicáře „split e1 at …“ se nezměnil", () => {
    expect(feat("rozdělit YZ odsazení 15").type).toBe("splitBodies");
    expect(feat("splitbodies YZ offset 15").type).toBe("splitBodies");
    const sk = parseAgentText("skica XY: úsečka 0 0 40 0\nsplit e1 at 10 0");
    expect(sk.errors).toEqual([]);
    expect(sk.ops.some((o) => (o as { k: string; feature?: Feature }).feature?.type === "split")).toBe(false);
  });
});

describe("F6: výchozí poloha roviny nového Rozdělit / Rozříznout = střed obálky", () => {
  beforeAll(async () => {
    const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({ locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"), print: () => undefined, printErr: () => undefined });
    r.setOC(oc as never);
  }, 60_000);

  const box: Feature = { id: "b", name: "Kvádr", type: "box", size: [40, 20, 10], position: [0, 0, 0], centered: false, mode: "new" };
  const bbox: [[number, number, number], [number, number, number]] = [[0, 0, 0], [40, 20, 10]];
  const doc = (...features: Feature[]): CadDoc => ({ ...emptyDoc("Test"), features });

  it("střed obálky podle normály roviny (XY → Z, XZ → Y, YZ → X); bez tělesa beze změny", () => {
    expect(centeredPlaneOffset("XY", bbox)).toBe(5);
    expect(centeredPlaneOffset("XZ", bbox)).toBe(10);
    expect(centeredPlaneOffset("YZ", bbox)).toBe(20);
    expect(centeredPlaneOffset("XY", null)).toBeUndefined();
    const d = doc(box);
    expect(withCenteredSplit(newFeature(d, "splitBodies"), null)).toMatchObject({ plane: "XY", offset: 0 });
    expect(withCenteredSplit(newFeature(d, "fillet"), bbox)).not.toHaveProperty("plane");
  });

  it("dřív: výchozí XY / 0 na dílu od Z = 0 = chyba; teď výchozí prvek z GUI těleso rozdělí / rozřízne", async () => {
    const d = doc(box);
    const old = await buildDoc(doc(box, newFeature(d, "splitBodies")));
    expect(old.status.find((s) => !s.ok)?.error ?? "").toMatch(/nerozdělí/);
    const sb = withCenteredSplit(newFeature(d, "splitBodies"), bbox);
    expect(sb).toMatchObject({ plane: "XY", offset: 5 });
    const res = await buildDoc(doc(box, sb));
    expect(res.status.every((s) => s.ok), JSON.stringify(res.status)).toBe(true);
    expect(res.metrics!.volume).toBeCloseTo(8000, 3);
    const sp = withCenteredSplit(newFeature(d, "split"), bbox);
    const res2 = await buildDoc(doc(box, sp));
    expect(res2.status.every((s) => s.ok), JSON.stringify(res2.status)).toBe(true);
    expect(res2.metrics!.volume).toBeCloseTo(4000, 3);
  }, 60_000);
});

describe("A18b: tiché přijetí slov navíc odhalené maticí (překlep = ✗ s radou, model beze změny)", () => {
  it("text: překlep volby „hlubka“ = ✗ s radou „hloubka“, roviny a mm dál projdou", () => {
    expect(err('text "AB" výška 10 hlubka 1 v 5 5')).toMatch(/hlubka.*hloubka/);
    expect(err('text "AB" výška 10 hloubka 1 v 5 5 foo')).toMatch(/foo/);
    expect(feat('text "AB" výška 10 mm hloubka 1 mm v 5 5')).toMatchObject({ type: "text", height: 10, depth: 1 });
    expect(feat('text "AB" XZ výška 10 hloubka 2 v 5 5 0')).toMatchObject({ plane: { name: "XZ" }, depth: 2 });
    expect(feat('text "AB" výška 10 hloubka 1 v 5 5 gravírovat')).toMatchObject({ mode: "cut" });
  });
  it("zaoblit / srazit „vše“ + neznámé slovo (setbak) = ✗, ne tiše všechny hrany", () => {
    expect(err("zaoblit 3 hrany vše setbak 5")).toMatch(/setbak/);
    expect(err("srazit 1 hrany vše foo")).toMatch(/foo/);
    expect(feat("zaoblit 3 hrany vše")).toMatchObject({ type: "fillet", edges: "all" });
    expect(feat("zaoblit 3")).toMatchObject({ type: "fillet", edges: "all" });
  });
  it("zrcadlit plocha: slovo navíc / překlep „ploch“ = ✗, správný zápis projde", () => {
    expect(err("zrcadlit plocha F1 foo")).toMatch(/foo/);
    expect(err("zrcadlit ploch F1")).toMatch(/ploch/);
    expect(feat("zrcadlit plocha F1 odsazení 0")).toMatchObject({ type: "mirror", planeDef: { kind: "face" } });
    expect(feat("mirror face F3")).toMatchObject({ planeDef: { kind: "face", ref: { index: 2 } } });
  });
  it("„mm“ za číslem v hlavičce skici a v nástroji skicáře je jen jednotka", () => {
    const a = parseAgentText("skica XY odsazení 20 mm: obdélník 10 10");
    expect(a.errors).toEqual([]);
    expect(norm(a)).toBe(norm(parseAgentText("skica XY odsazení 20: obdélník 10 10")));
    const sk = "skica XY: úsečka 0 0 40 0; úsečka 40 0 40 20; úsečka 40 20 0 20; úsečka 0 20 0 0\n";
    const b = parseAgentText(sk + "zaoblit roh e1 e2 5 mm");
    expect(b.errors).toEqual([]);
    expect(norm(b)).toBe(norm(parseAgentText(sk + "zaoblit roh e1 e2 5")));
  });
});
