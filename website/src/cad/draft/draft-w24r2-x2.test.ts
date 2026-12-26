/** Vlna 24, kolo 2 (stopa x2) – obsluha 2D výkresu: odmítnutí bez ukončení příkazu, klikací nabídky, stavy voleb. */
import { beforeEach, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import "./index";
import { CmdRun, findCommand, runCommandLine, runScript, type Prompt } from "./commands";
import { newDraftModel } from "./doc";
import { mtextPreview } from "./annot/mtext";
import { toleranceValueProblem } from "./annot/gdt";
import { rectCornerProblem } from "./cmd-draw";
import { pickEntity } from "./select";
import { spatialIndex } from "./spatial";
import type { DPolyline, DraftEntity, DraftModel } from "./model";
import { sessionFor, type DraftSession } from "./session";

let m: DraftModel;
let s: DraftSession;
const ok = (text: string) => {
  const r = runScript(m, s, text);
  m = r.model;
  for (const x of r.results) expect(x.error, `${x.input}`).toBeUndefined();
  return r.results;
};
/** příkaz jako v GUI: zadání po jednom, odmítnutí v `rejects`, příkaz běží dál */
const gui = (name: string) => {
  const r = new CmdRun(findCommand(name)!, m, s, { interactive: true });
  r.start();
  const feed = (...toks: string[]) => {
    for (const t of toks) {
      const err = r.feedText(t);
      expect(err, `${name} ${t}`).toBeNull();
    }
    return r;
  };
  return { r, feed };
};
const pmsg = (r: CmdRun) => (r.prompt as Prompt | null)?.msg ?? "";

beforeEach(() => {
  setLang("cs");
  m = newDraftModel();
  s = sessionFor(m);
});

describe("U56 – geometrická chyba neukončí rozpracovanou operaci", () => {
  it("oblouk: malý poloměr se odmítne, body zůstanou, oprava poloměru dokončí oblouk", () => {
    const { r, feed } = gui("ARC");
    feed("0,0", "k", "30,0", "p", "10");
    expect(r.done).toBe(false);
    expect(r.rejects.join(" ")).toMatch(/menší než polovina tětivy 15/);
    expect(pmsg(r)).toMatch(/poloměr/);
    feed("25");
    expect(r.done).toBe(true);
    expect(r.error).toBeNull();
    expect(r.tx.created.length).toBe(1);
  });
  it("text: neexistující styl se odmítne, zarovnání zůstane a výzva stylu nabídne seznam", () => {
    const { r, feed } = gui("TEXT");
    feed("zarovnání", "střed", "styl");
    expect(r.prompt?.k === "text" && r.prompt.choices?.map((c) => c.v)).toContain("Standard");
    feed("NENI");
    expect(r.done).toBe(false);
    expect(r.rejects[0]).toMatch(/ve výkresu není/);
    feed("Standard", "10,10", "5", "0", "ahoj");
    expect(r.error).toBeNull();
    const e = r.tx.model.entities.at(-1) as unknown as { halign?: string };
    expect(e.halign).toBe("center");
  });
  it("text v textovém režimu (agenti): neexistující styl dál končí chybou", () => {
    const res = runScript(m, s, 'text styl NENI 0,0 5 0 "x"').results[0];
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/ve výkresu není/);
  });
});

describe("U57 – nemožné zaoblení obdélníku se neprovede potichu", () => {
  it("rectCornerProblem uvede maximum", () => {
    expect(rectCornerProblem(37, 24, { fillet: 100 }, String)).toMatch(/největší možné je R12/);
    expect(rectCornerProblem(37, 24, { fillet: 3 }, String)).toBeNull();
    expect(rectCornerProblem(10, 10, { chamfer: [6, 2] }, String)).toMatch(/nejvýš 5 × 5/);
  });
  it("GUI: druhý roh se odmítne, první roh zůstane, zmenšení poloměru volbou dokončí zaoblený obdélník", () => {
    const { r, feed } = gui("RECTANG");
    feed("zaoblení", "100", "0,0", "37,24");
    expect(r.done).toBe(false);
    expect(r.rejects[0]).toMatch(/nevejde/);
    feed("zaoblení", "3", "37,24");
    expect(r.done).toBe(true);
    const e = r.tx.model.entities.at(-1) as DPolyline;
    expect(e.bulges?.some((b) => b !== 0)).toBe(true);
  });
  it("text: chyba místo ostrého obdélníku", () => {
    const res = runScript(m, s, "obdélník zaoblení 100 0,0 37,24").results[0];
    expect(res.ok).toBe(false);
    expect(m.entities.length).toBe(0);
  });
});

describe("U59 – Metoda a Stupeň spline jsou vysvětlené", () => {
  it("výzva říká, jakou křivku uživatel kreslí, a přepnutí metody se ohlásí", () => {
    const { r, feed } = gui("SPLINE");
    expect(pmsg(r)).toMatch(/prochází body/);
    feed("stupeň", "2");
    expect(pmsg(r)).toMatch(/stupeň 2/);
    expect(r.logLines.join(" ")).toMatch(/metoda přepnuta na Řídicí/);
    feed("metoda", "proložit");
    expect(r.logLines.join(" ")).toMatch(/vždy kubickou/);
  });
});

describe("U60 – živý náhled formátovaného textu", () => {
  it("kódy se v náhledu převedou na formát", () => {
    const p = mtextPreview("a{\\fArial|b1;tučně}\\Lpod\\l{\\C1;r}%%c5");
    const runs = p[0];
    expect(runs.map((x) => x.s).join("")).toBe("atučněpodrØ5");
    expect(runs.find((x) => x.s === "tučně")?.bold).toBe(true);
    expect(runs.find((x) => x.s === "pod")?.under).toBe(true);
    expect(runs.find((x) => x.s === "r")?.color).toBe(1);
  });
});

describe("U61 – opakovaná úprava textů ukazuje neuložené změny a Dokončit", () => {
  it("po úpravě výzva hlásí čekající změny a nabídne Dokončit", () => {
    ok('text 0,0 5 0 "A"');
    const id = m.entities[0].id;
    const { r } = gui("TEXTEDIT");
    r.feed({ k: "ent", id, p: [0, 0] });
    r.feed({ k: "text", s: "B" });
    expect(pmsg(r)).toMatch(/uloží se po dokončení/);
    expect(r.prompt && "kw" in r.prompt && r.prompt.kw?.map((k) => k.id)).toContain("done");
    r.feed({ k: "kw", id: "done" });
    expect(r.done).toBe(true);
    expect(r.logLines.join(" ")).toMatch(/upraveno/);
  });
});

describe("U62 – hodnota tolerance se kontroluje", () => {
  it("záporná a nečíselná hodnota se odmítne, platná projde", () => {
    expect(toleranceValueProblem("-0.05")).toMatch(/záporná/);
    expect(toleranceValueProblem("ø")).toMatch(/neobsahuje číslo/);
    expect(toleranceValueProblem("ø0.05M")).toBeNull();
    expect(toleranceValueProblem("0")).toMatch(/větší než 0/);
  });
  it("GUI: odmítnutí neukončí příkaz; text: chyba", () => {
    const { r, feed } = gui("TOLERANCE");
    feed("poloha", "-0.05");
    expect(r.done).toBe(false);
    expect(r.rejects[0]).toMatch(/záporná/);
    expect(r.prompt?.k === "text" && r.prompt.choices?.length).toBeGreaterThan(0);
    feed("0.05");
    expect(r.prompt?.k === "text" && r.prompt.choices?.map((c) => c.v)).toContain("A,B,C");
    expect(runScript(m, s, "tolerance poloha -0.05 A 0,0").results[0].ok).toBe(false);
  });
});

describe("U63 – drsnost: stopy kliknutím, Dokola se stavem", () => {
  it("nabídka sedmi stop a stav Dokola", () => {
    const { r, feed } = gui("SURFSYM");
    const kwOf = (id: string) => (r.prompt && "kw" in r.prompt ? r.prompt.kw?.find((k) => k.id === id) : undefined);
    expect(kwOf("around")?.on).toBe(false);
    feed("dokola");
    expect(kwOf("around")?.on).toBe(true);
    feed("stopy");
    expect(r.prompt?.k === "text" && r.prompt.choices?.map((c) => c.v)).toEqual(["=", "⊥", "X", "M", "C", "R", "P"]);
  });
});

describe("U67 / U69 – šrafa: katalog vzorů a barvy kliknutím", () => {
  it("vzor: všechny vzory knihovny v nabídce, neznámý název výzvu neukončí", () => {
    const { r, feed } = gui("HATCH");
    feed("vzor");
    const ch = r.prompt?.k === "text" ? (r.prompt.choices ?? []).map((c) => c.v) : [];
    expect(ch).toEqual(expect.arrayContaining(["ANGLE", "HEX", "ANSI31", "SOLID"]));
    expect(ch.length).toBeGreaterThan(30);
    feed("NENI");
    expect(r.done).toBe(false);
    expect(r.rejects[0]).toMatch(/neznám/);
    feed("HEX");
    expect(r.prompt?.k).toBe("point");
  });
  it("přechod: vzorky barev a odmítnutí chybného kódu", () => {
    const { r, feed } = gui("HATCH");
    feed("přechod", "lineární");
    expect(r.prompt?.k === "text" && r.prompt.choices?.[0].swatch).toMatch(/^#/);
    feed("300");
    expect(r.rejects[0]).toMatch(/ACI 1–255/);
    feed("1", "");
    expect(r.prompt?.k).toBe("point");
  });
});

describe("U70 – hranice překrytá šrafou jde vybrat kliknutím na hranu", () => {
  it("klik na obvod kružnice vybere kružnici, ne šrafu nakreslenou nad ní", () => {
    ok("kružnice 0,0 10");
    ok("šrafa 0,0");
    const [circ, hat] = m.entities;
    expect(hat.type).toBe("hatch");
    const idx = spatialIndex(m.entities, { model: m });
    expect(pickEntity(m, idx, [10, 0], 0.5)?.id).toBe(circ.id);
    expect(pickEntity(m, idx, [0, 10], 0.5)?.id).toBe(circ.id);
    // šrafa na hraně leží (bez přednosti hranice by vyhrála – je nakreslená později) a dál jde vybrat
    expect(pickEntity(m, idx, [10, 0], 0.5, (e) => e.type === "hatch")?.id).toBe(hat.id);
  });
});

describe("U71 – počitadlo kopií po Zpět", () => {
  it("souhrn počítá jen kopie, které zůstaly", () => {
    ok("úsečka 0,0 10,0");
    const id = m.entities[0].id;
    const res = ok(`kopie ${id} 0,0 0,10 0,20 zpět ""`)[0];
    expect(m.entities.length).toBe(2);
    expect(res.log.join(" ")).toMatch(/zkopírováno entit: 1/);
  });
});

describe("U71 – souhrn ořezu / zaoblení po Zpět", () => {
  it("oříznout: dvě operace, jedno Zpět → oříznuto 1", () => {
    ok("úsečka 0,0 0,20");
    ok("úsečka -10,5 20,5");
    ok("úsečka -10,15 20,15");
    const [, a, b] = m.entities;
    const { r } = gui("TRIM");
    r.feed({ k: "ent", id: a.id, p: [18, 5] });
    r.feed({ k: "ent", id: b.id, p: [18, 15] });
    r.feed({ k: "kw", id: "undo" });
    r.feed({ k: "none" });
    expect(r.logLines.at(-1)).toMatch(/oříznuto: 1$/);
  });
  it("zaoblit: dvě zaoblení, jedno Zpět → zaoblení 1", () => {
    ok("úsečka 0,0 20,0");
    ok("úsečka 0,0 0,20");
    ok("úsečka 50,0 70,0");
    ok("úsečka 50,0 50,20");
    const [a, b, c2, d] = m.entities;
    const { r, feed } = gui("FILLET");
    feed("poloměr", "2", "více");
    r.feed({ k: "ent", id: a.id, p: [10, 0] });
    r.feed({ k: "ent", id: b.id, p: [0, 10] });
    r.feed({ k: "ent", id: c2.id, p: [60, 0] });
    r.feed({ k: "ent", id: d.id, p: [50, 10] });
    r.feed({ k: "kw", id: "undo" });
    r.feed({ k: "none" });
    expect(r.logLines.at(-1)).toMatch(/zaoblení: 1$/);
  });
});

describe("U72 – přepnutí Oříznout / Prodloužit je vidět", () => {
  it("výzva i stav volby se změní, souhrn uvede skutečnou operaci", () => {
    ok("úsečka 0,0 0,20");
    ok("úsečka -10,10 20,10");
    const [, l2] = m.entities;
    const { r, feed } = gui("EXTEND");
    expect(pmsg(r)).toMatch(/^Prodloužit/);
    feed("oříznout");
    expect(pmsg(r)).toMatch(/^Oříznout objekt \(jednou/);
    const t = r.prompt && "kw" in r.prompt ? r.prompt.kw?.find((k) => k.id === "trim") : undefined;
    expect(t?.on).toBe(true);
    r.feed({ k: "ent", id: l2.id, p: [18, 10] });
    r.feed({ k: "none" });
    expect(r.logLines.join(" ")).toMatch(/oříznuto: 1/);
  });
});

describe("U74 – Rozdělit → Blok nabízí definice bloků", () => {
  it("seznam bloků a id vloženého bloku místo názvu", () => {
    ok("kružnice 0,0 1");
    ok(`blok ZNACKA 0,0 ${m.entities[0].id} ""`);
    ok("vložit ZNACKA 50,50");
    const ins = m.entities.find((e) => e.type === "insert")!;
    ok("úsečka 0,0 100,0");
    const line = m.entities.at(-1)!;
    const { r, feed } = gui("DIVIDE");
    r.feed({ k: "ent", id: line.id, p: [50, 0] });
    feed("blok");
    expect(r.prompt?.k === "text" && r.prompt.choices?.map((c) => c.v)).toEqual(["ZNACKA"]);
    feed("NENI");
    expect(r.rejects[0]).toMatch(/bloky: ZNACKA/);
    feed(ins.id, "ano", "4");
    expect(r.error).toBeNull();
    expect(r.tx.created.length).toBe(3);
  });
});

describe("U75 – Posunout bod spline kliknutím", () => {
  it("klik poblíž řídicího bodu ho vybere; číslo funguje dál", () => {
    ok("spline metoda řídicí 0,0 10,10 20,0 30,10 \"\"");
    const sp = m.entities[0];
    const { r, feed } = gui("SPLINEDIT");
    r.feed({ k: "ent", id: sp.id, p: [0, 0] });
    feed("posunout-bod");
    expect(r.prompt?.k).toBe("point");
    expect(r.prompt?.k === "point" && r.prompt.preview?.([20, 1]).length).toBeGreaterThan(4);
    r.feed({ k: "point", p: [19.5, 0.4] });
    expect(r.logLines.join(" ")).toMatch(/vybrán bod 3/);
    r.feed({ k: "point", p: [20, -5] });
    r.cancel();
    const ctrl = (r.tx.model.entities[0] as unknown as { ctrl: number[][] }).ctrl;
    expect(ctrl[2]).toEqual([20, -5]);
    const res = runScript(m, s, `upravit-spline ${sp.id} posunout-bod 2 10,20 ""`).results[0];
    expect(res.error).toBeUndefined();
  });
});

describe("U76 / U80 – obdélníkové pole: náhled, oprava parametrů, varování na nulové rozteče", () => {
  it("náhled u roztečí a potvrzení s Upravit-parametry", () => {
    ok("úsečka 0,0 10,0");
    const id = m.entities[0].id;
    const { r, feed } = gui("ARRAYRECT");
    r.feedSelection([id], 0);
    feed("2", "2");
    expect(r.prompt?.k === "dist" && r.prompt.preview?.([0, 0]).length).toBe(3);
    feed("0", "0", "0");
    expect(r.prompt?.k).toBe("kw");
    expect(pmsg(r)).toMatch(/3 položek leží přesně na sobě/);
    feed("upravit-parametry", "2", "2", "30", "20", "0");
    expect(pmsg(r)).not.toMatch(/na sobě/);
    feed("");
    expect(r.done).toBe(true);
    expect(r.tx.created.length).toBe(3);
  });
  it("text: skript bez potvrzení dál funguje", () => {
    ok("úsečka 0,0 10,0");
    ok(`pole-obdélníkové ${m.entities[0].id} 2 2 30 20`);
    expect(m.entities.length).toBe(4);
  });
});

describe("U79 – výchozí základní bod pole po dráze je ve výzvě", () => {
  it("výzva metody uvádí začátek dráhy", () => {
    ok("úsečka 0,0 10,0");
    ok("úsečka 0,20 100,20");
    const [a, path] = m.entities;
    const { r } = gui("ARRAYPATH");
    r.feedSelection([a.id], 0);
    r.feed({ k: "ent", id: path.id, p: [50, 20] });
    expect(pmsg(r)).toMatch(/základní bod = začátek dráhy 0(\.0+)?,20/);
  });
});

describe("U81 – přepínače Přenést vlastnosti mají stav", () => {
  it("stav přepínačů a souhrn u výzvy", () => {
    const { r, feed } = gui("MATCHPROP");
    feed("nastavení", "nic");
    const st = () => (r.prompt && "kw" in r.prompt ? Object.fromEntries((r.prompt.kw ?? []).filter((k) => k.on !== undefined).map((k) => [k.id, k.on])) : {});
    expect(Object.values(st()).every((v) => v === false)).toBe(true);
    expect(pmsg(r)).toMatch(/přenáší se: nic/);
    feed("barva");
    expect(st().color).toBe(true);
    expect(pmsg(r)).toMatch(/přenáší se: Barva/);
    feed("");
    expect(pmsg(r)).toMatch(/Vyberte zdrojový objekt \(přenáší se: Barva\)/);
  });
});

describe("U83 – definice atributu: režimy kliknutím", () => {
  it("režimy jsou v nabídce se stavem", () => {
    const { r, feed } = gui("ATTDEF");
    const lab = () => (r.prompt?.k === "text" ? (r.prompt.choices ?? []).map((c) => c.label) : []);
    expect(lab()).toContain("☐ Neviditelný");
    feed("Neviditelný");
    expect(lab()).toContain("☑ Neviditelný");
  });
});

describe("U66 – revizní obláček: výzva říká, co jde vybrat", () => {
  it("výzva Objekt uvádí uzavřenou hranici", () => {
    const { r, feed } = gui("REVCLOUD");
    feed("objekt");
    expect(pmsg(r)).toMatch(/uzavřenou hranici/);
    const e = { type: "line" } as DraftEntity;
    expect(r.prompt?.k === "entity" && r.prompt.filter?.(e)).toBe(false);
  });
});

describe("U83 – Upravit atributy v GUI otevře formulář správce bloků", () => {
  it("výběr vložení + panel bloků místo zápisu ZNAČKA=hodnota", () => {
    ok('definice-atributu CISLO "Číslo" "001" 0,0 2.5 0');
    ok("kružnice 0,0 5");
    ok(`blok DIL 0,0 ${m.entities.map((e) => e.id).join(" ")} ""`);
    ok("vložit DIL 50,50");
    const ins = m.entities.find((e) => e.type === "insert")!;
    expect((ins as unknown as { attribs?: unknown[] }).attribs?.length).toBe(1);
    let opened = "";
    const r = new CmdRun(findCommand("ATTEDIT")!, m, s, { interactive: true, ui: { openPanel: (p) => (opened = p) } });
    r.start();
    r.feed({ k: "ent", id: ins.id, p: [50, 50] });
    expect(r.done).toBe(true);
    expect(opened).toBe("blocks");
    expect(s.sel).toEqual([ins.id]);
    // text (agenti) beze změny
    ok(`upravit-atributy ${ins.id} CISLO=002`);
    // celý řádek s hodnotami v GUI (Použít / Obnovit automaticky v panelu – U100) se provede, panel se neotvírá
    opened = "";
    const line = runCommandLine(m, s, `upravit-atributy ${ins.id} CISLO=003`, { interactive: true, ui: { openPanel: (p) => (opened = p) } });
    expect(line.result.ok, line.result.error).toBe(true);
    expect(opened).toBe("");
    const after = line.model.entities.find((e) => e.id === ins.id) as unknown as { attribs: { value: string }[] };
    expect(after.attribs[0].value).toBe("003");
    // jen vložení (bez hodnot) → panel
    expect(runCommandLine(m, s, `upravit-atributy ${ins.id}`, { interactive: true, ui: { openPanel: (p) => (opened = p) } }).result.ok).toBe(true);
    expect(opened).toBe("blocks");
  });
});
