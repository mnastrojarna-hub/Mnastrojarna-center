/**
 * Vlna 25, A02: hladká lopatka z mnoha uzavřených čtyřúhelníkových průřezů PŘIDANÁ k rotačnímu náboji.
 *
 * Dřív: jako nové těleso platná, přidaná k náboji jedno neplatné těleso (přesná kontrola: vadná B-spline plocha lopatky,
 * plášť i těleso) – prvek odmítnut. Příčina (sonda po fázích, loft-join.ts): sjednocení samo dá platné těleso, ale slití
 * souplošných ploch po operaci spojí kusy boční plochy lopatky zpět do jedné plochy, od které průsečnice s nábojem leží
 * dál než tolerance hrany. Na diagnostickém vstupu z auditu navíc výchozí aproximační plocha neprochází jedním profilem
 * (0,11 mm) a jádro průnik nenajde vůbec – pomůže interpolační plocha.
 * Teď: ověřené sjednocení (přesná kontrola + objem) → jedno platné těleso; objem ověřen nezávisle (paprsky proti síti
 * lopatky a obrysu náboje, bez booleovských operací jádra); STEP po zpětném načtení platný; pole 2 a 16 lopatek platné.
 * Vlastní syntetická geometrie s neutrálními názvy (hub-blade-synth.ts).
 */
import path from "node:path";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { setLang } from "../i18n";
import { buildShape } from "../build";
import { countSub, exactCheck, solidsVolume } from "../check";
import { writeStepFile } from "../formats/export";
import { booleanOnce } from "../fastbool";
import { checkUnion, setJoinMethods, type JoinMethod } from "../feat/loft-join";
import type { CadDoc } from "../types";
import { hubBladeDoc, hubProfile, type HubBladeOpts } from "./hub-blade-synth";
import { toolInsideRevolved } from "./independent-volume";

beforeAll(async () => {
  setLang("cs");
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
}, 60_000);
afterEach(() => {
  setJoinMethods(null);
});

const hubOnly = (d: CadDoc): CadDoc => ({ ...d, features: d.features.filter((f) => f.type !== "loft" && f.type !== "pattern") });
const bladeOnly = (d: CadDoc): CadDoc => ({ ...d, features: d.features.filter((f) => f.type !== "revolve" && f.type !== "pattern").map((f) => (f.type === "loft" ? { ...f, mode: "new" as const } : f)) });

async function parts(o: HubBladeOpts) {
  const d = hubBladeDoc(o);
  const hub = (await buildShape(hubOnly(d))).body as r.Shape3D;
  const blade = (await buildShape(bladeOnly(d))).body as r.Shape3D;
  const res = await buildShape(d);
  return { d, hub, blade, res, body: res.body as r.Shape3D };
}

describe("A02: lopatka přidaná k rotačnímu náboji = jedno platné těleso", () => {
  it.each([8, 16, 23])("%i průřezů: náboj i lopatka samostatně platné, přidání → 1 platné těleso, objem ověřen nezávisle", { timeout: 300_000 }, async (sections) => {
    const { hub, blade, res, body } = await parts({ sections });
    // fáze 1: vstupy samostatně přesně platné
    expect(exactCheck(hub).valid).toBe(true);
    expect(exactCheck(blade).valid).toBe(true);
    // fáze 2: výsledek – prvek bez chyby, jedno přesně platné těleso
    expect(res.status.filter((s) => !s.ok)).toEqual([]);
    expect(countSub(body, "SOLID")).toBe(1);
    expect(exactCheck(body).valid).toBe(true);
    // fáze 3: objem = náboj + část lopatky mimo náboj (nezávislý odhad paprsky; kladný přidaný objem)
    const ind = toolInsideRevolved(blade, hubProfile(), 0.2);
    expect(ind.skipped).toBe(0);
    expect(Math.abs(ind.total - solidsVolume(blade)) / solidsVolume(blade)).toBeLessThan(0.003); // odhad sám sedí s nástrojem
    expect(ind.inside).toBeGreaterThan(1000); // kořen lopatky do náboje opravdu zasahuje
    const added = solidsVolume(body) - solidsVolume(hub);
    expect(added).toBeGreaterThan(0);
    expect(Math.abs(added - ind.outside) / ind.outside).toBeLessThan(0.005);
  });

  it("STEP výsledku po zpětném načtení přesně platný, týž objem", { timeout: 300_000 }, async () => {
    const { body } = await parts({ sections: 23 });
    const back = (await r.importSTEP(new Blob([writeStepFile(body) as BlobPart]))) as r.Shape3D;
    expect(countSub(back, "SOLID")).toBe(1);
    expect(exactCheck(back).valid).toBe(true);
    expect(Math.abs(solidsVolume(back) - solidsVolume(body)) / solidsVolume(body)).toBeLessThan(1e-6);
  });

  it.each([2, 16])("kruhové pole %i lopatek: jedno platné těleso, objem = náboj + n × přidaná část", { timeout: 600_000 }, async (n) => {
    const { hub, blade, res, body } = await parts({ sections: 23, blades: n });
    expect(res.status.filter((s) => !s.ok)).toEqual([]);
    expect(countSub(body, "SOLID")).toBe(1);
    expect(exactCheck(body).valid).toBe(true);
    const ind = toolInsideRevolved(blade, hubProfile(), 0.2);
    const added = solidsVolume(body) - solidsVolume(hub);
    expect(Math.abs(added - n * ind.outside) / (n * ind.outside)).toBeLessThan(0.005);
  });
});

describe("A02: ověření sjednocení a odmítnutí s místem vady", () => {
  it("checkUnion odmítne výsledek, kterému chybí přidaná část (objem), a přijme správný", { timeout: 300_000 }, async () => {
    const { hub, blade, body } = await parts({ sections: 8 });
    const wrong = checkUnion(hub, [blade], hub);
    expect(wrong.ok).toBe(false);
    expect(wrong.why).toMatch(/objem .* očekáváno/);
    const good = checkUnion(hub, [blade], body);
    expect(good.ok).toBe(true);
    expect(good.added).toBeGreaterThan(1000);
    expect(good.overlap).toBeGreaterThan(1000);
  });

  it("když žádný postup neprojde: prvek odmítnut s místem (plocha, profil), těleso zůstane platný náboj", { timeout: 300_000 }, async () => {
    // každý postup vrátí sjednocení VÝCHOZÍ plochy se slitím ploch (přesně neplatné – příčina A02), i pro interpolační plochu
    let firstTool: r.Shape3D | null = null;
    const broken: JoinMethod = { how: "test: slité plochy", run: (b, t) => b.fuse((firstTool ??= t[0])) };
    setJoinMethods([broken, { ...broken, how: "test: znovu" }]);
    const { hub, res, body } = await parts({ sections: 23 });
    const bad = res.status.find((s) => s.id === "blade");
    expect(bad?.ok).toBe(false);
    expect(bad?.error).toMatch(/nejde přidat k tělesu jako jedno platné těleso/);
    expect(bad?.error).toMatch(/místo: plocha F\d+ u profilu \d+/);
    expect(bad?.error).toMatch(/posledním platném stavu/);
    expect(exactCheck(body).valid).toBe(true);
    expect(Math.abs(solidsVolume(body) - solidsVolume(hub))).toBeLessThan(1e-6 * solidsVolume(hub));
  });

  it("selže-li výchozí plocha, zkusí se interpolace přes profily a ohlásí se ⚠ s odchylkou", { timeout: 300_000 }, async () => {
    // první tři pokusy (výchozí plocha) neprojdou, interpolační plocha už ano
    let calls = 0;
    const flaky: JoinMethod = { how: "test: výchozí neprojde", run: (b, t) => (++calls <= 3 ? b.clone() : booleanOnce("Fuse", b, t, 0)) };
    setJoinMethods([flaky, { ...flaky, how: "test 2" }, { ...flaky, how: "test 3" }]);
    const { hub, blade, res, body } = await parts({ sections: 23 });
    const st = res.status.find((s) => s.id === "blade");
    expect(st?.ok).toBe(true);
    expect(st?.warning).toMatch(/Hladké šablonování přepočteno tak, aby procházelo všemi profily přesně/);
    expect(exactCheck(body).valid).toBe(true);
    const ind = toolInsideRevolved(blade, hubProfile(), 0.2);
    expect(Math.abs(solidsVolume(body) - solidsVolume(hub) - ind.outside) / ind.outside).toBeLessThan(0.005);
  });
});
