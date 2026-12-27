/** Vlna 27, VS27-03: odlehčené zobrazení mění jen to, co je vidět – ne sestavu. */
import { expect, it } from "vitest";
import { flattenLeaves, makeSubassembly } from "../asm-flatten";
import { emptyAssembly, partComponent } from "../assembly";
import { emptyDoc, type CadDoc } from "../types";
import { lightLeaves } from "./light-view";

const part = (name: string, group?: string) => partComponent({ ...emptyDoc(name), features: [{ id: "b", name: "K", type: "box", size: [1, 1, 1], position: [0, 0, 0], centered: true, mode: "new" }] } as CadDoc, { position: [0, 0, 0], rotation: [0, 0, 0] }, group ? { group } : {});

it("skryje normálie podle skupiny i názvu, i uvnitř podsestavy; jen vybraná podsestava; cizí sestavy se netýká", () => {
  const d0 = { ...emptyAssembly("A"), components: [part("Deska"), part("Šroub M8x20"), part("Vodicí díl", "Normálie"), part("Ložisko 6204"), part("Sroub_M6_B0")] };
  const d = makeSubassembly(d0, [d0.components[0].id, d0.components[4].id]);
  const l = flattenLeaves(d);
  const seen = (v: { std: boolean; focus: string | null; doc?: string }) => lightLeaves(l, { doc: "a", ...v }, "a").filter((x) => !x.hidden).map((x) => x.comp.name).sort();
  expect(seen({ std: true, focus: null })).toEqual(["Deska", "Ložisko 6204"]);
  const sub = d.components!.find((c) => c.source.kind === "asm")!.id;
  expect(seen({ std: false, focus: sub })).toEqual(["Deska", "Sroub_M6_B0"]);
  expect(seen({ std: true, focus: sub })).toEqual(["Deska"]);
  expect(seen({ std: false, focus: "smazaná" })).toHaveLength(5);
  expect(lightLeaves(l, { doc: "b", std: true, focus: sub }, "a")).toBe(l);
  expect(l.every((x) => !x.hidden)).toBe(true); // dokument beze změny
});
