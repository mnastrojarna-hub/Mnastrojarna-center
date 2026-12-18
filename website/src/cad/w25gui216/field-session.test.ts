/**
 * Vlna 25 kolo 16 (stopa gui2, GUI16-07): relace pole razítka – jedna úprava pole = jeden krok Zpět, žádné prázdné kroky.
 * Historie je tu zjednodušená stejně jako v aplikaci: zápis s krokem = nový stav do `past`, zápis bez kroku = náhrada
 * `present`; beze změny se nic nezapíše.
 */
import { describe, expect, it } from "vitest";
import { FieldSession, isTextField } from "./field-session";

type S = Record<string, string>;
class Hist {
  past: S[] = [];
  present: S = {};
  write(patch: S, record: boolean) {
    const next = { ...this.present, ...patch };
    if (JSON.stringify(next) === JSON.stringify(this.present)) return;
    if (record) this.past.push(this.present);
    this.present = next;
  }
  undo() {
    if (this.past.length) this.present = this.past.pop()!;
  }
}

/** pole razítka tak, jak ho obsluhuje výkres: odložené zápisy listu během psaní, vlastnosti dokumentu při opuštění */
function editField(h: Hist, fs: FieldSession, key: string, chunks: string[], props = false) {
  fs.begin();
  let v = "";
  for (const c of chunks) {
    v += c;
    h.write({ [key]: v }, fs.record(true)); // odložené uložení listu (500 ms po změně, i po pauze v psaní)
  }
  const stepped = fs.end();
  if (props) h.write({ [`props.${key}`]: v }, !stepped); // dřív samostatný (na listu neviditelný) krok
}

describe("GUI16-07: Zpět v razítku", () => {
  it("tři pole (s pauzami v psaní) = tři kroky; každé Zpět vrátí právě jedno pole, žádný prázdný krok", () => {
    const h = new Hist();
    const fs = new FieldSession();
    editField(h, fs, "name", ["Deska ", "zkušební"]);
    editField(h, fs, "number", ["ZK-", "001"], true);
    editField(h, fs, "author", ["Tes", "ter"], true);
    expect(h.past).toHaveLength(3);
    h.undo();
    expect(h.present).toEqual({ name: "Deska zkušební", number: "ZK-001", "props.number": "ZK-001" });
    h.undo();
    expect(h.present).toEqual({ name: "Deska zkušební" });
    h.undo();
    expect(h.present).toEqual({});
  });

  it("opuštění pole beze změny ani zaměření bez psaní krok nepřidá", () => {
    const h = new Hist();
    const fs = new FieldSession();
    editField(h, fs, "name", ["A"]);
    fs.begin();
    expect(fs.end()).toBe(false);
    expect(h.past).toHaveLength(1);
  });

  it("bariéra (Zpět během psaní) relaci střihne: další psaní téhož pole je nový krok", () => {
    const fs = new FieldSession();
    fs.begin();
    expect(fs.record(true)).toBe(true);
    expect(fs.record(true)).toBe(false);
    fs.cut();
    expect(fs.record(true)).toBe(true);
    expect(fs.end()).toBe(true);
    // mimo relaci se rozhoduje beze změny (jiné úpravy listu dál krok za zápis)
    expect(fs.record(true)).toBe(true);
    expect(fs.record(false)).toBe(false);
  });

  it("isTextField: text a textarea ano, zaškrtávátko a výběr ne", () => {
    expect(isTextField({ tagName: "INPUT", type: "text" } as unknown as EventTarget)).toBe(true);
    expect(isTextField({ tagName: "TEXTAREA" } as unknown as EventTarget)).toBe(true);
    expect(isTextField({ tagName: "INPUT", type: "checkbox" } as unknown as EventTarget)).toBe(false);
    expect(isTextField({ tagName: "SELECT" } as unknown as EventTarget)).toBe(false);
    expect(isTextField(null)).toBe(false);
  });
});
