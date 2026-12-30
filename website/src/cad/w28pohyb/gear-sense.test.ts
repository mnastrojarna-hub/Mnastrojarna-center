/** KT28-15: smysl otáčení soukolí ve světě × druh soukolí (vnější proti sobě, vnitřní, řetěz a řemen souhlasně). */
import { afterEach, describe, expect, it } from "vitest";
import "../ext/index";
import { boxPart, fakeEnv, runLines } from "../w22/w22-motion-fixture";
import { partComponent } from "../assembly";
import { setLang } from "../i18n";
import { emptyDoc, type CadDoc, type Vec3 } from "../types";
import type { GearSense } from "./gear-sense";

afterEach(() => setLang("cs"));

/** dvě kola s osou F3 (místní Z) v x = 0 a x = 60; `flip2` = druhé kolo vložené obráceně (osa −Z) */
function wheels(flip2: boolean, ext?: [string, string], data: Record<string, unknown>[] = [{}, {}]): CadDoc {
  const part = (name: string, k: 0 | 1): CadDoc => ({ ...boxPart(name, [20, 20, 10]), ...(ext ? { features: [...boxPart(name, [20, 20, 10]).features, { id: "g", name, type: "ext", ext: ext[k], data: data[k] } as never] } : {}) });
  const at = (x: number, rx: number) => ({ position: [x, rx ? 20 : 0, 0] as Vec3, rotation: [rx, 0, 0] as Vec3 });
  return { ...emptyDoc("Soukolí"), kind: "assembly", features: [], components: [{ ...partComponent(part("Pastorek", 0), at(0, 0)), id: "a" }, { ...partComponent(part("Kolo", 1), at(60, flip2 ? 180 : 0)), id: "b" }] };
}
const GEAR = 'sestava vazba ozubení "Pastorek" F3 "Kolo" F3 zuby 20 40';
const bad = (codes: { code: string; data?: unknown }[]) => codes.filter((c) => c.code === "mate.gear-sense").map((c) => c.data as GearSense);

describe("KT28-15: smysl otáčení soukolí", () => {
  it("osy souhlasně: vnější kola proti sobě ✓, žádné varování; šipky: pastorek r = 60/3 = 20, kolo 40", async () => {
    const r = await runLines(wheels(false), fakeEnv(), GEAR);
    expect(bad(r.codes)).toEqual([]);
    expect(r.log.join("\n")).toMatch(/smysl otáčení: „Pastorek“ ↺ · „Kolo“ ↻ \(pohled proti ose Z\) · točí se proti sobě – vnější ozubení ✓/);
    const { sensesOf } = await import("./gear-sense");
    const { geoProvider } = await import("../asm-agent");
    const env = fakeEnv();
    const same = await runLines(r.doc, env, "sestava smysl");
    expect(sensesOf(same.doc, geoProvider(same.doc, env))[0].turn.map((t) => t.r)).toEqual([16, 32]); // 0,8 roztečného poloměru
    const s = same;
    expect(s.log.join("\n")).toMatch(/✓ vazba 1: „Pastorek“ ↺ · „Kolo“ ↻/);
    expect(s.last.kv).toBe("gears=1 wrong=0 senses=1:external:opposite:ok");
  });
  it("druhé kolo obráceně (osa −Z): vnější kola by se točila souhlasně → ⚠ s příkazem; „druh vnější“ to spraví a kola jdou proti sobě", async () => {
    const r = await runLines(wheels(true), fakeEnv(), GEAR);
    const [b] = bad(r.codes);
    expect(b).toMatchObject({ kind: "external", from: "flip", same: true, ok: false, no: 1 });
    expect(r.last.codes![0].args!.at(-1)).toBe("sestava vazba 1 druh vnější");
    const env = fakeEnv();
    const f = await runLines(r.doc, env, "sestava vazba 1 druh vnější");
    expect(bad(f.last.codes ?? [])).toEqual([]);
    expect(f.doc.mates![0]).toMatchObject({ wheels: "external", flip: true });
    expect(f.log.join("\n")).toMatch(/točí se proti sobě – vnější ozubení ✓/);
    // skutečné otočení: pastorek +30° kolem Z → kolo 2× pomaleji a opačně (−15°), i když má osu −Z
    const { solveMates } = await import("../mates");
    const { geoProvider } = await import("../asm-agent");
    const d = f.doc;
    const turned = { ...d, components: d.components!.map((c) => (c.id === "a" ? { ...c, fixed: true, placement: { ...c.placement, rotation: [0, 0, 30] as Vec3 } } : c)) };
    const { rotMatrix } = await import("../assembly");
    const out = solveMates(turned, geoProvider(turned, env)).components.find((c) => c.id === "b")!;
    const R = rotMatrix(out.placement.rotation);
    expect((Math.atan2(R[3], R[0]) * 180) / Math.PI).toBeCloseTo(-15, 3);
  });
  it("vnitřní, řetěz a řemen souhlasně; „jiný“ se nekontroluje; druh už při vytvoření; EN a DE", async () => {
    for (const [w, kind] of [["vnitřní", "internal"], ["řetěz", "chain"], ["řemen", "belt"]] as const)
      for (const rev of [false, true]) {
        const r = await runLines(wheels(rev), fakeEnv(), `${GEAR} druh ${w}`);
        expect(bad(r.codes), `${w} ${rev}`).toEqual([]);
        expect(r.doc.mates![0]).toMatchObject({ wheels: kind });
        expect(!!r.doc.mates![0].flip).toBe(!rev);
      }
    const o = await runLines(wheels(true), fakeEnv(), `${GEAR} druh jiný`, "sestava smysl");
    expect(bad(o.codes)).toEqual([]);
    expect(o.last.kv).toBe("gears=1 wrong=0 senses=1:other:same:unchecked");
    setLang("en");
    const en = await runLines(wheels(true), fakeEnv(), 'assembly mate gear "Pastorek" F3 "Kolo" F3 teeth 20 40 type belt', "assembly sense");
    expect(en.last.log.join("\n")).toMatch(/turn the same way · belt/);
    setLang("de");
    const de = await runLines(wheels(true), fakeEnv(), 'baugruppe verknüpfung zahnrad "Pastorek" F3 "Kolo" F3 zähne 20 40', "baugruppe verknüpfung 1 art aussen", "baugruppe drehsinn");
    expect(de.last.kv).toBe("gears=1 wrong=0 senses=1:external:opposite:ok");
  });
  it("druh z prvků kol má přednost před příznakem: dvě řetězky bez „stejný smysl“ → ⚠ řetěz", async () => {
    const r = await runLines(wheels(false, ["gear.sprocket", "gear.sprocket"]), fakeEnv(), GEAR);
    expect(bad(r.codes)[0]).toMatchObject({ kind: "chain", from: "wheels", same: false, ok: false });
    expect(r.last.codes![0].args!.at(-1)).toBe("sestava vazba 1 druh řetěz");
  });
  it("souosá kola na společné ose (převodovka) se neposuzují", async () => {
    const d = wheels(true);
    d.components![1].placement.position = [0, 20, 80];
    expect(bad((await runLines(d, fakeEnv(), GEAR)).codes)).toEqual([]);
  });
});
