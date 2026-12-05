/**
 * Vlna 24, stopa e – volby Nastavení skutečně řídí chování (ne jen uloženou hodnotu) a rozpracovaný příkaz se
 * nepotvrdí sám (A7 / QA2-09 / B47 / B55 / B46 / B48 / B45 / B50 / B53 / B49 / SETV-010 / E8).
 */
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, cleanGridStep, deleteAllowed, fmtResultText, gridDrawStep, importSettings, exportSettings, keyCombo, newPartDoc, saveSettings, shortcutMatch, sketchGridStep, sketchShortcutAction, withDefaultShortcuts } from "./settings";
import { histWithoutPending, isNewPending, offeredExtrude, withoutPending } from "./pending-edit";
import { newSheet, newSheetOptions } from "./drawing-agent";
import { wheelZoomFactor } from "./soft-cam";
import { withMeshQuality } from "./mesh-budget";
import { savedText } from "./save-text";
import { emptyDoc, type CadDoc, type Feature } from "./types";

const rect: Feature = {
  id: "sk1",
  name: "Skica1",
  type: "sketch",
  plane: "XY",
  entities: [{ id: "l1", type: "line", a: [0, 0], b: [30, 0] }],
} as unknown as Feature;
const docWithSketch = (): CadDoc => ({ ...emptyDoc("Díl"), features: [rect] });
const key = (k: string, mods: Partial<KeyboardEvent> = {}) => ({ key: k, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...mods }) as KeyboardEvent;

afterEach(() => saveSettings({ ...DEFAULT_SETTINGS, shortcuts: withDefaultShortcuts() }));

describe("B47 / A7 – nabídnuté vysunutí po skice", () => {
  it("volba autoExtrude rozhoduje, zda se po dokončení skici vysunutí nabídne", () => {
    expect(offeredExtrude(docWithSketch(), "sk1", true)?.type).toBe("extrude");
    expect(offeredExtrude(docWithSketch(), "sk1", false)).toBeNull();
  });
  it("rozpracované nové vysunutí se při přechodu na jiný příkaz zahodí (i z historie), existující prvek ne", () => {
    const base = docWithSketch();
    const ex = offeredExtrude(base, "sk1", true)!;
    const withEx: CadDoc = { ...base, features: [...base.features, ex] };
    expect(isNewPending(base, ex.id)).toBe(true);
    expect(isNewPending(withEx, ex.id)).toBe(false); // úprava existujícího prvku se nezahazuje
    // další příkaz (Rotovat) přidaný nad dokumentem s rozpracovaným vysunutím
    const rev = { id: "rv1", name: "Rotace1", type: "revolve", sketchId: "sk1" } as unknown as Feature;
    const present: CadDoc = { ...withEx, features: [...withEx.features, rev] };
    const h = histWithoutPending({ past: [base, withEx], present, future: [] }, ex.id);
    expect(h.present.features.map((f) => f.id)).toEqual(["sk1", "rv1"]);
    expect(h.past).toEqual([base]); // Zpět vede rovnou do stavu před nabídnutým vysunutím
  });
  it("prvek, na který už jiný odkazuje, se nezahodí", () => {
    const base = docWithSketch();
    const ex = offeredExtrude(base, "sk1", true)!;
    const pat = { id: "p1", name: "Pole1", type: "pattern", featureId: ex.id } as unknown as Feature;
    const d: CadDoc = { ...base, features: [...base.features, ex, pat] };
    expect(withoutPending(d, ex.id)).toBe(d);
  });
});

describe("B55 – předvolby výkresu na nový list", () => {
  it("autor, formát, promítání a nepředepsané tolerance z Nastavení jdou do nového listu", () => {
    const before = newSheet(docWithSketch());
    expect((before.options as { projection: string }).projection).toBe("E");
    expect(before.meta?.author ?? "").toBe("");
    // R9a (vlna 24): výchozí hlavička firmy – obecné tolerance, drsnost, hrany
    expect(before.meta).toMatchObject({ tolerance: "ISO 2768-mK", roughness: "Ra 3,2", edges: "ISO 13715 -0,3" });
    saveSettings({ ...DEFAULT_SETTINGS, author: "J. Novák", sheet: "A2", projection: "A", tolerance: "ISO 2768-fH", shortcuts: withDefaultShortcuts() });
    const s = newSheet(docWithSketch());
    expect(s.options).toMatchObject({ sheet: "A2", projection: "A" });
    expect(s.meta).toMatchObject({ author: "J. Novák", tolerance: "ISO 2768-fH" });
    expect(newSheetOptions()).toMatchObject({ sheet: "A2", projection: "A", dimensions: "smart" });
  });
  it("R9a (vlna 24): výchozí nastavení předepisuje obecné tolerance, drsnost a hrany (hlavička dílu je povinná)", () => {
    expect([DEFAULT_SETTINGS.tolerance, DEFAULT_SETTINGS.roughness, DEFAULT_SETTINGS.edges]).toEqual(["ISO 2768-mK", "Ra 3,2", "ISO 13715 -0,3"]);
  });
});

describe("B46 / B48 – výchozí materiál a potvrzení mazání", () => {
  it("nový díl má výchozí materiál z Nastavení", () => {
    expect(newPartDoc("A").material).toBe("ocel");
    saveSettings({ ...DEFAULT_SETTINGS, defaultMaterial: "hlinik", shortcuts: withDefaultShortcuts() });
    expect(newPartDoc("B").material).toBe("hlinik");
  });
  it("se zapnutým potvrzováním rozhodne dotaz, s vypnutým se maže bez dotazu", async () => {
    let asked = 0;
    const no = async () => (asked++, false);
    expect(await deleteAllowed(no, "Smazat?", { confirmDelete: true })).toBe(false);
    expect(asked).toBe(1);
    expect(await deleteAllowed(no, "Smazat?", { confirmDelete: false })).toBe(true);
    expect(asked).toBe(1);
  });
});

describe("B50 – krok mřížky skici", () => {
  it("pevný krok přebije automatický, záporný / neplatný = automaticky", () => {
    expect(sketchGridStep(5, 2)).toBe(5);
    expect(sketchGridStep(0, 2)).toBe(2);
    expect(sketchGridStep(-5, 2)).toBe(2);
    expect(cleanGridStep(-5)).toBe(0);
    expect(cleanGridStep(Number.NaN)).toBe(0);
    expect(importSettings(exportSettings({ ...DEFAULT_SETTINGS, gridStep: -5 })).gridStep).toBe(0);
  });
  it("kreslené čáry se při oddálení zředí, krok přichytávání zůstává", () => {
    expect(gridDrawStep(5, 10)).toBe(5);
    expect(gridDrawStep(5, 0.1) * 0.1).toBeGreaterThanOrEqual(6);
  });
});

describe("B53 – zkratky se Shift a Ctrl", () => {
  it("Shift se zaznamená, Ctrl+Shift+B se neuloží jako Ctrl+B", () => {
    expect(keyCombo(key("B", { shiftKey: true }))).toBe("Shift+B");
    expect(keyCombo(key("B", { shiftKey: true, ctrlKey: true }))).toBe("Ctrl+Shift+B");
    expect(keyCombo(key("?", { shiftKey: true }))).toBe("?");
  });
  it("přesná shoda; samotný Shift+písmeno platí i pro zkratku bez Shiftu, Ctrl+Shift+B ne pro Ctrl+B", () => {
    expect(shortcutMatch("Ctrl+Shift+B", "CTRL+SHIFT+B")).toBe(true);
    expect(shortcutMatch("Ctrl+B", "CTRL+SHIFT+B")).toBe(false);
    expect(shortcutMatch("B", "SHIFT+B")).toBe(true);
    expect(shortcutMatch("B", "SHIFT+B", false)).toBe(false);
    expect(sketchShortcutAction({ ...withDefaultShortcuts(), "sketch.rect": "Shift+L" }, "Shift+L")).toBe("sketch.rect");
  });
});

describe("B45 – jednotky a desetinná místa ve výsledcích měření", () => {
  it("desetinná místa délky a úhlu podle Nastavení", () => {
    expect(fmtResultText("51,429°", { units: "mm", decimals: 2, angleDecimals: 1 })).toBe("51,4°");
    expect(fmtResultText("51,429°", { units: "mm", decimals: 2, angleDecimals: 2 })).toBe("51,43°");
    expect(fmtResultText("Ø 12,346 mm", { units: "mm", decimals: 1, angleDecimals: 1 })).toBe("Ø 12,3 mm");
  });
  it("palce: délky, plochy a objemy se převedou, souřadnice bez jednotky zůstanou", () => {
    expect(fmtResultText("25,4 mm", { units: "inch", decimals: 3, angleDecimals: 1 })).toBe("1 in");
    expect(fmtResultText("645,16 mm²", { units: "inch", decimals: 2, angleDecimals: 1 })).toBe("1 in²");
    expect(fmtResultText("12,7 / 25,4 mm", { units: "inch", decimals: 2, angleDecimals: 1 })).toBe("0,5 / 1 in");
    expect(fmtResultText("1 ; 2 ; 3", { units: "inch", decimals: 2, angleDecimals: 1 })).toBe("1 ; 2 ; 3");
  });
});

describe("B49 / SETV-010 / E8", () => {
  it("obrácené kolečko obrátí směr přiblížení", () => {
    expect(wheelZoomFactor(-100)).toBeGreaterThan(1);
    expect(wheelZoomFactor(-100, true)).toBeLessThan(1);
  });
  it("kvalita sítě mění parametry sítě, normální je beze změny", () => {
    const mp = { tolerance: 0.1, angular: 0.2 };
    expect(withMeshQuality(mp, "normal")).toBe(mp);
    expect(withMeshQuality(mp, "fine")).toEqual({ tolerance: 0.025, angular: 0.1 });
    expect(withMeshQuality(mp, "draft").angular).toBeGreaterThan(mp.angular);
  });
  it("„uloženo“ jen při zápisu aplikací, jinak předáno ke stažení", () => {
    expect(savedText("PDF", { name: "a.pdf", handle: {} as FileSystemFileHandle })).toBe("PDF uloženo: a.pdf");
    expect(savedText("PDF", { name: "a.pdf", handle: null })).toContain("předáno prohlížeči ke stažení");
  });
});
