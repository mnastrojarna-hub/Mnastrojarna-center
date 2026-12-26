/**
 * Vlna 24, kolo 4, stopa a2 – textové cesty k ovladačům, které je dřív neměly (čistá část bez jádra):
 * zobraz pravoúhlá / pozadí / myš (ZO-015/018/019), filtr výběru (NA-003), smazat výběr (TV-035), katalog normálií
 * (CAT-002…006), ozubení výchozí hodnoty (GEAR-UI-002), podklad skici (SK-BG-001…005) a Zobrazit vše ve skice
 * i s kótami (KEY-039). Geometrie neutrální (kvádr, obdélník 24 × 12).
 */
import { describe, expect, it } from "vitest";
import { applySettingsPatch, parseApiCommand } from "../agent-api";
import { parseCatalog, runCatalog, findFamily } from "../agent-catalog";
import { applyEdit, parseEditLine } from "../agent-edit";
import { parseAgentText } from "../agent";
import { applyUnderlay, parseUnderlay, setUnderlayPdfHost } from "../agent-underlay";
import { deleteBySelection } from "../delete-selection";
import { newFeature } from "../defaults";
import { KINDS } from "../gears";
import { loadFavorites, loadLibRecent, pushLibRecent } from "../library";
import { DEFAULT_SETTINGS } from "../settings";
import { dimFitPoints } from "../sketch-fit";
import { entitiesFromPoints, fitView, pointVisible } from "../sketch-kbd";
import { underlayToSketch, underlayWidth } from "../sketch-underlay";
import { emptyDoc, type CadDoc, type Feature, type SketchDim, type SketchEntity, type SketchUnderlay, type Vec2 } from "../types";
import { initState, wizardReducer, currentData } from "@/components/cad/gears/wizard-state";

const api = (line: string) => parseApiCommand(line.split(/\s+/));
type SketchF = Extract<Feature, { type: "sketch" }>;

describe("ZO-015/018/019: zobraz pravoúhlá | perspektiva | pozadí | myš", () => {
  it("rozbor: volby karty Zobrazení jako záplata Nastavení", () => {
    expect(api("zobraz pravoúhlá")).toEqual({ kind: "viewPref", patch: { ortho: true } });
    expect(api("zobraz perspektiva")).toEqual({ kind: "viewPref", patch: { ortho: false } });
    expect(api("view orthographic")).toEqual({ kind: "viewPref", patch: { ortho: true } });
    expect(api("zobraz pozadí bílé")).toEqual({ kind: "viewPref", patch: { bg: "white" } });
    expect(api("zobraz pozadí grafit")).toEqual({ kind: "viewPref", patch: { bg: "dark" } });
    expect(api("zobraz myš solidworks")).toEqual({ kind: "viewPref", patch: { mouse: "solidworks" } });
    // Touchpad = jako položka nabídky: jednoduché ovládání + levé tažení otáčí
    expect(api("zobraz myš touchpad")).toEqual({ kind: "viewPref", patch: { mouse: "simple", leftDrag: "orbit" } });
    // styl a přizpůsobení zůstávají
    expect(api("zobraz drátový")).toEqual({ kind: "display", mode: "wireframe" });
    expect(api("zobraz přizpůsobit")).toEqual({ kind: "fit" });
  });
  it("neznámá volba = chyba s výčtem voleb (nic se tiše neuhádne)", () => {
    // vlna 27: odlehčené zobrazení velké sestavy
    const light = (l: string) => (api(l) as unknown as { cmd: unknown }).cmd;
    expect(light("zobraz odlehčit")).toEqual({ what: "status" });
    expect(light("zobraz odlehčit pohyb")).toEqual({ what: "motion", on: true });
    expect(light("view lighten fasteners off")).toEqual({ what: "std", on: false });
    expect(light('zobraz odlehčit jen "Rám A"')).toEqual({ what: "focus", name: "Rám A" });
    expect(light("ansicht entlasten nur #2")).toEqual({ what: "focus", name: "#2" });
    expect(light("zobraz odlehčit vyp")).toEqual({ what: "off" });
    expect(() => api("zobraz odlehčit rychle")).toThrow(/pohyb \[vyp\]/);
    expect(() => api("zobraz pozadí zelené")).toThrow(/motiv \| modré \| světlé \| grafit \| bílé/);
    expect(() => api("zobraz pozadí")).toThrow(/chybí volba/);
    expect(() => api("zobraz myš blender")).toThrow(/zw3d .* solidworks .* touchpad/);
  });
  it("záplata projde kontrolou Nastavení (stejná cesta jako setSettings a tlačítka pásu)", () => {
    for (const line of ["zobraz pravoúhlá", "zobraz pozadí světlé", "zobraz myš touchpad", "zobraz myš zw3d"]) {
      const c = api(line);
      if (c?.kind !== "viewPref") throw new Error(line);
      const next = applySettingsPatch(DEFAULT_SETTINGS, c.patch);
      for (const [k, v] of Object.entries(c.patch)) expect(next[k as keyof typeof next]).toEqual(v);
    }
  });
  it("text i JSON řádek jdou stejným rozborem (parseAgentText → api)", () => {
    const p = parseAgentText("zobraz pravoúhlá\nzobraz pozadí bílé\nfiltr plocha\nsmazat výběr");
    expect(p.errors).toEqual([]);
    expect(p.ops.map((o) => (o.k === "api" ? o.cmd.kind : o.k))).toEqual(["viewPref", "viewPref", "pickFilter", "deleteSel"]);
  });
});

describe("NA-003: filtr výběru", () => {
  it("druh entity, skryté zap/vyp a výpis", () => {
    expect(api("filtr plocha")).toEqual({ kind: "pickFilter", filter: "face" });
    expect(api("filtr výběru hrana")).toEqual({ kind: "pickFilter", filter: "edge" });
    expect(api("filtr vše")).toEqual({ kind: "pickFilter", filter: "all" });
    expect(api("filtr skryté zap")).toEqual({ kind: "pickFilter", through: true });
    expect(api("filtr plocha skryté vyp")).toEqual({ kind: "pickFilter", filter: "face", through: false });
    expect(api("filtr")).toEqual({ kind: "pickFilter" });
  });
  it("chyby: neznámé slovo, dva druhy, skryté bez zap/vyp", () => {
    expect(() => api("filtr blbost")).toThrow(/neznámé slovo/);
    expect(() => api("filtr plocha hrana")).toThrow(/jen jeden druh/);
    expect(() => api("filtr skryté")).toThrow(/zap nebo vyp/);
  });
});

describe("TV-035: smazat výběr (tlačítko Smazat nad výběrem)", () => {
  const part = (): CadDoc => {
    const d = emptyDoc("Kvádr");
    const box = newFeature(d, "box", { size: [20, 34, 20] } as Partial<Feature>);
    return { ...d, features: [box] };
  };
  it("rozbor: smazat výběr → api deleteSel; smazat \"výběr\" v uvozovkách = prvek toho jména", () => {
    expect(api("smazat výběr")).toEqual({ kind: "deleteSel" });
    expect(api("delete selection")).toEqual({ kind: "deleteSel" });
    expect(parseEditLine("smazat výběr")).toBeNull();
    expect(parseEditLine('smazat "výběr"')).toMatchObject({ cmd: { kind: "delete", targets: ["výběr"] } });
  });
  it("vybraná plocha dílu → nový prvek Odstranit plochu (jako tlačítko Smazat)", () => {
    const d = part();
    const r = deleteBySelection(d, [{ kind: "face", index: 2 }]);
    expect(r.added).toHaveLength(1);
    expect(r.added[0]).toMatchObject({ type: "deleteFace", faces: [2] });
    expect(r.doc.features.at(-1)).toBe(r.added[0]);
    expect(r.log[0]).toMatch(/F3/);
  });
  it("prvek historie, upravovaný prvek, těleso", () => {
    const d = part();
    const id = d.features[0].id;
    expect(deleteBySelection(d, [{ kind: "feature", featureId: id }]).doc.features).toEqual([]);
    expect(deleteBySelection(d, [], { active: id }).doc.features).toEqual([]);
    expect(deleteBySelection(d, [{ kind: "body" }]).log[0]).toMatch(/celé těleso/);
  });
  it("prázdný výběr a samotná hrana = chyba s návodem, nic se nesmaže", () => {
    const d = part();
    expect(() => deleteBySelection(d, [])).toThrow(/výběr je prázdný: vyber F3/);
    expect(() => deleteBySelection(d, [{ kind: "edge", index: 0 }])).toThrow(/Hranu ani bod/);
  });
});

describe("CAT-002…006: katalog normálií", () => {
  it("rozbor (cs/en/de) a neznámé slovo", () => {
    expect(parseCatalog(["katalog"])).toEqual({ op: "overview" });
    expect(parseCatalog(["katalog", "hledat", "m8x30"])).toEqual({ op: "search", query: "m8x30" });
    expect(parseCatalog(["catalog", "search", "bearing", "6204"])).toEqual({ op: "search", query: "bearing 6204" });
    expect(parseCatalog(["katalog", "kategorie"])).toEqual({ op: "groups" });
    expect(parseCatalog(["katalog", "kategorie", "ložiska"])).toEqual({ op: "groups", group: "ložiska" });
    expect(parseCatalog(["katalog", "oblíbené"])).toEqual({ op: "favorites" });
    expect(parseCatalog(["katalog", "oblíbené", "přidat", "ISO", "4762"])).toEqual({ op: "favorite", on: true, family: "ISO 4762" });
    expect(parseCatalog(["katalog", "favoriten", "entfernen", "iso4762"])).toEqual({ op: "favorite", on: false, family: "iso4762" });
    expect(parseCatalog(["katalog", "nedávno", "použité"])).toEqual({ op: "recent" });
    expect(parseCatalog(["kvádr", "10"])).toBeNull();
    expect(() => parseCatalog(["katalog", "blbost"])).toThrow(/neznámé slovo/);
    expect(() => parseCatalog(["katalog", "oblíbené", "iso4762"])).toThrow(/přidat nebo odebrat/);
    expect(api("katalog hledat m8x30")).toEqual({ kind: "catalog", cmd: { op: "search", query: "m8x30" } });
  });
  it("hledat = výsledky vyhledávání okna (označení, rodina, id)", () => {
    const out = runCatalog({ op: "search", query: "m8x30" });
    expect(out[0]).toMatch(/^✓ katalog „m8x30“/);
    expect(out.some((l) => /ISO 4762 .*M8×30/.test(l) && /id iso4762/.test(l))).toBe(true);
    expect(runCatalog({ op: "search", query: "qqqzzz" })[0]).toMatch(/^= .*nic nenalezeno/);
  });
  it("kategorie: seznam s počty a rodiny jedné kategorie (i jednoznačný začátek názvu)", () => {
    const all = runCatalog({ op: "groups" });
    expect(all.some((l) => /Ložiska \(\d+\)/.test(l))).toBe(true);
    const lo = runCatalog({ op: "groups", group: "ložisk" });
    expect(lo[0]).toMatch(/kategorie „Ložiska“/);
    expect(lo.some((l) => /id bearing6/.test(l))).toBe(true);
    expect(() => runCatalog({ op: "groups", group: "xyz" })).toThrow(/neznám – kategorie:/);
  });
  it("oblíbené: výslovně přidat / odebrat, opakování nic nepřepne, výpis", () => {
    const before = loadFavorites();
    expect(runCatalog({ op: "favorite", on: true, family: "ISO 4762" })[0]).toMatch(/^✓ oblíbené: přidána rodina/);
    expect(runCatalog({ op: "favorite", on: true, family: "iso4762" })[0]).toMatch(/^= .*už je v oblíbených/);
    expect(loadFavorites()).toContain("iso4762");
    expect(runCatalog({ op: "favorites" }).some((l) => /id iso4762/.test(l))).toBe(true);
    expect(runCatalog({ op: "favorite", on: false, family: "iso4762" })[0]).toMatch(/odebrána rodina/);
    expect(runCatalog({ op: "favorite", on: false, family: "iso4762" })[0]).toMatch(/v oblíbených není/);
    expect(loadFavorites()).toEqual(before.filter((x) => x !== "iso4762"));
  });
  it("rodina musí být jednoznačná – jinak chyba se seznamem id", () => {
    expect(findFamily("iso4762").id).toBe("iso4762");
    expect(findFamily("ISO 4762").id).toBe("iso4762");
    expect(() => findFamily("qqqzzz")).toThrow(/katalog nezná/);
  });
  it("nedávno použité: vložení z okna i textem (normálie …) se vypíše", () => {
    pushLibRecent({ familyId: "iso4762", values: {}, designation: "ISO 4762 – M6×20 – 8.8" });
    const out = runCatalog({ op: "recent" });
    expect(out[0]).toMatch(/^✓ nedávno použité: \d+/);
    expect(out[1]).toMatch(/ISO 4762 – M6×20/);
    expect(loadLibRecent()[0].designation).toBe("ISO 4762 – M6×20 – 8.8");
  });
});

describe("GEAR-UI-002: Ozubení – Výchozí hodnoty", () => {
  it("kolo <druh> bez hodnot = výchozí hodnoty průvodce po „Výchozí hodnoty“", () => {
    const p = parseAgentText("nový díl Kolo\nkolo čelní");
    const op = p.ops.find((o) => o.k === "feature") as { feature: Feature } | undefined;
    expect(p.errors).toEqual([]);
    const data = (op!.feature as unknown as { data: Record<string, unknown> }).data;
    const changed = wizardReducer(initState({ kind: "spur" }), { t: "set", patch: { m: 5, z: 40 } });
    const reset = currentData(wizardReducer(changed, { t: "reset" }));
    expect(reset).toEqual(KINDS.spur.defaults());
    for (const [k, v] of Object.entries(reset)) expect(data[k], k).toEqual(v);
  });
});

describe("SK-BG-001…004: podklad skici textem", () => {
  const U = (o: Partial<SketchUnderlay> = {}): SketchUnderlay => ({ id: "u1", src: "data:image/png;base64,AAAA", w: 400, h: 200, name: "foto.png", x: 0, y: 0, mmPerPx: 0.5, angle: 0, opacity: 0.6, ...o });
  const doc = (u: SketchUnderlay | null = U(), ents: SketchEntity[] = [{ id: "e1", type: "line", a: [-50, 0], b: [50, 0] }]): CadDoc => {
    const sk = { id: "s1", name: "Skica 1", type: "sketch", plane: "XY", entities: ents, constraints: [], dims: [] } as unknown as Feature;
    return { ...emptyDoc("Podklad"), features: [sk], ...(u ? { underlays: { s1: u } } : {}) };
  };
  const run = async (d: CadDoc, line: string) => {
    const e = parseEditLine(line);
    if (!e || "pop" in e || e.cmd.kind !== "underlay") throw new Error(`není podklad: ${line}`);
    return applyEdit(d, e.cmd);
  };
  it("rozbor: celá rodina jedním příkazem, chyby s návodem", () => {
    expect(parseUnderlay([])).toEqual({ op: "info" });
    expect(parseUnderlay(["kalibrovat", "0", "0", "100", "0", "délka", "120"])).toEqual({ op: "calibrate", a: { mm: [0, 0] }, b: { mm: [100, 0] }, length: 120 });
    expect(parseUnderlay(["kalibrovat", "px", "0", "100", "400", "100", "délka", "250"])).toEqual({ op: "calibrate", a: { px: [0, 100] }, b: { px: [400, 100] }, length: 250 });
    expect(parseUnderlay(["kalibrovat", "e1.a", "e1.b", "na", "80"])).toMatchObject({ op: "calibrate", a: { ref: { e: "e1", k: "a" } }, b: { ref: { e: "e1", k: "b" } }, length: 80 });
    expect(parseUnderlay(["posun", "10", "-5"])).toEqual({ op: "move", d: [10, -5] });
    expect(parseUnderlay(["střed", "1,5", "2"])).toEqual({ op: "center", p: [1.5, 2] });
    expect(parseUnderlay(["šířka", "300"])).toEqual({ op: "width", w: 300 });
    expect(parseUnderlay(["natočení", "90"])).toEqual({ op: "angle", a: 90 });
    expect(parseUnderlay(["krytí", "40", "%"])).toEqual({ op: "opacity", pct: 40 });
    expect(parseUnderlay(["skrýt"])).toEqual({ op: "hidden", on: true });
    expect(parseUnderlay(["zobrazit"])).toEqual({ op: "hidden", on: false });
    expect(parseUnderlay(["odebrat"])).toEqual({ op: "remove" });
    expect(parseUnderlay(["převést", "na", "entity", "pomocné"])).toEqual({ op: "convert", construction: true });
    expect(parseUnderlay(["strana", "2"])).toEqual({ op: "page", n: 2 });
    expect(() => parseUnderlay(["kalibrovat", "0", "0", "100", "0"])).toThrow(/dva body a skutečnou vzdálenost/);
    expect(() => parseUnderlay(["kalibrovat", "0", "0", "100", "0", "délka", "-3"])).toThrow(/kladné/);
    expect(() => parseUnderlay(["posun", "10"])).toThrow(/dx dy/);
    expect(() => parseUnderlay(["krytí", "0"])).toThrow(/5 až 100/);
    expect(() => parseUnderlay(["blbost"])).toThrow(/neznámé slovo/);
    // řádek programu jde do úprav skici (blok skici zůstává)
    expect(parseEditLine("podklad posun 10 0")).toMatchObject({ cmd: { kind: "underlay" }, block: "keep" });
    expect(parseEditLine("underlay move 10 0")).toMatchObject({ cmd: { kind: "underlay", cmd: { op: "move" } } });
  });
  it("SK-BG-001 kalibrace dvěma body: mm, pixely obrázku i body entity – stejně jako klik v panelu", async () => {
    const r = await run(doc(), "podklad kalibrovat -50 0 50 0 délka 200");
    const n = r.doc.underlays!.s1;
    expect(underlayWidth(n)).toBeCloseTo(400, 9); // 100 mm → 200 mm: dvojnásobek
    expect(n.x).toBeCloseTo(50, 9); // kolem prvního bodu (jako calibrateUnderlay v panelu)
    expect(r.changed).toBe(true);
    expect(r.log[0]).toMatch(/^✓ podklad zkalibrován: 200 mm/);
    const px = await run(doc(), "podklad kalibrovat px 0 100 400 100 délka 100");
    expect(underlayWidth(px.doc.underlays!.s1)).toBeCloseTo(100, 9);
    const ref = await run(doc(), "podklad kalibrovat e1.a e1.b délka 50");
    expect(underlayWidth(ref.doc.underlays!.s1)).toBeCloseTo(100, 9);
    await expect(run(doc(), "podklad kalibrovat e9.a e1.b délka 50")).rejects.toThrow(/e9\.a/);
    await expect(run(doc(), "podklad kalibrovat 1 1 1 1 délka 50")).rejects.toThrow(/splývají/);
  });
  it("SK-BG-002 posun, střed, šířka, natočení, krytí, skrýt/zobrazit", async () => {
    let d = (await run(doc(), "podklad posun 10 -5")).doc;
    expect([d.underlays!.s1.x, d.underlays!.s1.y]).toEqual([10, -5]);
    d = (await run(d, "podklad střed 0 0")).doc;
    expect([d.underlays!.s1.x, d.underlays!.s1.y]).toEqual([0, 0]);
    d = (await run(d, "podklad šířka 100")).doc;
    expect(underlayWidth(d.underlays!.s1)).toBeCloseTo(100, 9);
    d = (await run(d, "podklad natočení 270")).doc;
    expect(d.underlays!.s1.angle).toBe(-90);
    d = (await run(d, "podklad krytí 35")).doc;
    expect(d.underlays!.s1.opacity).toBeCloseTo(0.35, 9);
    d = (await run(d, "podklad skrýt")).doc;
    expect(d.underlays!.s1.hidden).toBe(true);
    expect((await run(d, "podklad skrýt")).log[0]).toMatch(/^= podklad už je skrytý/);
    d = (await run(d, "podklad zobrazit")).doc;
    expect(d.underlays!.s1.hidden).toBeUndefined();
    // podklad se mění mimo prvek skici – prvek skici zůstává týmž objektem (model se nepřestavuje)
    const before = doc();
    expect((await run(before, "podklad posun 1 1")).doc.features[0]).toBe(before.features[0]);
    const info = await run(d, "podklad");
    expect(info.log[0]).toMatch(/^✓ podklad skici „Skica 1“: foto\.png · 400 × 200 px · 100 × 50 mm/);
  });
  it("SK-BG-003 odebrat; skica bez podkladu = výpis „=“ / chyba s návodem", async () => {
    const r = await run(doc(), "podklad odebrat");
    expect(r.doc.underlays).toBeUndefined();
    expect(r.log[0]).toMatch(/^✓ podklad „foto\.png“ odebrán ze skici „Skica 1“/);
    expect((await run(r.doc, "podklad")).log[0]).toMatch(/^= skica „Skica 1“ nemá podklad/);
    await expect(run(r.doc, "podklad posun 1 1")).rejects.toThrow(/nemá podklad/);
  });
  it("SK-BG-004 převést čáry PDF: bez aplikace chyba, s aplikací entity e2…, pomocné; obrázek ≠ PDF", async () => {
    const pdf = U({ page: 1, pages: 2, pxPerPt: 1, name: "plan.pdf" });
    await expect(run(doc(U()), "podklad převést")).rejects.toThrow(/obrázek, ne stránka PDF/);
    setUnderlayPdfHost(null);
    await expect(run(doc(pdf), "podklad převést")).rejects.toThrow(/jen v aplikaci v prohlížeči/);
    const calls: unknown[] = [];
    setUnderlayPdfHost({
      entities: async (u, o) => {
        calls.push([u.id, o.construction]);
        const ents: SketchEntity[] = [
          { id: "x", type: "line", a: [0, 0], b: [10, 0], ...(o.construction ? { construction: true } : {}) } as SketchEntity,
          { id: "y", type: "circle", cx: 5, cy: 5, r: 2, ...(o.construction ? { construction: true } : {}) } as SketchEntity,
        ];
        return { entities: ents, found: 2, paths: 2 };
      },
      page: async (u, n) => ({ ...u, page: n, src: "data:image/png;base64,BBBB" }),
    });
    try {
      const r = await run(doc(pdf), "podklad převést pomocné");
      const sk = r.doc.features[0] as SketchF;
      expect(sk.entities.map((e) => e.id)).toEqual(["e1", "e2", "e3"]);
      expect(sk.entities.slice(1).every((e) => (e as { construction?: boolean }).construction)).toBe(true);
      expect(r.touched).toContain("s1");
      expect(r.log[0]).toMatch(/^✓ z PDF vloženo do skici „Skica 1“ entit: 2 \(e2, e3\), pomocné/);
      expect(calls).toEqual([["u1", true]]);
      const pg = await run(doc(pdf), "podklad strana 2");
      expect(pg.doc.underlays!.s1.page).toBe(2);
      await expect(run(doc(pdf), "podklad strana 3")).rejects.toThrow(/2 stran/);
    } finally {
      setUnderlayPdfHost(null);
    }
  });
  it("cíl: skica bloku (skica \"…\"), jinak skica otevřená ve skicáři, jinak poslední", async () => {
    const d0 = doc();
    const s2 = { ...(d0.features[0] as SketchF), id: "s2", name: "Skica 2" } as Feature;
    const d: CadDoc = { ...d0, features: [d0.features[0], s2], underlays: { s1: U(), s2: U({ id: "u2", x: 100 }) } };
    const last = await applyUnderlay(d, { op: "move", d: [1, 0] });
    expect(last.doc.underlays!.s2.x).toBe(101);
    const open = await applyUnderlay(d, { op: "move", d: [1, 0] }, "s1");
    expect(open.doc.underlays!.s1.x).toBe(1);
    expect(underlayToSketch(open.doc.underlays!.s1, [200, 100])).toEqual([1, 0]);
  });
});

describe("SK-BG-005: seznam bodů ze schránky = souřadnice textem (schránka je jen přenos)", () => {
  it("lomená x y … + vazba pevně na body dá stejnou entitu a ukotvení jako vložení ze schránky", () => {
    const pts: Vec2[] = [[0, 0], [10, 0], [10, 5], [0, 8]];
    const paste = entitiesFromPoints("polyline", pts, { fixed: true });
    const p = parseAgentText(`nový díl X\nskica XY: lomená ${pts.map((q) => q.join(" ")).join(" ")}\n${pts.map((_, i) => `vazba pevně e1.p${i}`).join("\n")}`);
    expect(p.errors).toEqual([]);
    const ents = p.ops.filter((o) => o.k === "entities").flatMap((o) => (o.k === "entities" ? o.entities : []));
    const e = ents[0] as Extract<SketchEntity, { type: "polyline" }>;
    expect(e.type).toBe("polyline");
    expect(e.points).toEqual((paste.entities[0] as Extract<SketchEntity, { type: "polyline" }>).points);
    const fixed = p.ops.flatMap((o) => (o.k === "constraints" ? o.items : []));
    expect(fixed).toHaveLength(pts.length);
    expect(paste.constraints.filter((c) => c.type === "fixed")).toHaveLength(pts.length);
    expect(JSON.stringify(fixed)).toContain("fixed");
  });
});

describe("KEY-039: Zobrazit vše ve skice zahrne kóty", () => {
  // obrys 24 × 12, kóta horní úsečky s popiskem 20 mm nad obrysem (jako v nálezu 4. 12.)
  const ents: SketchEntity[] = [
    { id: "e1", type: "line", a: [0, 0], b: [24, 0] },
    { id: "e2", type: "line", a: [24, 0], b: [24, 12] },
    { id: "e3", type: "line", a: [24, 12], b: [0, 12] },
    { id: "e4", type: "line", a: [0, 12], b: [0, 0] },
  ];
  const dim: SketchDim = { id: "d1", type: "length", refs: [{ e: "e3", k: "self" }], value: 24, driving: true, offset: [0, 20] };
  const size = { w: 1400, h: 600 };
  const geo: Vec2[] = ents.flatMap((e) => (e.type === "line" ? [e.a, e.b] : []));
  it("popisek kóty je první bod kóty a leží nad obrysem", () => {
    const pts = dimFitPoints(ents, [dim]);
    expect(pts).toHaveLength(3);
    // popisek = střed úsečky + posun popisku (mm ve skice): [12; 12] + [0; 20]
    expect(pts[0][1]).toBeCloseTo(32, 9);
    expect(pts[0][0]).toBeCloseTo(12, 9);
  });
  it("jen geometrie: popisek mimo plátno (nález); s body kót: popisek i obrys na plátně", () => {
    const label = dimFitPoints(ents, [dim])[0];
    const before = fitView(geo, size)!;
    expect(pointVisible(before, size, label, 0)).toBe(false);
    const after = fitView([...geo, ...dimFitPoints(ents, [dim])], size)!;
    expect(pointVisible(after, size, label, 24)).toBe(true);
    for (const p of geo) expect(pointVisible(after, size, p, 24)).toBe(true);
  });
  it("kóty poloměru, průměru a úhlu dávají body na kružnici / oblouku; neplatný odkaz nic", () => {
    const c: SketchEntity = { id: "c1", type: "circle", cx: 0, cy: 0, r: 5 };
    expect(dimFitPoints([c], [{ id: "d", type: "diameter", refs: [{ e: "c1", k: "self" }], value: 10, driving: true, offset: [30, 0] }])).toEqual([[30, 0], [5, 0], [-5, 0]]);
    expect(dimFitPoints(ents, [{ id: "d", type: "angle", refs: [{ e: "e1", k: "self" }, { e: "e2", k: "self" }], value: 90, driving: true, offset: [8, 8] }])).toHaveLength(3);
    expect(dimFitPoints(ents, [{ id: "d", type: "length", refs: [{ e: "e99", k: "self" }], value: 1, driving: true }])).toEqual([]);
    expect(dimFitPoints(ents, undefined)).toEqual([]);
  });
});
