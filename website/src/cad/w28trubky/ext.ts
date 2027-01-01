/** TR28 – prvek Ohýbaná trubka: zadání čte spec.ts, těleso staví solid.ts (přesné válce, hranoly a prstence, žádná aproximace). */
import { fmt } from "../agent-asm";
import { applyMode } from "../build";
import { registerExt, setExtTool } from "../ext/registry";
import { noteFeatureInfo } from "../feature-notes";
import { tr } from "../i18n";
import type { BoolMode } from "../types";
import { pathHint } from "./path";
import { BENT, END_NUMS, ENDS, endKey, endLabel, holesHint, SECTIONS, sectionLabel, tubeSpec } from "./spec";
import type { ExtParam } from "../ext/registry";

export { BENT };
const NUM = {
  Ang: () => tr("úhel řezu od kolmice"), Rot: () => tr("natočení kolem osy"), D: () => tr("průměr (hlavní trubka, rozšíření, lem)"), Ax: () => tr("úhel mezi osami"), Off: () => tr("posun mimo osu"), Gap: () => tr("mezera pro svar"), Len: () => tr("délka tvarování"), Tr: () => tr("délka náběhu"), T: () => tr("tloušťka / výška"),
};
const end = (s: "a" | "b"): ExtParam[] => {
  const side = s === "a" ? tr("Začátek") : tr("Konec");
  return [
    { key: `${s}End`, label: side, kind: "enum", options: ENDS.map((e) => ({ v: e, l: endLabel(e) })) },
    ...END_NUMS.map((k): ExtParam => ({ key: endKey(s, k), label: `${side} – ${NUM[k]()}`, kind: "number" })),
  ];
};

registerExt({
  ext: BENT,
  label: tr("Ohýbaná trubka"),
  icon: "tube-bent",
  tone: "create",
  tab: "create",
  group: "Primitiva",
  toolBody: true,
  hint: tr("trubka nebo plná tyč s ohyby podle bodů ve 3D a poloměru ohybu – výfuk, potrubí, zábradlí, rám"),
  make: (doc) => ({ shape: "round", outer: 30, inner: 26, radius: 90, path: "0 0 0; 0 0 200; 200 0 200", mode: doc.features.some((f) => f.type !== "sketch") ? "add" : "new" }),
  params: [
    { key: "shape", label: tr("Průřez"), kind: "enum", options: SECTIONS.map((s) => ({ v: s, l: sectionLabel(s) })) },
    { key: "outer", label: tr("Vnější průměr"), kind: "number", min: 0.01 },
    { key: "inner", label: tr("Vnitřní průměr"), kind: "number", min: 0, hint: tr("0 = plná tyč") },
    { key: "w", label: tr("Šířka průřezu"), kind: "number", min: 0.01, hint: tr("podél osy prvního ohybu") },
    { key: "h", label: tr("Výška průřezu"), kind: "number", min: 0.01, hint: tr("v rovině prvního ohybu") },
    { key: "t", label: tr("Stěna"), kind: "number", min: 0, hint: tr("0 = plná tyč") },
    { key: "rc", label: tr("Poloměr rohu"), kind: "number", min: 0 },
    { key: "sectionId", label: tr("Průřez ze skici"), kind: "sketch", optional: true },
    { key: "roll", label: tr("Natočení průřezu"), kind: "number", unit: "°" },
    { key: "radius", label: tr("Poloměr ohybu"), kind: "number", min: 0.01, hint: tr("na ose trubky; platí pro ohyby bez vlastního poloměru") },
    { key: "path", label: tr("Body dráhy"), kind: "text", hint: pathHint() },
    { key: "pathId", label: tr("Dráha ze skici"), kind: "sketch", optional: true },
    ...end("a"),
    ...end("b"),
    { key: "holes", label: tr("Díry"), kind: "text", hint: holesHint() },
    { key: "clamp", label: tr("Délka čelisti"), kind: "number", min: 0, hint: tr("0 = počítá se se dvěma průměry") },
    { key: "allowA", label: tr("Přídavek na začátku"), kind: "number", min: 0, hint: tr("na upnutí, po ohnutí se odřízne") },
    { key: "allowB", label: tr("Přídavek na konci"), kind: "number", min: 0, hint: tr("na upnutí, po ohnutí se odřízne") },
    { key: "stretch", label: tr("Prodloužení oblouků"), kind: "number", unit: "%", min: 0, max: 20, hint: tr("ze zkoušky; 0 = délka osy se nemění") },
    { key: "sbTest", label: tr("Zkouška odpružení"), kind: "text", hint: tr("nastavený a naměřený úhel: 90 87; 45 43") },
    { key: "minRD", label: tr("Nejmenší poloměr / průměr"), kind: "number", min: 0.5 },
    { key: "tMin", label: tr("Nejmenší stěna po ohnutí"), kind: "number", min: 0, hint: tr("0 = nehlídat") },
    { key: "ovMax", label: tr("Dovolená ovalita"), kind: "number", unit: "%", min: 0 },
    { key: "ovTest", label: tr("Naměřená ovalita"), kind: "number", unit: "%", min: 0, hint: tr("(největší − nejmenší průměr) / průměr") },
    { key: "stock", label: tr("Délka tyče"), kind: "number", min: 0, hint: tr("0 = nehlídat") },
    { key: "floor", label: tr("Osa ohýbačky nad podlahou"), kind: "number", min: 0, hint: tr("0 = nehlídat") },
    { key: "bed", label: tr("Poloviční šířka stroje za hlavou"), kind: "number", min: 0, hint: tr("0 = nehlídat") },
    { key: "mode", label: tr("Operace"), kind: "mode" },
  ],
  build: async (d, ctx) => {
    const spec = tubeSpec(d, (id) => ctx.sketches.get(id) ?? [...ctx.sketches.values()].find((s) => s.name === id));
    const [{ tubeSolid }, { benderOf }] = await Promise.all([import("./solid"), import("./bender")]); // bender nese materiály – až při stavbě
    const tool = tubeSolid(spec);
    const b = benderOf(spec, ctx.doc);
    noteFeatureInfo(tr("rozvinutá délka {0} mm, ohybů {1}", fmt(b.part - b.grow), b.lra.rows.length), { length: b.part - b.grow, blank: b.blank, bends: b.lra.rows.length });
    const mode = (["new", "add", "cut", "intersect"].includes(String(d.mode)) ? d.mode : "add") as BoolMode;
    setExtTool(ctx, tool, mode === "new" ? "add" : mode);
    return applyMode(ctx.body, tool, mode);
  },
});
