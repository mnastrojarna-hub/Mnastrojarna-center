/**
 * Soupis předlohy (vlna 24, R12, balík K2): každá položka výkresu, podle kterého agent / člověk překresluje – kóta,
 * tolerance, drsnost, text, odkaz, tepelná / povrchová úprava, pole razítka, řádek kusovníku, hmotnost – s ID, hodnotou,
 * pohledem, místem a čitelností. Soupis se ukládá v dokumentu (`doc.refList`); vzniká automaticky z výtahu DWG / DXF /
 * vektorového PDF (`předloha soupis`) nebo ručně (`předloha položka …` – fotografie, sken). Porovnání s výkresem
 * (protokol 1 : 1) je v protocol.ts.
 */
import { parseDimTol, fmtDimTol, type DimTol } from "../dim-tol";
import { tr } from "../i18n";
import type { RefExtract } from "./types";

export type RefItemKind = "dim" | "tol" | "rough" | "text" | "ref" | "treat" | "title" | "bom" | "mass";
/** čitelnost položky v předloze: jisté / pravděpodobné / nečitelné */
export type RefLegibility = "sure" | "likely" | "illegible";
export type RefDimShape = "len" | "dia" | "radius" | "angle" | "chamfer" | "thread";

export type RefItem = {
  /** P1, P2 … (pořadí v soupisu, nemění se smazáním jiné položky) */
  id: string;
  kind: RefItemKind;
  /** hodnota, jak je v předloze („Ø20“, „H7“, „Ra 3,2“, „KALIT 45 HRC“, „1 | 1 | DESKA | S235JR“) */
  value: string;
  /** číselná hodnota (kóta, drsnost, hmotnost [kg]) */
  num?: number;
  /** kóta: tvar a počet („4× Ø8“) */
  shape?: RefDimShape;
  qty?: number;
  /** tolerance (strukturovaně – položka druhu tol; R13) a položka kóty, ke které patří */
  tol?: DimTol;
  of?: string;
  /** razítko: pole (name, number, material, treatment); kusovník: pozice a řádek */
  key?: string;
  bom?: { pos: string; qty?: number; name?: string; material?: string };
  /** pohled předlohy (N.M) a místo položky: souřadnice výkresu předlohy, nebo podíl šířky / výšky obrázku (0–1) u fotografie */
  view?: string;
  sheet?: number;
  at?: [number, number];
  /** místo je podíl obrázku předlohy (klik do fotografie v GUI, `místo 0,3 0,6`) */
  atRel?: boolean;
  read: RefLegibility;
  src: "auto" | "manual";
  /** kóta předlohy z výtahu (handle) – kontrolní výkres najde její body v modelu */
  refDim?: string;
  /** kóta kontrolního výkresu svázaná s položkou (id značky listu) */
  bind?: string;
  /** hodnota modelu změřená mezi body kóty předlohy (kontrola kót předlohy) – pro „parametr sedí, kóta chybí“ (C10) */
  meas?: number;
  /** pohled modelu, ve kterém kóta předlohy leží (front, top …), a místo kóty v něm (osa Y nahoru): body se směrem měření, nebo kružnice */
  mview?: string;
  pl?: { a: [number, number]; b: [number, number]; u: [number, number] } | { c: [number, number]; r: number };
  /** kontrola kót předlohy hledala body kóty v modelu a nenašla je (nemodelováno – C10) */
  nomodel?: boolean;
  /** pohled předlohy, ve kterém kóta leží, nemá v modelu protějšek – kóta se neporovnala (vlna 26 N21-01) */
  unpaired?: boolean;
  /** poznámka ručního zásahu (hodnota upravena, čitelnost změněna) */
  edit?: string;
};

export type RefProtocolStatus = "match" | "mismatch" | "missing" | "illegible" | "unpaired";
/**
 * třída nevyřešené položky (C10): param = parametr modelu sedí, kóta na výkresu chybí; unmodeled = v modelu není;
 * unresolved = předloha si odporuje / čitelnost pravděpodobná; unbound = ruční položka bez přiřazené kóty
 */
export type RefProtocolClass = "param" | "unmodeled" | "unresolved" | "unbound";
export type RefProtocolRow = { id: string; kind: RefItemKind; value: string; actual?: string; status: RefProtocolStatus; note?: string; /** kóta / značka kontrolního výkresu: aN (pořadí na listu jako ve výkres stav) a její id */ ann?: string; annId?: string; read: RefLegibility; cls?: RefProtocolClass };
export type RefProtocol = {
  at: string;
  rows: RefProtocolRow[];
  /** `unpaired` jen když nějaký pohled předlohy nemá protějšek (vlna 26 N21-01) */
  counts: Record<Exclude<RefProtocolStatus, "unpaired">, number> & { unpaired?: number };
  /** otisky, pro které protokol platí: model, soupis, kontrolní výkres (print.ts) */
  model: string;
  inv: string;
  sheet: string;
};

export type RefInventory = {
  /** odkud soupis je: název souboru předlohy nebo „fotografie“ */
  source: string;
  items: RefItem[];
  /** list kontrolního výkresu (id listu) */
  sheet?: string;
  /** poslední protokol (porovnání položku po položce) */
  protocol?: RefProtocol;
  /** další volné číslo položky */
  seq: number;
  /**
   * fotografie / sken předlohy (`předloha "foto.jpg"`): obrázek jako data URL a jeho rozměr [px] – panel „Kontrola podle
   * předlohy“ ho ukáže vedle tabulky, klik do obrázku = místo položky (podíl šířky a výšky, `atRel`)
   */
  image?: RefImage;
};

export type RefImage = { name: string; src: string; w?: number; h?: number };

/** největší fotografie předlohy uložená v dokumentu */
export const IMAGE_MAX_BYTES = 12 * 1024 * 1024;

/** druh obrázku podle obsahu (PNG / JPEG / WebP / GIF) – jinak null */
export function imageMime(u8: Uint8Array): string | null {
  if (u8.length > 8 && u8[0] === 0x89 && u8[1] === 0x50 && u8[2] === 0x4e && u8[3] === 0x47) return "image/png";
  if (u8.length > 3 && u8[0] === 0xff && u8[1] === 0xd8 && u8[2] === 0xff) return "image/jpeg";
  if (u8.length > 12 && String.fromCharCode(...u8.slice(0, 4)) === "RIFF" && String.fromCharCode(...u8.slice(8, 12)) === "WEBP") return "image/webp";
  if (u8.length > 6 && String.fromCharCode(...u8.slice(0, 4)) === "GIF8") return "image/gif";
  return null;
}

/** rozměr obrázku z hlavičky (PNG IHDR, JPEG SOFn, GIF) bez dekódování; WebP a neznámé = undefined */
export function imageSize(u8: Uint8Array, mime: string): { w: number; h: number } | undefined {
  const be16 = (i: number) => (u8[i] << 8) | u8[i + 1];
  if (mime === "image/png" && u8.length >= 24) return { w: (be16(16) << 16) | be16(18), h: (be16(20) << 16) | be16(22) };
  if (mime === "image/gif" && u8.length >= 10) return { w: u8[6] | (u8[7] << 8), h: u8[8] | (u8[9] << 8) };
  if (mime === "image/jpeg") {
    let i = 2;
    while (i + 9 < u8.length) {
      if (u8[i] !== 0xff) return undefined;
      const m = u8[i + 1];
      const len = be16(i + 2);
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: be16(i + 7), h: be16(i + 5) };
      i += 2 + len;
    }
  }
  return undefined;
}

export const KIND_ORDER: RefItemKind[] = ["dim", "tol", "rough", "text", "ref", "treat", "title", "bom", "mass"];
export const kindName = (k: RefItemKind): string =>
  ({ dim: tr("kóta"), tol: tr("tolerance"), rough: tr("drsnost"), text: tr("text"), ref: tr("odkaz"), treat: tr("úprava"), title: tr("razítko"), bom: tr("kusovník"), mass: tr("hmotnost") })[k];
export const readName = (r: RefLegibility): string => ({ sure: tr("jisté"), likely: tr("pravděpodobné"), illegible: tr("nečitelné") })[r];
export const statusName = (s: RefProtocolStatus): string => ({ match: tr("SHODA"), mismatch: tr("NESHODA"), missing: tr("CHYBÍ"), illegible: tr("NEČITELNÉ V PŘEDLOZE"), unpaired: tr("NESPÁROVÁNO") })[s];
export const titleKeyName = (k: string): string => ({ name: tr("název"), number: tr("číslo výkresu"), material: tr("materiál"), treatment: tr("úprava") })[k] ?? k;

const fmt = (n: number) => String(Math.round(n * 1e4) / 1e4).replace(".", ",");
const num = (s: string | undefined) => {
  const v = parseFloat(String(s ?? "").replace(",", "."));
  return Number.isFinite(v) ? v : undefined;
};

/** tepelná / povrchová úprava v textu poznámky (CS / EN / DE) */
const TREAT_RE = /\b(kal|zakal|kalen|cement|nitrid|popou[sš]t|[žz][ií]h|HRC|HV\d|HB\b|zink|pozink|[čc]ern|elox|chrom|nikl|galvan|fosf|lak|pr[aá][sš]k|tryskat|tepeln|povrch|harden|temper|anneal|case|nitrid|galvaniz|zinc|anodi|black|paint|coat|h[äa]rt|verg[üu]t|verzink|br[üu]nier|beschicht|einsatz)/i;
/** odkaz (řez, detail, pohled, jiný výkres) */
const REF_RE = /^(viz|see|siehe|řez|rez|section|schnitt|detail|pohled|view|ansicht)\b|^[A-Z]\s*[-–]\s*[A-Z]$/i;
const MASS_RE = /\b(hmotnost|mass|weight|gewicht)\b\s*[:=]?\s*([0-9]+(?:[.,][0-9]+)?)\s*kg/i;
const ROUGH_RE = /^\s*(?:Ra|Rz)\s*([0-9]+(?:[.,][0-9]+)?)\s*$/i;

/** druh textové položky podle obsahu */
export function textKind(s: string): RefItemKind {
  if (MASS_RE.test(s)) return "mass";
  if (ROUGH_RE.test(s)) return "rough";
  if (REF_RE.test(s.trim())) return "ref";
  if (TREAT_RE.test(s)) return "treat";
  return "text";
}

/** tolerance kóty předlohy strukturovaně (uložení / ± / úchylky) */
function dimTolOfRef(d: RefExtract["dims"][number]): DimTol | null {
  if (d.fit) return parseDimTol(d.fit) ?? { kind: "fit", code: d.fit };
  if (d.tol) return Math.abs(d.tol.upper + d.tol.lower) < 1e-9 ? { kind: "sym", v: d.tol.upper } : { kind: "dev", upper: d.tol.upper, lower: d.tol.lower };
  return null;
}

const shapeOf = (d: RefExtract["dims"][number]): RefDimShape =>
  d.thread ? "thread" : d.chamfer ? "chamfer" : d.kind === "angular" || d.kind === "angular3" || d.kind === "arc" ? "angle" : d.kind === "diameter" || d.dia ? "dia" : d.kind === "radius" || d.radius ? "radius" : "len";

/** zápis hodnoty kóty („4× Ø8“, „R5“, „40“) */
export function dimText(shape: RefDimShape | undefined, n: number | undefined, qty?: number, raw?: string): string {
  if (n === undefined) return raw ?? "?";
  const pre = shape === "dia" ? "Ø" : shape === "radius" ? "R" : "";
  return `${qty && qty > 1 ? `${qty}× ` : ""}${pre}${fmt(n)}${shape === "angle" ? "°" : ""}`;
}

/**
 * Soupis z výtahu předlohy DWG / DXF / PDF: kóty (+ tolerance zvlášť), značky drsnosti a tolerance tvaru, poznámky
 * (text / odkaz / úprava / hmotnost), pole razítka (název, číslo, materiál, úprava, hmotnost), řádky kusovníku.
 * `sheet` = jen list N. Čitelnost: kóta, jejíž text odporuje geometrii předlohy, je „pravděpodobné“.
 */
export function inventoryFromExtract(ex: RefExtract, o: { sheet?: number; keep?: RefInventory } = {}): RefInventory {
  const items: RefItem[] = [];
  const onSheet = (s: number | undefined) => o.sheet === undefined || s === o.sheet;
  for (const d of ex.dims) {
    if (!onSheet(d.sheet)) continue;
    const shape = shapeOf(d);
    const qty = d.count && d.count > 1 ? d.count : undefined;
    const base: Omit<RefItem, "id" | "kind" | "value"> = { view: d.view, sheet: d.sheet, at: [d.at[0], d.at[1]], read: d.value === undefined ? "illegible" : d.check === "mismatch" || d.uncertain ? "likely" : "sure", src: "auto", refDim: d.id };
    items.push({ ...base, id: "", kind: "dim", value: d.value === undefined ? d.text : d.chamfer ? d.text : d.thread ? `${qty ? `${qty}× ` : ""}${d.thread}` : dimText(shape, d.value, qty), ...(d.value !== undefined ? { num: d.value } : {}), shape, ...(qty ? { qty } : {}) });
    const t = dimTolOfRef(d);
    if (t) items.push({ ...base, id: "", kind: "tol", value: fmtDimTol(t), tol: t, of: d.id });
  }
  for (const s of ex.symbols) {
    if (!onSheet(s.sheet)) continue;
    if (s.kind === "roughness") {
      const v = num(s.text.replace(/^\s*R[az]\s*/i, ""));
      items.push({ id: "", kind: "rough", value: /^\s*R[az]/i.test(s.text) ? s.text.trim() : `Ra ${s.text.trim()}`, ...(v !== undefined ? { num: v } : {}), sheet: s.sheet, at: [s.at[0], s.at[1]], read: v === undefined ? "illegible" : "sure", src: "auto" });
    } else if (s.kind === "fcf") items.push({ id: "", kind: "tol", value: s.text.trim(), sheet: s.sheet, at: [s.at[0], s.at[1]], read: "sure", src: "auto" });
    else items.push({ id: "", kind: "ref", value: s.text.trim(), sheet: s.sheet, at: [s.at[0], s.at[1]], read: "sure", src: "auto" });
  }
  for (const n of ex.notes) {
    if (!onSheet(n.sheet) || !n.text.trim()) continue;
    const kind = textKind(n.text);
    const m = MASS_RE.exec(n.text);
    const r = ROUGH_RE.exec(n.text);
    items.push({ id: "", kind, value: n.text.trim(), ...(kind === "mass" && m ? { num: num(m[2]) } : kind === "rough" && r ? { num: num(r[1]) } : {}), sheet: n.sheet, at: [n.at[0], n.at[1]], read: "sure", src: "auto" });
  }
  for (const t of ex.titles) {
    if (!onSheet(t.sheet)) continue;
    for (const k of ["name", "number", "material", "treatment"] as const) if (t[k]) items.push({ id: "", kind: k === "treatment" ? "treat" : "title", key: k, value: t[k]!, sheet: t.sheet, read: "sure", src: "auto" });
    for (const [tag, v] of Object.entries(t.fields)) {
      const m = /^(hmotnost|mass|weight|gewicht|masse)$/i.test(tag) ? /([0-9]+(?:[.,][0-9]+)?)/.exec(v) : null;
      if (m) items.push({ id: "", kind: "mass", key: tag, value: v, num: num(m[1]), sheet: t.sheet, read: "sure", src: "auto" });
    }
  }
  for (const b of ex.boms) {
    if (!onSheet(b.sheet)) continue;
    for (const row of b.rows) {
      const cells = [row.pos, row.qty !== undefined ? String(row.qty) : "", row.name ?? "", row.material ?? "", row.dim ?? ""].filter((x, i) => i < 3 || x);
      items.push({ id: "", kind: "bom", key: row.pos, value: cells.join(" | "), bom: { pos: row.pos, ...(row.qty !== undefined ? { qty: row.qty } : {}), ...(row.name ? { name: row.name } : {}), ...(row.material ? { material: row.material } : {}) }, sheet: b.sheet, read: "sure", src: "auto" });
    }
  }
  items.sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
  // ruční položky předchozího soupisu zůstávají; automatické se nahradí
  const manual = (o.keep?.items ?? []).filter((x) => x.src === "manual");
  let seq = 0;
  const out: RefItem[] = [];
  const idOfDim = new Map<string, string>();
  for (const it of items) {
    const id = `P${++seq}`;
    if (it.kind === "dim" && it.refDim) idOfDim.set(it.refDim, id);
    out.push({ ...it, id });
  }
  for (const it of out) if (it.of && idOfDim.has(it.of)) it.of = idOfDim.get(it.of);
  for (const m of manual) out.push({ ...m, id: `P${++seq}` });
  return { source: ex.name, items: out, seq, ...(o.keep?.sheet ? { sheet: o.keep.sheet } : {}) };
}

/** ruční položka (příkaz `předloha položka …`, GUI tabulka): druh, hodnota a volby */
export type ManualItemSpec = { kind: RefItemKind; value: string; tol?: string; view?: string; qty?: number; read?: RefLegibility; at?: [number, number]; atRel?: boolean; key?: string; bom?: { pos: string; qty?: number; name?: string; material?: string } };

/** z ručního zadání položky (a tolerance kóty jako druhé položky) – chyba = výjimka s nápovědou */
export function manualItems(inv: RefInventory | undefined, spec: ManualItemSpec, source = tr("fotografie")): { inv: RefInventory; added: RefItem[] } {
  const cur: RefInventory = inv ?? { source, items: [], seq: 0 };
  let seq = cur.seq;
  const added: RefItem[] = [];
  const common = { read: spec.read ?? "sure", src: "manual" as const, ...(spec.view ? { view: spec.view } : {}), ...(spec.at ? { at: spec.at } : {}), ...(spec.atRel ? { atRel: true } : {}) };
  if (spec.kind === "dim") {
    const m = /^\s*(?:(\d+)\s*[×x]\s*)?(Ø|⌀|R|M)?\s*([0-9]+(?:[.,][0-9]+)?)\s*(°)?\s*$/i.exec(spec.value);
    if (!m && common.read !== "illegible") throw new Error(tr("předloha položka kóta: hodnota jako 40, Ø20, R5, 4× Ø8 nebo 30° (ne „{0}“); nečitelnou kótu zapište s volbou nečitelné", spec.value));
    const shape: RefDimShape = !m ? "len" : m[4] ? "angle" : /Ø|⌀/.test(m[2] ?? "") ? "dia" : /R/i.test(m[2] ?? "") ? "radius" : /M/i.test(m[2] ?? "") ? "thread" : "len";
    const qty = spec.qty ?? (m?.[1] ? Number(m[1]) : undefined);
    const n = m ? num(m[3]) : undefined;
    const id = `P${++seq}`;
    added.push({ id, kind: "dim", value: dimText(shape, n, qty, spec.value), ...(n !== undefined ? { num: n } : {}), shape, ...(qty && qty > 1 ? { qty } : {}), ...common });
    if (spec.tol) {
      const t = parseDimTol(spec.tol);
      if (!t) throw new Error(tr("předloha položka: tolerance „{0}“ – uložení (H7, g6), ±0,1 nebo +0,1/−0,05", spec.tol));
      added.push({ id: `P${++seq}`, kind: "tol", value: fmtDimTol(t), tol: t, of: id, ...common });
    }
  } else if (spec.kind === "tol") {
    const t = parseDimTol(spec.value);
    added.push({ id: `P${++seq}`, kind: "tol", value: t ? fmtDimTol(t) : spec.value, ...(t ? { tol: t } : {}), ...common });
  } else if (spec.kind === "rough" || spec.kind === "mass") {
    const v = num(spec.value.replace(/^\s*R[az]\s*/i, ""));
    if (v === undefined && common.read !== "illegible") throw new Error(tr("předloha položka {0}: číslo (ne „{1}“)", kindName(spec.kind), spec.value));
    added.push({ id: `P${++seq}`, kind: spec.kind, value: spec.kind === "rough" ? (/^\s*R[az]/i.test(spec.value) ? spec.value.trim() : `Ra ${spec.value.trim()}`) : `${spec.value.trim().replace(/\s*kg$/i, "")} kg`, ...(v !== undefined ? { num: v } : {}), ...common });
  } else if (spec.kind === "title") {
    if (!spec.key) throw new Error(tr("předloha položka razítko: pole a hodnota – razítko název|číslo|materiál|úprava \"hodnota\""));
    added.push({ id: `P${++seq}`, kind: spec.key === "treatment" ? "treat" : "title", key: spec.key, value: spec.value, ...common });
  } else if (spec.kind === "bom") {
    if (!spec.bom?.pos) throw new Error(tr("předloha položka kusovník: pozice, název a počet – kusovník 1 \"Deska\" 2 [materiál S235JR]"));
    added.push({ id: `P${++seq}`, kind: "bom", key: spec.bom.pos, value: [spec.bom.pos, spec.bom.qty ?? "", spec.bom.name ?? "", spec.bom.material ?? ""].filter((x, i) => i < 3 || x).join(" | "), bom: spec.bom, ...common });
  } else {
    if (!spec.value.trim()) throw new Error(tr("předloha položka {0}: chybí text", kindName(spec.kind)));
    added.push({ id: `P${++seq}`, kind: spec.kind, value: spec.value.trim(), ...common });
  }
  return { inv: { ...cur, items: [...cur.items, ...added], seq }, added };
}

/** řádek výpisu položky soupisu */
export function itemLine(it: RefItem): string {
  const where = [it.view ? tr("pohled {0}", it.view) : "", it.at ? tr("místo {0}", it.at.map((x) => fmt(x)).join(" ")) : "", it.bind ? tr("kóta {0}", it.bind) : ""].filter(Boolean).join(", ");
  return `${it.id} ${kindName(it.kind)}${it.key && it.kind !== "bom" ? ` ${titleKeyName(it.key)}` : ""}: ${it.value}${it.of ? tr(" (k {0})", it.of) : ""}${where ? ` · ${where}` : ""}${it.read !== "sure" ? ` · ${readName(it.read)}` : ""}${it.src === "manual" ? tr(" · ručně") : ""}`;
}

/** souhrn soupisu podle druhů („kóta 7, tolerance 2, …“) */
export function inventorySummary(inv: RefInventory): string {
  return KIND_ORDER.map((k) => [k, inv.items.filter((x) => x.kind === k).length] as const)
    .filter(([, n]) => n)
    .map(([k, n]) => `${kindName(k)} ${n}`)
    .join(", ");
}
