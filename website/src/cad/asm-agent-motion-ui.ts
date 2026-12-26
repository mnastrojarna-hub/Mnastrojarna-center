/**
 * Provedení `pohyb panel …`, `pohyb zavřít`, `pohyb graf …`, `pohyb export zrušit`, `pohyb přejít kolize [N] | minimum`
 * (rozbor cad/agent-motion-ui.ts; vlna 24, kolo 4 – AS-458, AS-470 až AS-472, AS-498, AS-526).
 *
 * Text (hodnoty grafu, mezipoloha s polohami komponent) je stejný v aplikaci i v CLI; panel aplikace dostane pokyn
 * (`MotionSignal`) a udělá totéž co tlačítko. Bez aplikace pokyn ohlásí engine ℹ ui.no-view (engine/ops/asm.ts).
 */
import { fmt } from "./agent-asm";
import type { MotionGraphKey, MotionUiCmd } from "./agent-motion-ui";
import { tr } from "./i18n";
import type { MotionResult } from "./motion";
import { clearanceOf, clearancePoints, type ClearancePoint } from "./motion-clearance";
import { dynCharts, isDyn } from "./motion-dynamic-report";
import { kinCharts } from "./w25shdx17/kin-graph";
import { betweenHits, betweenLabel, bestMinPair, clashMid, jumpStep, minMid } from "./motion-goto";
import type { CadDoc, Placement } from "./types";
import { runDiagram } from "./w26pohyb/motion-diagram";

/** pokyn panelu studie (rozšíření MotionSignal v asm-agent-kin.ts) */
export type MotionUiSignal = {
  panel?: "dock" | "float" | "collapse" | "expand" | "close";
  graph?: MotionGraphKey;
  cancelExport?: true;
  /** N22-11: hotový diagram kanálů (SVG) – aplikace ho stáhne, CLI zapíše soubor */
  diagram?: string;
  goto?: { what: "clash" | "min"; n: number };
};

const MAX_VALUES = 60;
const pt = (p: Placement) => `[${p.position.map((v) => fmt(v, 4)).join("; ")}]${p.rotation.some((x) => Math.abs(x) > 1e-9) ? ` ∠[${p.rotation.map((v) => fmt(v, 4)).join("; ")}]` : ""}`;
const graphWord = (k: MotionGraphKey): string => ({ pos: tr("poloha"), vel: tr("rychlost"), acc: tr("zrychlení"), force: tr("síla"), clearance: tr("vůle") })[k];

/** řady grafu studie: dynamika (poloha těžiště, rychlost, zrychlení, síly pružin) a sledovaná vůle */
function graphs(res: MotionResult, doc: CadDoc): { key: MotionGraphKey; label: string; unit: string; t: number[]; series: { name: string; values: (number | null)[]; pts?: ClearancePoint[] }[] }[] {
  // kolo 17 (S17-13): kinematika má graf polohy komponent (w25shdx17/kin-graph.ts)
  const out: ReturnType<typeof graphs> = (isDyn(res) ? dynCharts(res, doc) : kinCharts(res, doc)).map((c) => ({ key: c.key, label: c.label, unit: c.unit, t: c.t, series: c.series.map((s) => ({ name: s.name, values: s.values })) }));
  const c = clearanceOf(res).clearance;
  const name = (id: string) => doc.components?.find((x) => x.id === id)?.name ?? id;
  const pairs = (c?.pairs ?? []).filter((p) => p.series.some((v) => v !== null && v !== undefined));
  if (pairs.length) out.push({ key: "clearance", label: tr("Vůle"), unit: "mm", t: res.steps.map((s) => s.t), series: pairs.map((p) => ({ name: `„${name(p.a)}“ × „${name(p.b)}“`, values: res.steps.map((_, k) => p.series[k] ?? null), pts: clearancePoints(p, res.steps) })) });
  return out;
}

export function motionUiCmd(d: CadDoc, cmd: MotionUiCmd, res: MotionResult | null, log: string[]): MotionUiSignal & { open?: boolean } {
  switch (cmd.op) {
    case "panel": {
      const text: Record<typeof cmd.act, string> = {
        dock: tr("▸ panel studie: ukotvit vpravo vedle 3D okna (na okně užším než 768 px zůstává plovoucí)"),
        float: tr("▸ panel studie: plovoucí nad modelem"),
        collapse: tr("▸ panel studie: sbalit na lištu přehrávání (pohyb panel rozbalit = zpět)"),
        expand: tr("▸ panel studie: rozbalit z lišty"),
        close: tr("▸ pohybová studie: zavřít panel i lištu (studie v dokumentu zůstává – pohyb přehrát ji znovu otevře)"),
      };
      log.push(text[cmd.act]);
      return cmd.act === "close" ? { panel: "close" } : { open: true, panel: cmd.act };
    }
    case "diagram": {
      const svg = runDiagram(res!, d, cmd, log);
      return svg ? { open: true, diagram: svg } : {};
    }
    case "exportCancel":
      log.push(tr("▸ export snímků / videa: zrušit (běžící export skončí hláškou „Export zrušen.“; když žádný neběží, nic se nestane)"));
      return { cancelExport: true };
    case "graph": {
      const list = graphs(res!, d);
      if (!cmd.key) {
        if (!list.length) throw new Error(tr("studie nemá graf veličiny – nic se v ní nepohybuje; grafy má poloha komponent (kinematika i dynamika), dynamická studie (pohyb dynamika: rychlost, zrychlení, síla pružin) a sledovaná vůle (pohyb vůle \"A\" \"B\")"));
        log.push(tr("Grafy studie: {0}", list.map((g) => `${graphWord(g.key)} (${g.label}, ${g.unit})`).join(" · ")), tr("zápis: pohyb graf {0}", graphWord(list[0].key)));
        return {};
      }
      const g = list.find((x) => x.key === cmd.key);
      if (!g) {
        const why = cmd.key === "clearance" ? tr("studie nesleduje vůli – pohyb vůle \"A\" \"B\" [min X]") : tr("graf „{0}“ má jen dynamická studie (pohyb dynamika)", graphWord(cmd.key));
        throw new Error(`${why}${list.length ? tr(" – grafy této studie: {0}", list.map((x) => graphWord(x.key)).join(", ")) : ""}`);
      }
      const count = Math.max(g.t.length, ...g.series.map((s) => s.pts?.length ?? 0));
      log.push(tr("Graf „{0}“ [{1}] – {2} hodnot, t {3}–{4} s:", g.label, g.unit, count, fmt(g.t[0] ?? 0, 3), fmt(g.t[g.t.length - 1] ?? 0, 3)));
      for (const s of g.series) {
        // REG4-3-2: vůle má body kroků i zjemněné minimum mezi kroky (stejné body kreslí graf v panelu)
        const ok: { v: number; t: number; pos: number; between?: [number, number] }[] = s.pts ?? s.values.map((v, k) => ({ v, t: g.t[k], pos: k })).filter((x): x is { v: number; t: number; pos: number } => x.v !== null && Number.isFinite(x.v));
        if (!ok.length) {
          log.push(tr("  {0}: bez hodnot", s.name));
          continue;
        }
        const lo = ok.reduce((a, b) => (b.v < a.v ? b : a));
        const hi = ok.reduce((a, b) => (b.v > a.v ? b : a));
        log.push(tr("  {0}: min {1} (t = {2} s) · max {3} (t = {4} s) · začátek {5} · konec {6}", s.name, fmt(lo.v, 4), fmt(lo.t, 3), fmt(hi.v, 4), fmt(hi.t, 3), fmt(ok[0].v, 4), fmt(ok[ok.length - 1].v, 4)));
        const mids = s.pts?.filter((x) => x.between) ?? [];
        const vals = s.pts
          ? s.pts.slice(0, MAX_VALUES).map((x) => (x.between ? tr("{0} (t = {1} s, zjemněno mezi kroky {2} a {3})", fmt(x.v, 4), fmt(x.t, 3), x.between[0], x.between[1]) : fmt(x.v, 4)))
          : s.values.slice(0, MAX_VALUES).map((v) => (v === null || !Number.isFinite(v) ? "–" : fmt(v, 4)));
        const total = s.pts?.length ?? s.values.length;
        log.push(`    ${vals.join("; ")}${total > MAX_VALUES ? tr(" … (celá řada: pohyb export csv)") : ""}`);
        if (mids.length && mids.every((x) => x.v < Math.min(...ok.filter((y) => !y.between).map((y) => y.v))))
          log.push(tr("    minimum leží mezi kroky – v hodnotách kroků není; graf v panelu ho ukazuje jako bod navíc (pohyb přejít minimum)"));
      }
      return { open: true, graph: g.key };
    }
    case "goto": {
      if (cmd.what === "clash") {
        const hits = betweenHits(res);
        if (!hits.length) throw new Error(tr("studie nemá kolizi mezi kroky – kolize v krocích ukáže pohyb krok N; kontrolu kolizí zapne pohyb kolize"));
        const h = hits[cmd.n - 1];
        if (!h) throw new Error(tr("kolizí mezi kroky je {0} – pohyb přejít kolize 1…{0}", hits.length));
        const mid = clashMid(h);
        log.push(`${tr("Kolize {0}/{1}", cmd.n, hits.length)}: ${betweenLabel(h, d)} · t = ${fmt(h.t, 4)} s${h.motors.length ? tr(", motory {0}", h.motors.map((v) => fmt(v, 4)).join("; ")) : ""}`);
        if (mid) {
          log.push(tr("Mezipoloha (posuvník na kroku {0}):", mid.k));
          for (const c of d.components ?? []) if (mid.place[c.id]) log.push(` ${c.name}${c.alias ? ` [${c.alias}]` : ""} ${pt(mid.place[c.id])}`);
        } else log.push(tr("ℹ poloha kolize mezi kroky není dohledána – zobrazí se krok {0}", h.k0));
        return { open: true, goto: { what: "clash", n: cmd.n } };
      }
      const p = bestMinPair(res);
      if (!p) throw new Error(tr("studie nesleduje vůli – pohyb vůle \"A\" \"B\" [min X]"));
      const m = p.min;
      const mid = minMid(m);
      const name = (id: string) => d.components?.find((x) => x.id === id)?.name ?? id;
      log.push(mid ? tr("Minimum vůle „{0}“ × „{1}“: {2} mm mezi kroky {3} a {4} (t = {5} s)", name(p.a), name(p.b), fmt(m.d, 4), m.between![0], m.between![1], fmt(m.t, 4)) : tr("Minimum vůle „{0}“ × „{1}“: {2} mm v kroku {3}", name(p.a), name(p.b), fmt(m.d, 4), jumpStep(m)));
      if (mid) {
        log.push(tr("Mezipoloha (posuvník na kroku {0}):", mid.k));
        for (const c of d.components ?? []) if (mid.place[c.id]) log.push(` ${c.name}${c.alias ? ` [${c.alias}]` : ""} ${pt(mid.place[c.id])}`);
      }
      return { open: true, goto: { what: "min", n: 1 } };
    }
  }
}

/** popis pokynu pro ℹ ui.no-view bez aplikace */
export function motionUiLabel(s: MotionUiSignal): string | null {
  if (s.panel) return tr("panel pohybové studie");
  if (s.graph) return tr("graf v panelu studie");
  if (s.cancelExport) return tr("zrušení exportu v panelu studie (v CLI se export zruší zrušením běhu)");
  if (s.goto) return tr("zobrazení mezipolohy ve 3D okně");
  return null;
}
