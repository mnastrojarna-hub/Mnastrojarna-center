import { expect, it } from "vitest";
import { applyDraftText } from "../draft/agent";
import { emptyDraftDoc } from "../draft/doc";
import { isSheetLabel } from "./sheet-labels";

it("MG27-14: názvy pohledů a údaje listu jsou popisky, poznámky a údaje dílu ne", () => {
  for (const t of ["Nárys", "Půdorys", "Pohled zepředu", "Čelní pohled 1:5", "Zadní pohled (1:10)", "Rám A1 / půdorys", "3D pohled", "Top view", "Front view 1:2", "Draufsicht", "Ansicht von links", "AB-13", "CX02-014.B".replace(".B", ""), "27. 12. 2026", "Rev. B", "R02", "List 1/3"]) expect([t, isSheetLabel(t)]).toEqual([t, true]);
  for (const t of ["Kalit", "HRC60", "HRC-60", "ISO-2768", "S235JR", "Kalit HRC 58 / nárys", "Svařit po montáži / půdorys", "Pohled ukazuje stav po montáži", "Ra 3,2", "Odmastit", "Rozměry ověřit na místě"]) expect([t, isSheetLabel(t)]).toEqual([t, false]);
});

it("list se šesti pohledy, pozicemi a ručním razítkem vyjde do limitu; šestá poznámka ne", async () => {
  const text = (l: string[]) => l.map((s, i) => `text 0,${i * 10} 5 0 "${s}"`).join("\n");
  const labels = ["Nárys", "Půdorys", "Bokorys", "Řez A-A", "Detail B", "Čelní pohled 1:5", "1", "2", "3", "AB-01", "R02", "1:40", "Název", "Materiál"];
  const notes = ["Lakovat RAL", "Vůle dle montáže", "Hrany obrousit", "Kus levý", "Kus pravý"];
  const run = (l: string[]) => applyDraftText(emptyDraftDoc("L"), text(l));
  expect((await run([...labels, ...notes.slice(3)])).log.filter((x) => x.startsWith("✗"))).toEqual([]);
  const five = ["Kus levý", "Kus pravý", "Stojna vlevo", "Stojna vpravo", "Kryt boční"];
  expect((await run([...labels, ...five])).log.filter((x) => x.startsWith("✗"))).toEqual([]);
  const r = await run([...labels, ...five, "Kryt horní"]);
  expect(Object.values(r.logCode ?? {})).toEqual(["drawing.notes-limit"]);
});
