/**
 * Kolo 18 – posuvník stromu prvků (rollback.ts): poloha posuvníku, vkládání nových prvků na místo posuvníku, přesun přes
 * posuvník, textové příkazy `strom …` (cs / en / de), výpis, převod dokumentu na skript a zpět, otevřené body výstupů.
 * Čisté funkce bez jádra; syntetické prvky s neutrálními názvy.
 */
import { afterEach, describe, expect, it } from "vitest";
import { activeDoc, insertAtBar, isRolledBack, moveAcrossBar, rollAfter, rollIndex, rollKv, rollOpenPoint, rollText, rollToEnd, setRollIndex, settleRoll } from "./rollback";
import { applyEdit, findFeature, parseEditLine } from "./agent-edit";
import { parseAgentText } from "./agent";
import { docToScript } from "./doc-script";
import { featureState, levelsData, levelsText } from "./feature-levels";
import { getLang, setLang } from "./i18n";
import type { CadDoc, Feature } from "./types";

const box = (id: string, name: string): Feature => ({ id, name, type: "box", size: [100, 60, 20], position: [0, 0, 0], mode: "new" }) as Feature;
const hole = (id: string, name: string, x: number): Feature => ({ id, name, type: "hole", diameter: 8, depth: 0, through: true, position: [x, 30, 20], axis: "Z" }) as unknown as Feature;
const part = (features: Feature[]): CadDoc => ({ app: "mnastrojarna-cad", version: 2, name: "Deska", material: "ocel", features });
const doc5 = () => part([box("a", "Kvádr 1"), hole("b", "Díra 1", 20), hole("c", "Díra 2", 40), hole("d", "Díra 3", 60), hole("e", "Díra 4", 80)]);
const flags = (d: CadDoc) => d.features.map((f) => (f.rolled ? 1 : 0));
const ids = (d: CadDoc) => d.features.map((f) => f.id).join("");

describe("posuvník stromu – poloha", () => {
  it("bez příznaku je posuvník na konci; setRollIndex označí souvislý konec historie", () => {
    const d = doc5();
    expect(rollIndex(d.features)).toBe(5);
    expect(isRolledBack(d)).toBe(false);
    expect(rollAfter(d)).toBeUndefined();
    const r = setRollIndex(d, 2);
    expect(flags(r)).toEqual([0, 0, 1, 1, 1]);
    expect(rollIndex(r.features)).toBe(2);
    expect(rollAfter(r)?.name).toBe("Díra 1");
    expect(activeDoc(r).features.map((f) => f.id)).toEqual(["a", "b"]);
    expect(rollKv(r)).toBe("2/5");
    // beze změny = týž objekt (žádný krok historie)
    expect(setRollIndex(r, 2)).toBe(r);
    expect(rollToEnd(r).features.every((f) => !f.rolled)).toBe(true);
    // nad prvním prvkem
    const top = setRollIndex(d, 0);
    expect(rollAfter(top)).toBeNull();
    expect(rollText(top)).toMatch(/nad prvním prvkem/);
    // mez rozsahu
    expect(rollIndex(setRollIndex(d, 99).features)).toBe(5);
    expect(rollIndex(setRollIndex(d, -3).features)).toBe(0);
  });

  it("nový prvek přidaný na konec se srovná na místo posuvníku (nad čáru), vrácené prvky zůstanou pod ní", () => {
    const r = setRollIndex(doc5(), 1);
    const added = { ...r, features: [...r.features, hole("x", "Díra 5", 50)] };
    const s = settleRoll(added);
    expect(ids(s)).toBe("axbcde");
    expect(flags(s)).toEqual([0, 0, 1, 1, 1, 1]);
    expect(settleRoll(s)).toBe(s);
    expect(settleRoll(doc5())).toEqual(doc5());
    // engine: vložení přímo do pole
    const arr = [...r.features];
    expect(insertAtBar(arr, { ...hole("y", "Díra 6", 10), rolled: true } as Feature)).toBe(1);
    expect(arr.map((f) => f.id).join("")).toBe("aybcde");
    expect(arr[1].rolled).toBeUndefined();
    const end = [...doc5().features];
    expect(insertAtBar(end, hole("z", "Díra 7", 10))).toBe(5);
  });

  it("přesun přes posuvník: posuvník zůstane mezi ostatními prvky, přesunutý prvek dostane stav strany", () => {
    const r = setRollIndex(doc5(), 3); // a b c | d e
    const up = moveAcrossBar(r.features, 4, 0); // e nad čáru
    expect(up.map((f) => f.id).join("")).toBe("eabcd");
    expect(up.map((f) => (f.rolled ? 1 : 0))).toEqual([0, 0, 0, 0, 1]);
    const down = moveAcrossBar(r.features, 0, 4); // a pod čáru (na konec)
    expect(down.map((f) => f.id).join("")).toBe("bcdea");
    expect(down.map((f) => (f.rolled ? 1 : 0))).toEqual([0, 0, 1, 1, 1]);
    // bez vráceného posuvníku se příznaky nemění
    expect(moveAcrossBar(doc5().features, 0, 4).some((f) => f.rolled)).toBe(false);
  });

  it("otevřený bod výstupu a stav prvku: ℹ vrácen (off), ne ✓ ani ✗", () => {
    expect(rollOpenPoint(doc5())).toBeNull();
    const r = setRollIndex(doc5(), 1);
    expect(rollOpenPoint(r)).toMatch(/model je vrácen posuvníkem stromu za prvek „Kvádr 1“ \(1 z 5 prvků se staví\).*strom na konec/);
    expect(rollOpenPoint({ ...r, kind: "assembly" })).toBeNull();
    const st = { id: "b", ok: true, suppressed: true, rolled: true };
    expect(featureState(st)).toBe("off");
    expect(levelsText(st)).toMatch(/vrácen pod posuvník/);
    expect(levelsData(st)).toEqual({ built: false, suppressed: true, rolled: true });
  });
});

describe("posuvník stromu – textové příkazy", () => {
  const lang0 = getLang();
  afterEach(() => setLang(lang0));

  it.each([
    ["strom", { kind: "show" }],
    ["strom na konec", { kind: "end" }],
    ["strom konec", { kind: "end" }],
    ['strom vrátit za "Díra 1"', { kind: "after", ref: "Díra 1" }],
    ["strom vrátit před Díra 2", { kind: "before", ref: "Díra 2" }],
    ["strom vrátit na začátek", { kind: "start" }],
    ["strom vrátit na konec", { kind: "end" }],
    ["tree", { kind: "show" }],
    ["tree end", { kind: "end" }],
    ['tree rollback after "Díra 1"', { kind: "after", ref: "Díra 1" }],
    ["tree rollback before @3", { kind: "before", ref: "@3" }],
    ["tree rollback start", { kind: "start" }],
    ["baum ans ende", { kind: "end" }],
    ['baum zurück nach "Díra 1"', { kind: "after", ref: "Díra 1" }],
    ['baum zurück vor "Díra 1"', { kind: "before", ref: "Díra 1" }],
    ["baum zurück an den anfang", { kind: "start" }],
  ])("%s", (line, to) => {
    const p = parseEditLine(line);
    expect(p && "cmd" in p ? p.cmd : null).toEqual({ kind: "rollback", to });
    // celý parser konzole: operace úprav, žádná chyba
    const prog = parseAgentText(line);
    expect(prog.errors).toEqual([]);
    expect(prog.ops.map((o) => o.k)).toEqual(["edit"]);
  });

  it("neúplný příkaz = chyba s nápovědou zápisu", () => {
    expect(() => parseEditLine("strom vrátit")).toThrow(/strom vrátit za/);
    expect(() => parseEditLine("strom vrátit za")).toThrow(/strom na konec/);
    expect(() => parseEditLine("strom doleva")).toThrow(/strom potřebuje/);
  });

  it("applyEdit: vrátit za / před / začátek / konec, výpis s čarou posuvníku a dotčené prvky po posunu dolů", async () => {
    setLang("cs");
    let d = doc5();
    const run = async (line: string) => {
      const p = parseEditLine(line);
      if (!p || !("cmd" in p)) throw new Error("není příkaz");
      const r = await applyEdit(d, p.cmd);
      d = r.doc;
      return r;
    };
    let r = await run('strom vrátit za "Díra 1"');
    expect(r.changed).toBe(true);
    expect(flags(d)).toEqual([0, 0, 1, 1, 1]);
    expect(r.log[0]).toMatch(/posuvník stromu vrácen za prvek „Díra 1“ \(2 z 5/);
    r = await run('strom vrátit za "Díra 1"');
    expect(r.changed).toBe(false);
    r = await run("strom");
    expect(r.log.join("\n")).toMatch(/2\. Díra 1 \[hole\]\n {2}━━━ posuvník stromu ━━━.*\n {2}3\. Díra 2 \[hole\] \(vrácen\)/);
    r = await run("strom vrátit před @4"); // posun dolů: Díra 2 se dopočítá
    expect(rollIndex(d.features)).toBe(3);
    expect(r.touched).toEqual(["c"]);
    r = await run("strom vrátit na začátek");
    expect(rollIndex(d.features)).toBe(0);
    r = await run("strom na konec");
    expect(isRolledBack(d)).toBe(false);
    expect(r.touched).toEqual(["a", "b", "c", "d", "e"]);
    expect(r.log[0]).toMatch(/na konci – dopočítáno 5/);
    r = await run("strom");
    expect(r.log.join("\n")).toMatch(/5\. Díra 4 \[hole\]\n {2}━━━ posuvník stromu ━━━ \(na konci/);
    await expect(applyEdit({ ...d, kind: "assembly" }, { kind: "rollback", to: { kind: "end" } })).rejects.toThrow(/jen díl/);
  });

  it("„poslední“ = poslední prvek NAD posuvníkem (naposledy vložený); přesunout respektuje posuvník", async () => {
    const d = setRollIndex(doc5(), 2);
    expect(findFeature(d, "poslední")?.id).toBe("b");
    expect(findFeature(d, "$last")?.id).toBe("b");
    const p = parseEditLine('přesunout "Díra 4" na začátek');
    const r = await applyEdit(d, (p as { cmd: Parameters<typeof applyEdit>[1] }).cmd);
    expect(ids(r.doc)).toBe("eabcd");
    expect(flags(r.doc)).toEqual([0, 0, 0, 1, 1]);
  });
  it("příznak rolled nejde nastavit přes upravit ani prvek – jen příkazy strom", async () => {
    const d = setRollIndex(doc5(), 2);
    const p = parseEditLine('upravit "Díra 1" rolled=ano');
    await expect(applyEdit(d, (p as { cmd: Parameters<typeof applyEdit>[1] }).cmd)).rejects.toThrow(/stav posuvníku stromu/);
    expect(parseAgentText("prvek hole rolled=ano").errors[0]?.message).toMatch(/neznámý klíč „rolled“/);
  });
});

describe("posuvník stromu – skript dokumentu", () => {
  it("docToScript zapíše prvky bez příznaku a posuvník jedním řádkem `strom vrátit před @k` (cs / en / de)", () => {
    const d = setRollIndex(doc5(), 2);
    const cs = docToScript(d, { comments: false }).text;
    expect(cs).not.toMatch(/rolled/);
    expect(cs.trim().split("\n").pop()).toBe("strom vrátit před @3");
    const en = docToScript(d, { comments: false, lang: "en" } as never).text;
    expect(en).toMatch(/strom vrátit před @3|tree rollback before @3/);
    // přečtení řádku parserem: posuvník před 3. prvkem
    const p = parseEditLine("tree rollback before @3");
    expect(p && "cmd" in p ? p.cmd : null).toEqual({ kind: "rollback", to: { kind: "before", ref: "@3" } });
    // bez vráceného posuvníku řádek není
    expect(docToScript(doc5(), { comments: false }).text).not.toMatch(/strom/);
  });
});
