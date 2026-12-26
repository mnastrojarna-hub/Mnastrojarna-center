/**
 * Protokol 1 : 1 (vlna 24, R12 / R13, balík K2-4, C9 / C10): soupis předlohy proti kontrolnímu výkresu položku po položce –
 * SHODA / NESHODA / CHYBÍ / NEČITELNÉ V PŘEDLOZE. Čisté funkce nad hotovým listem (umístěné pohledy a značky) – bez jádra.
 *
 * Kóta je SHODA jen tehdy, když její hodnota pochází z modelu: kóta kontrolního výkresu svázaná s položkou (nebo ležící na
 * týchž bodech modelu) se dohledá v geometrii pohledu (`resolveDim`) a změří; ručně přepsaný text kóty (R13), kóta bez
 * geometrie i jiný počet kusů nejsou shoda. Tolerance je strukturovaný údaj kóty (pole `tolerance`), ne přípona.
 * Položky, které protokol sám vykáže (C10): parametr modelu sedí, ale kóta chybí; nemodelováno (bod kóty v modelu není);
 * nevyřešeno (předloha si odporuje, čitelnost jen pravděpodobná); ruční položka bez přiřazené kóty.
 */
import { frameCanon } from "../w25cli16/frame-text";
import { resolveDim, isRadialDim, type DimAnn, type PlacedView } from "../drawing";
import { dimValue } from "../drawing-marks";
import { undeterminedPoints } from "../drawing-dim-attach";
import { dimTextOverrides } from "../dim-complete";
import { dimTolDeviations, dimTolOf, fmtDimTol, type DimTol } from "../dim-tol";
import { tr } from "../i18n";
import type { DrawingAnnotation, Vec2 } from "../types";
import { kindName, readName, statusName, titleKeyName, type RefInventory, type RefItem, type RefProtocol, type RefProtocolClass, type RefProtocolRow, type RefProtocolStatus } from "./inventory";
import { annRef } from "../w25e/ann-ids"; // vlna 25 kolo 5: stálá id kót
import { sameLibraryMaterial } from "../w25int17/material-alias"; // integrace kola 17

export type ProtoBomRow = { pos: string; qty: number; name: string; material?: string };
export type ProtoCtx = {
  inv: RefInventory;
  /** kontrolní výkres: umístěné pohledy a značky listu (id) */
  control?: { views: PlacedView[]; anns: readonly DrawingAnnotation[] };
  /** značky ostatních listů dokumentu (výrobní výkres) – tolerance kóty na téže entitě */
  others?: readonly (readonly DrawingAnnotation[])[];
  /** údaje razítka (kontrolní výkres) */
  title: { name?: string; number?: string; material?: string; roughness?: string };
  /** texty výkresu: poznámky, razítko, úpravy, popisy ploch z modelu, texty listu */
  texts: readonly string[];
  massKg?: number;
  /** N20-11: hmotnost z předpokládané hustoty – porovná se, ale řádek nikdy není SHODA */
  massAssumedKg?: number;
  /** sestava: díly, kvůli nimž je hmotnost jen předpokládaná (w26vykres/asm-mass.ts) */
  massOpen?: string;
  /** kusovník sestavy (pozice, počet, název, materiál); díl = undefined */
  bom?: readonly ProtoBomRow[];
  kind?: "part" | "assembly" | "draft";
  /** otisky (print.ts) a čas – uloží se s protokolem */
  prints?: { model: string; inv: string; sheet: string };
  at?: string;
};

const EPS = 0.005 + 1e-9;
const fmt = (n: number) => String(Math.round(n * 1e4) / 1e4).replace(".", ",");
const F = (p: readonly [number, number]): Vec2 => [p[0], -p[1]];
const near = (a: Vec2, b: Vec2, t = 0.02) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= t;
/** text pro porovnání: bez diakritiky, malá písmena, × = x, desetinná tečka, bez mezer */
export const normText = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[×*]/g, "x")
    .replace(/[−–]/g, "-")
    .replace(/(\d),(\d)/g, "$1.$2")
    .replace(/[\s„“”"']+/g, "");
const num = (s: string | undefined) => {
  const v = parseFloat(String(s ?? "").replace(/^[^0-9+\-−]*/, "").replace("−", "-").replace(",", "."));
  return Number.isFinite(v) ? v : undefined;
};
const dimOf = (a: DrawingAnnotation | undefined): DimAnn | undefined => (a?.type === "dim" ? (a as DimAnn) : undefined);

/** kóta leží na místě položky (pohled modelu, body / kružnice v souřadnicích pohledu) */
export function onPlace(a: DrawingAnnotation, it: Pick<RefItem, "mview" | "pl">): boolean {
  const d = dimOf(a);
  if (!d || !it.pl || !it.mview || d.view !== it.mview) return false;
  if ("c" in it.pl) return isRadialDim(d) && near(d.c, F(it.pl.c)) && Math.abs(d.r - it.pl.r) <= 0.02;
  if (isRadialDim(d) || d.kind === "angle") return false;
  const p1 = F(it.pl.a);
  const p2 = F(it.pl.b);
  return (near(d.a, p1) && near(d.b, p2)) || (near(d.a, p2) && near(d.b, p1));
}

/** dvě kóty měří totéž (pohled, body / kružnice) – tolerance kóty výrobního výkresu na téže entitě */
function sameGeom(a: DimAnn, b: DimAnn): boolean {
  if (a.view !== b.view) return false;
  if (isRadialDim(a) || isRadialDim(b)) return isRadialDim(a) && isRadialDim(b) && near(a.c, b.c) && Math.abs(a.r - b.r) <= 0.02;
  if (a.kind === "angle" || b.kind === "angle") return false;
  return a.kind === b.kind && ((near(a.a, b.a) && near(a.b, b.b)) || (near(a.a, b.b) && near(a.b, b.a)));
}

/** shoda tolerancí: stejný zápis, nebo stejné mezní úchylky jiným zápisem (± × úchylky × uložení) */
function tolEq(a: DimTol, b: DimTol, nominal?: number): "same" | "equiv" | "diff" {
  if (a.kind === b.kind && JSON.stringify(a) === JSON.stringify(b)) return "same";
  if (nominal === undefined) return "diff";
  const x = dimTolDeviations(a, nominal);
  const y = dimTolDeviations(b, nominal);
  return x && y && Math.abs(x.upper - y.upper) < 1e-6 && Math.abs(x.lower - y.lower) < 1e-6 ? "equiv" : "diff";
}

/** počet kusů z předpony kóty („4× “) */
const annQty = (a: DimAnn) => Number(/^(\d+)\s*×/.exec(a.prefix ?? "")?.[1] ?? 1);

/** Protokol 1 : 1: každá položka soupisu se stavem. */
export function buildProtocol(c: ProtoCtx): RefProtocol {
  const items = c.inv.items;
  const anns = c.control?.anns ?? [];
  const views = c.control?.views ?? [];
  const byId = new Map(anns.map((a) => [a.id, a]));
  const used = new Set<string>();
  // kóta kontrolního výkresu položky: svázaná (`bind`), jinak ležící na bodech kóty předlohy v modelu
  const annOf = (it: RefItem): DimAnn | undefined => {
    const b = it.bind ? byId.get(it.bind) : undefined;
    if (b) return dimOf(b) ?? (b.type === "callout" ? (b as unknown as DimAnn) : undefined);
    return dimOf(anns.find((a) => !used.has(a.id) && onPlace(a, it)));
  };
  const dimAnn = new Map<string, DimAnn>();
  // kolo 4 (OPP2-7): jedna kóta kontrolního výkresu patří jedné položce – druhé přiřazení téže kóty je NESHODA
  const ownerOf = new Map<string, string>();
  const dup = new Map<string, { ann: string; owner: string }>();
  for (const it of items) {
    if (it.kind !== "dim" || it.read === "illegible") continue;
    const a = annOf(it);
    if (!a) continue;
    const prev = ownerOf.get(a.id);
    if (prev) {
      dup.set(it.id, { ann: a.id, owner: prev });
      continue;
    }
    ownerOf.set(a.id, it.id);
    dimAnn.set(it.id, a);
    used.add(a.id);
  }
  const texts = [...c.texts, ...anns.flatMap((a) => (a.type === "note" || a.type === "text" ? [a.text] : a.type === "callout" ? a.lines : a.type === "datum" ? [a.label] : []))].map(normText).filter(Boolean).map((t) => frameCanon(t, normText)); // kolo 16 CLI16-11: rám v jazyce výstupu
  const textHit = (v: string) => {
    const n = frameCanon(normText(v), normText);
    return !!n && texts.some((t) => t.includes(n));
  };

  const label = new Map(anns.map((a, i) => [a.id, annRef(anns, i)]));
  const rows: RefProtocolRow[] = items.map((it): RefProtocolRow => {
    const base = { id: it.id, kind: it.kind, value: it.value, read: it.read };
    const row = (status: RefProtocolStatus, o: { actual?: string; note?: string; ann?: string; cls?: RefProtocolClass } = {}): RefProtocolRow => {
      const note = [o.note, it.read === "likely" && status !== "illegible" ? tr("čitelnost předlohy jen pravděpodobná – ověřte") : "", it.edit ?? ""].filter(Boolean).join("; ");
      const cls = o.cls ?? (it.read === "likely" && status !== "match" ? "unresolved" : undefined);
      return { ...base, status, ...(o.actual !== undefined ? { actual: o.actual } : {}), ...(note ? { note } : {}), ...(o.ann ? { ann: label.get(o.ann) ?? o.ann, annId: o.ann } : {}), ...(cls ? { cls } : {}) };
    };
    if (it.read === "illegible") return row("illegible", { note: tr("nečitelné v předloze – vypsáno, nekontroluje se") });
    switch (it.kind) {
      case "dim": {
        const d = dup.get(it.id);
        if (d) return row("mismatch", { ann: d.ann, note: tr("kóta {0} už patří položce {1} – každá položka předlohy má vlastní kótu kontrolního výkresu", label.get(d.ann) ?? d.ann, d.owner) });
        // vlna 26 N20-02: závit se nekótuje geometrií – dokládá ho popis na výkresu („M8“ v „2× M8-6H skrz“)
        if ((it.shape === "thread" || it.shape === "chamfer") && it.src === "auto" && !dimAnn.get(it.id)) {
          const want = normText(it.value.replace(/^\d+\s*×\s*/, ""));
          const hit = texts.find((t) => t.includes(want) && !/^[\d.,]/.test(t.slice(t.indexOf(want) + want.length)));
          if (hit) return row("match", { actual: hit });
        }
        if (it.shape === "angle" && it.src === "auto" && !dimAnn.get(it.id)) {
          const a = anns.find((x) => !used.has(x.id) && dimOf(x)?.kind === "angle" && Math.abs(dimValue(views, dimOf(x)!) - (it.num ?? NaN)) <= 0.01);
          if (a) {
            used.add(a.id);
            return dimRow(it, dimOf(a), views, row);
          }
        }
        return dimRow(it, dimAnn.get(it.id), views, row);
      }
      case "tol": {
        if (!it.tol) {
          // tolerance tvaru a polohy (rámeček GD&T): značka listu se stejnou hodnotou (a základnou)
          const want = (it.value.match(/\d+(?:[.,]\d+)?/g) ?? []).map((x) => x.replace(",", "."));
          const letters = (it.value.match(/\b[A-Z]\b/g) ?? []).join("");
          const g = anns.find((a) => a.type === "gdt" && want.includes(String(num(a.value) ?? "")) && (!letters || (a.datum ?? "").replace(/[^A-Z]/g, "") === letters));
          return g ? row("match", { actual: g.type === "gdt" ? `${g.value}${g.datum ? ` ${g.datum}` : ""}` : "", ann: g.id }) : row("missing", { note: tr("značka tolerance tvaru / polohy na výkresu chybí") });
        }
        const owner = items.find((x) => x.id === it.of);
        const a = owner ? dimAnn.get(owner.id) : undefined;
        if (!a && owner?.unpaired) return row("unpaired", { note: tr("pohled předlohy {0} není spárovaný s modelem", owner.view ?? "?") });
        if (!a) return row("missing", { note: tr("kóta {0} na kontrolním výkresu chybí – tolerance nemá kde být", it.of ?? "?") });
        // tolerance kóty kontrolního výkresu, jinak téže kóty výrobního výkresu (stejná entita v témže pohledu)
        let t = a.type === "dim" ? dimTolOf(a) : null;
        let where = "";
        if (!t && a.type === "dim") {
          for (const list of c.others ?? []) {
            const o = list.find((x) => x.type === "dim" && sameGeom(x as DimAnn, a) && dimTolOf(x));
            if (o) {
              t = dimTolOf(o);
              where = tr(" (výrobní výkres {0})", o.id);
              break;
            }
          }
        }
        if (!t) return row("missing", { note: tr("kóta {0} nemá toleranci", it.of ?? "?"), ann: a.id });
        const actual = fmtDimTol(t.tol) + where;
        if (t.src !== "field") return row("mismatch", { actual, ann: a.id, note: tr("tolerance je jen v {0} kóty, ne strukturovaný údaj (R13) – zadejte ji jako toleranci kóty", t.src === "text" ? tr("přepsaném textu") : tr("příponě")) });
        const nominal = owner?.num;
        const eq = tolEq(it.tol, t.tol, owner?.shape === "dia" || owner?.shape === "len" || owner?.shape === "radius" ? nominal : undefined);
        if (eq === "diff") return row("mismatch", { actual, ann: a.id });
        return row("match", { actual, ann: a.id, ...(eq === "equiv" ? { note: tr("stejné mezní úchylky jiným zápisem") } : {}) });
      }
      case "rough": {
        const ras = anns.filter((a) => a.type === "roughness").map((a) => ({ a, v: num(a.type === "roughness" ? a.ra : "") }));
        const hit = ras.find((x) => x.v !== undefined && it.num !== undefined && Math.abs(x.v - it.num) < 1e-6);
        if (hit) return row("match", { actual: hit.a.type === "roughness" ? hit.a.ra : "", ann: hit.a.id });
        const gen = num(c.title.roughness);
        if (gen !== undefined && it.num !== undefined && Math.abs(gen - it.num) < 1e-6) return row("match", { actual: c.title.roughness, note: tr("obecná drsnost v razítku") });
        if (it.num !== undefined && textHit(it.value)) return row("match", { note: tr("v textu výkresu") });
        const have = [...ras.map((x) => x.a.type === "roughness" ? x.a.ra : ""), ...(c.title.roughness ? [c.title.roughness] : [])].filter(Boolean);
        return row("missing", { note: have.length ? tr("na výkresu jen: {0}", have.join(", ")) : tr("značka drsnosti na výkresu chybí") });
      }
      case "text":
      case "ref":
      case "treat":
        return textHit(it.value) ? row("match") : row("missing", { note: tr("text na výkresu chybí") });
      case "title": {
        const k = (it.key ?? "name") as "name" | "number" | "material";
        const have = c.title[k];
        if (!have?.trim()) return row("missing", { note: tr("pole razítka „{0}“ je prázdné", titleKeyName(k)) });
        if (normText(have).includes(normText(it.value))) return row("match", { actual: have });
        // integrace kola 17: týž materiál knihovny v jiném jazyce rozhraní (Ocel = Steel = Stahl) není NESHODA
        if (k === "material" && sameLibraryMaterial(have, it.value)) return row("match", { actual: have });
        return row("mismatch", { actual: have });
      }
      case "bom":
        return bomRow(it, c, row);
      case "mass": {
        if ((c.massKg === undefined || c.massOpen) && c.massAssumedKg !== undefined && it.num) {
          const d = (100 * (c.massAssumedKg - it.num)) / it.num;
          const nums = [fmt(Math.round(c.massAssumedKg * 1000) / 1000), fmt(it.num), `${d > 0 ? "+" : ""}${fmt(Math.round(d * 10) / 10)}`] as const;
          const note = c.massOpen
            ? tr("hmotnost sestavy je nepotvrzená ({3}): vypočteno {0} kg, předloha {1} kg, rozdíl {2} % – u dílů zadejte třídu materiálu", ...nums, c.massOpen)
            : tr("hustota je předpokládaná (material.density-assumed): vypočteno {0} kg, předloha {1} kg, rozdíl {2} % – zadejte třídu materiálu (materiál ocel / nerez / hliník …)", ...nums);
          return Math.abs(d) > 1 ? row("mismatch", { actual: `${fmt(Math.round(c.massAssumedKg * 1000) / 1000)} kg`, note }) : row("missing", { note });
        }
        if (c.massKg === undefined) return row("missing", { note: tr("hmotnost modelu není známa") });
        if (it.num === undefined) return row("missing");
        const dec = /[.,](\d+)/.exec(it.value)?.[1]?.length ?? 0;
        const tol = Math.max(0.5 * 10 ** -dec, 0.01 * it.num);
        const actual = `${fmt(Math.round(c.massKg * 1000) / 1000)} kg`;
        return Math.abs(c.massKg - it.num) <= tol + 1e-9 ? row("match", { actual }) : row("mismatch", { actual, note: tr("rozdíl {0} kg (tolerance {1} kg)", fmt(Math.round((c.massKg - it.num) * 1000) / 1000), fmt(tol)) });
      }
    }
    return row("missing");
  });
  const counts: RefProtocol["counts"] = { match: 0, mismatch: 0, missing: 0, illegible: 0 };
  for (const r of rows) counts[r.status] = (counts[r.status] ?? 0) + 1;
  return { at: c.at ?? new Date().toISOString().slice(0, 19).replace("T", " "), rows, counts, model: c.prints?.model ?? "", inv: c.prints?.inv ?? "", sheet: c.prints?.sheet ?? "" };
}

type RowFn = (status: RefProtocolStatus, o?: { actual?: string; note?: string; ann?: string; cls?: RefProtocolClass }) => RefProtocolRow;

/** kóta: hodnota z geometrie kóty kontrolního výkresu (R13), počet kusů, C10 třídy nevyřešených položek */
function dimRow(it: RefItem, a: DimAnn | undefined, views: PlacedView[], row: RowFn): RefProtocolRow {
  // vlna 26 N21-01: pohled předlohy bez protějšku v modelu – nelze tvrdit, že kóta chybí
  if (!a && it.unpaired) return row("unpaired", { note: tr("pohled předlohy {0} není spárovaný s modelem", it.view ?? "?") });
  if (!a) {
    if (it.meas !== undefined && it.num !== undefined) {
      if (Math.abs(it.meas - it.num) <= EPS) return row("missing", { actual: fmt(it.meas), cls: "param", note: tr("parametr modelu sedí ({0}), kóta na kontrolním výkresu chybí", fmt(it.meas)) });
      return row("mismatch", { actual: fmt(it.meas), note: tr("model {0} a kóta na kontrolním výkresu chybí", fmt(it.meas)) });
    }
    if (it.nomodel) return row("missing", { cls: "unmodeled", note: tr("nemodelováno – body kóty předlohy v modelu nejsou") });
    return row("missing", { cls: it.src === "manual" ? "unbound" : undefined, note: it.src === "manual" ? tr("kóta není přiřazena – předloha položka {0} kóta aN (v panelu: řádek a klik na kótu)", it.id) : tr("kóta na kontrolním výkresu chybí") });
  }
  // popis s odkazem (sražení, závit): první řádek popisu proti hodnotě položky
  if ((a as unknown as DrawingAnnotation).type === "callout") {
    const ca = a as unknown as Extract<DrawingAnnotation, { type: "callout" }>;
    const first = ca.lines[0] ?? "";
    return normText(first).includes(normText(it.value.replace(/^\d+×\s*/, ""))) ? row("match", { actual: first, ann: ca.id }) : row("mismatch", { actual: first, ann: ca.id });
  }
  if (dimTextOverrides(a)) return row("mismatch", { actual: a.text, ann: a.id, note: tr("přepsaný text kóty – hodnota nepochází z modelu (R13)") });
  const rs = resolveDim(views, a);
  if (rs.status !== "ok") return row("missing", { ann: a.id, note: rs.status === "noView" ? tr("pohled kóty {0} na listu není", a.id) : tr("kóta {0} už neleží na geometrii modelu (výkres stav)", a.id) });
  const g = rs.a;
  let v = dimValue(views, g);
  let shapeNote = "";
  if (isRadialDim(g)) {
    if (it.shape === "dia" && g.kind === "radius") {
      v *= 2;
      shapeNote = tr("na výkresu poloměr, v předloze průměr");
    } else if (it.shape === "radius" && g.kind === "diameter") {
      v /= 2;
      shapeNote = tr("na výkresu průměr, v předloze poloměr");
    }
  }
  const actual = `${isRadialDim(g) && annQty(g) > 1 ? `${annQty(g)}× ` : ""}${g.kind === "diameter" ? "Ø" : g.kind === "radius" ? "R" : ""}${fmt(Math.round(v * 1e4) / 1e4)}${g.kind === "angle" ? "°" : ""}`;
  // R13 (kolo 4, OPP2-6): bod kóty mimo geometrii / posuvný po hraně ve směru měření – hodnota nepochází z modelu
  const und = undeterminedPoints(views, g);
  if (und.length) return row("mismatch", { actual, ann: a.id, note: tr("kóta měří bod, který model neurčuje ({0}) – hodnota nepochází z modelu (R13); kótujte mezi vrcholy, středy nebo hranami kolmými ke směru kóty", und.map((x) => `[${fmt(Math.round(x.p[0] * 1000) / 1000)}; ${fmt(Math.round(-x.p[1] * 1000) / 1000)}] ${x.why === "free" ? tr("mimo geometrii") : tr("posuvný po hraně")}`).join(", ")) });
  if (it.num === undefined) return row("missing", { actual, ann: a.id, note: tr("hodnota položky není číslo") });
  const eps = g.kind === "angle" ? 0.01 : EPS;
  if (Math.abs(v - it.num) > eps) {
    return row("mismatch", { actual, ann: a.id, note: [tr("předloha {0}, model {1}", fmt(it.num), fmt(Math.round(v * 1e4) / 1e4)), shapeNote].filter(Boolean).join("; "), ...(it.read === "likely" ? { cls: "unresolved" as const } : {}) });
  }
  const q = isRadialDim(g) ? annQty(g) : 1;
  if ((it.qty ?? 1) !== q) return row("mismatch", { actual, ann: a.id, note: tr("počet kusů: předloha {0}×, výkres {1}×", it.qty ?? 1, q) });
  return row(shapeNote ? "mismatch" : "match", { actual, ann: a.id, ...(shapeNote ? { note: shapeNote } : {}) });
}

/** řádek kusovníku: sestava řádek po řádku (pozice, počet, název, materiál); díl = jediný řádek proti razítku */
function bomRow(it: RefItem, c: ProtoCtx, row: RowFn): RefProtocolRow {
  const b = it.bom;
  if (!b) return row("missing");
  if (c.bom?.length || c.kind === "assembly") {
    const r = c.bom?.find((x) => String(x.pos) === String(b.pos));
    if (!r) return row("missing", { note: tr("pozice {0} v kusovníku chybí", b.pos) });
    const actual = [r.pos, r.qty, r.name, r.material ?? ""].filter((x, i) => i < 3 || x).join(" | ");
    const bad: string[] = [];
    if (b.qty !== undefined && b.qty !== r.qty) bad.push(tr("počet {0} × {1}", b.qty, r.qty));
    if (b.name && !normText(r.name).includes(normText(b.name))) bad.push(tr("název „{0}“ × „{1}“", b.name, r.name));
    if (b.material && r.material && !normText(r.material).includes(normText(b.material))) bad.push(tr("materiál {0} × {1}", b.material, r.material));
    if (b.material && !r.material) bad.push(tr("materiál {0} chybí", b.material));
    return bad.length ? row("mismatch", { actual, note: bad.join("; ") }) : row("match", { actual });
  }
  // díl: kusovník předlohy popisuje díl sám (jeden řádek) – název a materiál razítka, počet 1
  const rows = c.inv.items.filter((x) => x.kind === "bom");
  if (rows.length > 1) return row("missing", { note: tr("díl nemá kusovník – víc řádků kusovníku předlohy se kontroluje na sestavě") });
  const actual = [b.pos, 1, c.title.name ?? "", c.title.material ?? ""].filter((x, i) => i < 3 || x).join(" | ");
  const bad: string[] = [];
  if (b.qty !== undefined && b.qty !== 1) bad.push(tr("počet {0} × 1", b.qty));
  if (b.name && !normText(c.title.name ?? "").includes(normText(b.name))) bad.push(tr("název „{0}“ × „{1}“", b.name, c.title.name ?? ""));
  if (b.material && !normText(c.title.material ?? "").includes(normText(b.material)) && !sameLibraryMaterial(c.title.material, b.material)) bad.push(tr("materiál {0} × {1}", b.material, c.title.material ?? "—"));
  return bad.length ? row("mismatch", { actual, note: bad.join("; ") }) : row("match", { actual, note: tr("díl – řádek kusovníku proti razítku") });
}

/** protokol je úplný: všechny položky SHODA nebo NEČITELNÉ (a aspoň jedna položka) */
export const protocolOk = (p: Pick<RefProtocol, "rows" | "counts"> | undefined): boolean => !!p && p.rows.length > 0 && !p.counts.mismatch && !p.counts.missing && !p.counts.unpaired;

/** souhrn tříd C10 („parametr sedí, kóta chybí: 2 (P4, P9) · nemodelováno: 1 (P6) …“) */
export function classSummary(p: Pick<RefProtocol, "rows">): string {
  const name: Record<RefProtocolClass, string> = { param: tr("parametr sedí, kóta chybí"), unmodeled: tr("nemodelováno"), unresolved: tr("nevyřešeno (předloha si odporuje / čitelnost)"), unbound: tr("bez přiřazené kóty") };
  const parts = (Object.keys(name) as RefProtocolClass[]).map((k) => [k, p.rows.filter((r) => r.cls === k)] as const).filter(([, rs]) => rs.length);
  const ill = p.rows.filter((r) => r.status === "illegible");
  const out = parts.map(([k, rs]) => `${name[k]}: ${rs.length} (${rs.map((r) => r.id).join(", ")})`);
  if (ill.length) out.push(`${tr("nečitelné v předloze")}: ${ill.length} (${ill.map((r) => r.id).join(", ")})`);
  return out.join(" · ");
}

/** značka položky v konzoli (ne ✓ / ✗ – řádek položky je poznámka protokolu, ne výsledek / chyba běhu) */
const MARK: Record<RefProtocolStatus, string> = { match: "=", mismatch: "≠", missing: "≠", illegible: "?", unpaired: "–" };

/**
 * řádky protokolu do konzole: souhrn (✓ ověřeno / ⚠ pracovní – neověřeno), odsazené položky (poznámky protokolu, ne chyby
 * běhu – chybou je až odmítnutý export listu), třídy C10; `all` = i položky SHODA
 */
export function protocolLines(p: RefProtocol, o: { source: string; sheet?: string; all?: boolean; stale?: string } = { source: "" }): string[] {
  const ok = protocolOk(p);
  const c = p.counts;
  const head = tr("{0} protokol 1 : 1 předloha „{1}“ × kontrolní výkres{2}: {3} položek – SHODA {4}, NESHODA {5}, CHYBÍ {6}, NEČITELNÉ {7} → {8}", ok ? "✓" : "⚠", o.source, o.sheet ? ` „${o.sheet}“` : "", p.rows.length, c.match, c.mismatch, c.missing, c.illegible, ok ? tr("ověřeno") : tr("pracovní – neověřeno")).replace(" → ", c.unpaired ? `, ${tr("NESPÁROVÁNO {0}", c.unpaired)} → ` : " → ");
  const out = [head];
  if (o.stale) out.push(`⚠ ${o.stale}`);
  for (const r of p.rows) {
    if (!o.all && r.status === "match") continue;
    out.push(`  ${rowLine(r)}`);
  }
  const cs = classSummary(p);
  if (cs) out.push(`  · ${cs}`);
  return out;
}

/** jeden řádek protokolu: „≠ P7 kóta 19,8 – NESHODA: výkres 20 (a9) – předloha 19,8, model 20“ */
export function rowLine(r: RefProtocolRow): string {
  return `${MARK[r.status]} ${r.id} ${kindName(r.kind)} ${r.value} – ${statusName(r.status)}${r.actual !== undefined ? tr(": výkres {0}", r.actual) : ""}${r.ann ? ` (${r.ann})` : ""}${r.read !== "sure" && r.status !== "illegible" ? ` · ${readName(r.read)}` : ""}${r.note ? ` – ${r.note}` : ""}`;
}

/** počty stavů protokolu: „SHODA 11“, „NESHODA 1“, „CHYBÍ 8“, „NEČITELNÉ 1“ (CSV, PDF, panel) */
export const countCells = (p: Pick<RefProtocol, "counts">): string[] => [tr("SHODA {0}", p.counts.match), tr("NESHODA {0}", p.counts.mismatch), tr("CHYBÍ {0}", p.counts.missing), tr("NEČITELNÉ {0}", p.counts.illegible), ...(p.counts.unpaired ? [tr("NESPÁROVÁNO {0}", p.counts.unpaired)] : [])];

const csvCell = (s: string) => (/[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

/** protokol jako CSV (středník, UTF-8 s BOM): ID; druh; předloha; čitelnost; výkres; stav; kóta; poznámka; pohled; místo */
export function protocolCsv(p: RefProtocol, inv: RefInventory): string {
  const it = new Map(inv.items.map((x) => [x.id, x]));
  const head = [tr("ID"), tr("Druh"), tr("Předloha"), tr("Čitelnost"), tr("Výkres"), tr("Stav"), tr("Kóta"), tr("Poznámka"), tr("Pohled"), tr("Místo")];
  const lines = [head.join(";")];
  for (const r of p.rows) {
    const x = it.get(r.id);
    lines.push([r.id, kindName(r.kind), r.value, readName(r.read), r.actual ?? "", statusName(r.status), r.ann ?? "", r.note ?? "", x?.view ?? "", x?.at ? x.at.map((v) => fmt(v)).join(" ") : ""].map((v) => csvCell(String(v))).join(";"));
  }
  const ok = protocolOk(p);
  lines.push("");
  lines.push([tr("Stav"), ok ? tr("ověřeno") : tr("pracovní – neověřeno"), ...countCells(p), p.at].map(csvCell).join(";"));
  return `﻿${lines.join("\r\n")}\r\n`;
}
