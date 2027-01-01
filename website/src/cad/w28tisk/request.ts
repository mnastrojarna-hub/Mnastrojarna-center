/** Vlna 28, 3T28-01 – společná cesta příkazu `tisk` a okna: jemná síť a fakta o dílu z jádra, stěny a díry z kontroly vyrobitelnosti. */
import type { KernelApi } from "../engine/kernel";
import { tr } from "../i18n";
import type { CadDoc } from "../types";
import { watched } from "../w28hlaseni/quiet";
import { runApart } from "../w28tunel/request";
import { checkDfm } from "../w26vyroba/dfm-check";
import { findingText, whyText } from "../w26vyroba/dfm-text";
import { limitsOf } from "../w26vyroba/dfm-types";
import type { PrintIn } from "./job";
import { PrintError, setupOf, type PrintCmd } from "./parse";
import type { PrintReq, PrintView } from "./view";

/** co se z dílu změří jednou; změna nastavení tisku už jádro nepotřebuje */
export type PrintPart = Omit<PrintIn, "cmd" | "small" | "unsure"> & { doc: CadDoc; facts: Awaited<ReturnType<KernelApi["dfm"]>> };
export async function printPart(k: Pick<KernelApi, "build" | "dfm">, doc: CadDoc): Promise<PrintPart> {
  const b = await k.build(doc, "fine");
  if (!b.mesh?.triangles.length || !b.metrics) throw new PrintError(tr("díl nemá žádné těleso"));
  const facts = await k.dfm(doc);
  const m = b.metrics;
  return {
    doc, facts, name: doc.name, vertices: b.mesh.vertices, triangles: b.mesh.triangles, groups: b.mesh.faceGroups, volume: m.volumeFailed ? 0 : m.volume, box: m.bbox, solids: m.solids ?? 1,
    holes: facts.holes.map((h) => ({ axis: h.axis, from: h.from, to: h.to, radius: h.radius, faces: h.faces, span: h.span })), cavities: facts.cavity.length,
  };
}
export function printIn(p: PrintPart, cmd: PrintCmd): PrintIn {
  const { doc, facts, ...part } = p;
  const s = setupOf(cmd);
  const rep = checkDfm(doc, facts, "print", limitsOf({ printWall: s.wall, printHole: s.hole }));
  const mine = rep.findings.filter((f) => f.check === "print.wall" || f.check === "print.hole");
  const why = rep.checks.filter((c) => c.id === "print.wall" || c.id === "print.hole").flatMap((c) => c.why ?? []);
  return {
    ...part, cmd, unsure: [...new Set(why.map(whyText).filter(Boolean))],
    small: mine.map((f) => {
      const t = findingText(f, rep);
      return { k: f.check === "print.wall" ? "wall" : "hole", text: `${f.count > 1 ? `${f.count}× ` : ""}${t.what} – ${t.why}; ${t.fix}`, faces: f.faces, at: f.at };
    }),
  };
}
/** výpočet v pracovním vlákně, ať okno zůstane hbité i u velkého dílu */
export const askPrint = (q: PrintReq, signal: AbortSignal): Promise<PrintView> =>
  runApart(q, "print", () => watched(new Worker(new URL("./print.worker.ts", import.meta.url), { type: "module" }), "print"), async () => (await import("./view")).viewPrint(q), { signal });
