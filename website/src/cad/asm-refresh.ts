/**
 * Komponenta = kopie dílu (vlna 22, bod 22g): `vložit "Deska A"` uloží do sestavy kopii dílu záložky a k ní otisk dílu
 * v tu chvíli (`origin` – geometrie, číslo, materiál, druh, výkresy). Pozdější změna dílu v záložce (číslo a materiál
 * doplněné až po vložení – běžný postup) se do sestavy sama nepromítne; sestava to ale VŽDY řekne (⚠ asm.stale-copy
 * v kusovníku, CSV, na listu sestavy, v `stav` a v panelu komponenty) a nabídne jednu funkci obnovy:
 *
 *   text `sestava obnovit "Deska A" | vše [údaje]`  ·  GUI „Obnovit z dílu“ (volá týž příkaz)  ·  balík D2 (zastaralé výstupy)
 *
 * Otisk rozliší směr změny: díl se od vložení změnil (kopie je starší než díl) × kopie se změnila v sestavě (`sestava
 * komponenta … materiál`, `sestava upravit`) – obnova by takovou úpravu přepsala, proto se hlásí zvlášť. Komponenta bez
 * otisku (dokument z dřívějška, normálie z knihovny) se porovná jen ve vlastnostech, které nezávisí na id prvků (číslo,
 * materiál, druh) – směr změny pak nejde určit.
 *
 * Čisté funkce; přečíslování ploch vazeb po obnově geometrie a přepočet vazeb dělá asm-agent.ts (`case "refresh"`).
 */
import { jobOf } from "./job";
import { embedded, hashPair, sourceKey } from "./assembly";
import { docDataSig } from "./doc-outputs";
import { tr } from "./i18n";
import { massSig } from "./mass-model";
import { turned } from "./w26vykres/turn-doc";
import type { AsmComponent, CadDoc, CopyOrigin } from "./types";

/** co se na kopii liší: geometrie, číslo, materiál (třída nebo označení), druh položky, výkresy dílu */
export type CopyField = "geometry" | "number" | "material" | "kind" | "drawing";
export const COPY_FIELDS: readonly CopyField[] = ["geometry", "number", "material", "kind", "drawing"];
/** pole kopie lidsky (protokol, GUI) */
export const copyFieldLabel = (f: CopyField): string =>
  f === "geometry" ? tr("geometrie") : f === "number" ? tr("číslo") : f === "material" ? tr("materiál") : f === "kind" ? tr("druh") : tr("výkres");
export const copyFieldsText = (fs: readonly CopyField[]): string => fs.map(copyFieldLabel).join(", ");

const sigMemo = new WeakMap<CadDoc, { f: CadDoc["features"]; n: number; s: string }>();
/**
 * otisk geometrie dílu (`sourceKey`) – v mezipaměti podle objektu dokumentu (kusovník se počítá při každém překreslení);
 * kolo 18 (NS18-02): platí jen pro totéž pole prvků téže délky – prvek přidaný do pole na místě otisk obnoví
 */
const geoSig = (d: CadDoc): string => {
  const m = sigMemo.get(d);
  if (m && m.f === d.features && m.n === d.features.length) return m.s;
  const s = sourceKey({ kind: "part", doc: d });
  sigMemo.set(d, { f: d.features, n: d.features.length, s });
  return s;
};
const drwMemo = new WeakMap<CadDoc, string>();
const drawSig = (d: CadDoc): string | undefined => {
  if (!d.drawings?.length) return undefined;
  let s = drwMemo.get(d);
  if (s === undefined) drwMemo.set(d, (s = hashPair(JSON.stringify(d.drawings)).map((x) => x.toString(36)).join("")));
  return s;
};

/** otisk dílu: název, geometrie, vlastnosti do kusovníku (číslo, třída a označení materiálu, druh) a výkresy */
export function copyOrigin(part: CadDoc): CopyOrigin {
  const number = part.props?.number?.trim();
  const materialName = part.materialName?.trim();
  const drw = drawSig(part);
  return { part: part.name, sig: geoSig(part), ...(number ? { number } : {}), material: part.material, ...(materialName ? { materialName } : {}), ...(part.density ? { density: part.density } : {}), ...(part.massEach ? { massEach: part.massEach } : {}), ...(part.supply?.kind ? { kind: part.supply.kind } : {}), ...(drw ? { drw } : {}) };
}

function diff(a: CopyOrigin, b: CopyOrigin, geometry: boolean): CopyField[] {
  const out: CopyField[] = [];
  if (geometry && a.sig !== b.sig) out.push("geometry");
  if ((a.number ?? "") !== (b.number ?? "")) out.push("number");
  if ((a.material ?? "ocel") !== (b.material ?? "ocel") || (a.materialName ?? "") !== (b.materialName ?? "") || massSig(a) !== massSig(b)) out.push("material");
  if ((a.kind ?? "") !== (b.kind ?? "")) out.push("kind");
  if (geometry && (a.drw ?? "") !== (b.drw ?? "")) out.push("drawing");
  return out;
}

/**
 * Stav kopie dílu v komponentě vůči dílu `part` (záložka stejného názvu): `stale` = co se na dílu změnilo od vložení /
 * poslední obnovy, `local` = co se změnilo na kopii v sestavě. `legacy` = komponenta bez otisku (směr změny neznámý,
 * geometrie se neporovnává). null = komponenta není kopie dílu nebo díl není otevřený.
 */
export type CopyState = { stale: CopyField[]; local: CopyField[]; legacy: boolean };
export function copyState(c: AsmComponent, part: CadDoc | null | undefined): CopyState | null {
  if (c.source.kind !== "part" || !part || part.kind === "assembly" || part.kind === "draft") return null;
  const now = copyOrigin(part);
  const copy = copyOrigin(c.source.doc);
  // N22-09: kopie otočená do místní orientace má jinou historii než díl v záložce záměrně
  if (c.origin) return { stale: diff(c.origin, now, true), local: diff(c.origin, copy, true).filter((f) => !(c.origin!.turn && f === "geometry")), legacy: false };
  return { stale: diff(copy, now, false), local: [], legacy: true };
}

/** název dílu, ze kterého komponenta vznikla (otisk, jinak název dílu v kopii) */
export const originName = (c: AsmComponent): string | undefined => (c.source.kind === "part" ? (c.origin?.part ?? c.source.doc.name)?.trim() || undefined : undefined);

/**
 * Díl záložky podle názvu. `want` = otisk kopie v sestavě (REG4-1-2 / RPL-PAIR-02, vlna 24, kolo 6): je-li otevřeno víc dílů
 * téhož názvu (druhé soukolí se stejnými názvy, `nový díl "A" nový`), vrátí se ten, ze kterého kopie vznikla a který se od
 * vložení nezměnil – sestava zůstane vázaná na SVŮJ díl (žádné falešné ⚠ asm.stale-copy, obnova nepřevezme cizí díl).
 */
export type PartLookup = (name: string, want?: CopyOrigin) => CadDoc | null | undefined;
/** díl `part` je beze změny tím dílem, jehož otisk je `o` (geometrie, číslo, materiál, druh, výkresy) */
export const sameOrigin = (o: CopyOrigin, part: CadDoc): boolean => !diff(o, copyOrigin(part), true).length;
/** výběr mezi stejnojmennými díly (`candidates` v pořadí přednosti): s otiskem `want` ten nezměněný, jinak první */
export const pickPart = (candidates: CadDoc[], want?: CopyOrigin): CadDoc | null => (want && candidates.length > 1 ? candidates.find((p) => sameOrigin(want, p)) : undefined) ?? candidates[0] ?? null;
/** sestava záložky podle názvu (podsestava otevřená ve své kartě, R26-05) */
export type AsmLookup = (name: string) => CadDoc | null | undefined;
export type StaleCopy = { comp: AsmComponent; index: number; part: string } & CopyState;

/** co už jeden průchod zjistil: stejná podsestava vložená stokrát se prohlíží jednou (VE28-02) */
type Pass = { subs: Map<CadDoc, boolean>; tabs: Map<string, CadDoc | null | undefined>; parts: Map<string, CadDoc | null | undefined> };

/** týž otisk vložení; kopie dokumentu má u každého kusu vlastní objekt, rozhoduje proto obsah (30 000 kusů = jinak 30 000 záznamů) */
function alike(a: CopyOrigin | undefined, b: CopyOrigin | undefined): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const [x, y] = [a, b] as Record<string, unknown>[];
  for (const k in x) if (x[k] !== y[k] && String(x[k]) !== String(y[k])) return false; // turn je pole čísel
  for (const k in y) if (y[k] !== undefined && x[k] === undefined) return false;
  return true;
}

/**
 * Komponenty nejvyšší úrovně, jejichž díl v záložce se od vložení změnil (kopie je starší než díl). Díl, který není
 * otevřený, se nehodnotí (`partOf` vrátí null) – nic se nehlásí, ale ani netvrdí, že kopie odpovídá.
 */
export function staleCopies(asm: CadDoc, partOf: PartLookup | undefined, asmOf?: AsmLookup, pass: Pass = { subs: new Map(), tabs: new Map(), parts: new Map() }): StaleCopy[] {
  if (!partOf || asm.kind !== "assembly") return [];
  const out: StaleCopy[] = [];
  const part: PartLookup = (name, want) => {
    const k = `${name}\n${want ? JSON.stringify(want) : ""}`;
    if (!pass.parts.has(k)) pass.parts.set(k, partOf(name, want));
    return pass.parts.get(k);
  };
  // tisíce kusů téhož dílu sdílejí dokument i otisk: díl v záložce a rozdíly se hledají jednou (VE28-02)
  const seen = new Map<CadDoc, { origin: CopyOrigin | undefined; name: string; st: CopyState | null }[]>();
  (asm.components ?? []).forEach((c, index) => {
    if (asmOf && c.source.kind === "asm") {
      if (subStale(c, partOf, asmOf, pass)) out.push({ comp: c, index, part: c.origin?.part ?? c.name, stale: ["geometry"], local: subLocal(c) ? ["geometry"] : [], legacy: false });
      return;
    }
    const name = originName(c);
    if (!name) return;
    const doc = (c.source as Extract<AsmComponent["source"], { kind: "part" }>).doc; // název mají jen kopie dílů
    const known = seen.get(doc) ?? [];
    let hit = known.find((x) => x.name === name && alike(x.origin, c.origin));
    if (!hit) {
      hit = { origin: c.origin, name, st: copyState(c, part(name, c.origin)) };
      known.push(hit);
      seen.set(doc, known);
    }
    const st = hit.st;
    if (st?.stale.length) out.push({ comp: c, index, part: name, ...st });
  });
  return out;
}

/* ── podsestavy (R26-05): podsestava otevřená ve své kartě nese otisk `origin`; díly uvnitř se hledají i bez ní ── */

/** geometrie i údaje kusovníku (číslo, materiál dílu uvnitř podsestavy) */
const asmKey = (d: CadDoc) => `${sourceKey({ kind: "asm", doc: d })}|${docDataSig(d)}`;
/** podsestava v kartě, je-li jiná než při otevření a než kopie v sestavě */
function subTab(c: AsmComponent, asmOf: AsmLookup, partOf?: PartLookup): CadDoc | null {
  if (c.source.kind !== "asm" || !c.origin) return null;
  const t = asmOf(c.origin.part);
  if (!t || t.kind !== "assembly") return null;
  const k = asmKey(t);
  const copy = asmKey(c.source.doc);
  if (k === c.origin.sig || k === copy) return null;
  // MG27-17: karta podsestavy, která jen čeká na obnovu svých dílů, není novější než kopie, která je už převzala (jinak by
  // `sestava obnovit vše` hlásila kopii jako starší donekonečna)
  if (partOf) {
    const inner = staleCopies(t, partOf, asmOf);
    if (inner.length && asmKey(refreshPlan(t, inner.map((x) => x.comp.id), partOf, { asmOf }).doc) === copy) return null;
  }
  return t;
}
/**
 * Podsestava bez záznamu původu (vložená textem do vlny 27) a otevřená sestava STEJNÉHO NÁZVU s jiným obsahem: shoda názvu není
 * důkaz, proto se nehlásí jako starší a „vše“ ji nepřepíše – převezme ji jen výslovné `sestava obnovit "Rám"` (MG27-05).
 */
export function sameNameSub(c: AsmComponent, asmOf: AsmLookup): CadDoc | null {
  if (c.source.kind !== "asm" || c.origin) return null;
  const t = asmOf(c.source.doc.name);
  return t && t.kind === "assembly" && asmKey(t) !== asmKey(c.source.doc) ? t : null;
}
const subLocal = (c: AsmComponent) => c.source.kind === "asm" && !!c.origin && asmKey(c.source.doc) !== c.origin.sig;
function subStale(c: AsmComponent, partOf: PartLookup, asmOf: AsmLookup, pass: Pass): boolean {
  if (c.source.kind !== "asm") return false;
  // hledání záložky podle názvu projde všechny otevřené dokumenty – jednou pro každý název, ne pro každý kus
  const tab: AsmLookup = (name) => {
    if (!pass.tabs.has(name)) pass.tabs.set(name, asmOf(name));
    return pass.tabs.get(name);
  };
  if (subTab(c, tab, partOf)) return true;
  const doc = c.source.doc;
  let old = pass.subs.get(doc);
  if (old === undefined) pass.subs.set(doc, (old = staleCopies(doc, partOf, tab, pass).length > 0));
  return old;
}
/** otisk podsestavy v okamžiku otevření ve vlastní kartě – od něj se pozná, že se tam změnila */
export const subOrigin = (d: CadDoc): CopyOrigin => ({ part: d.name, sig: asmKey(d), material: d.material });

/**
 * Otevření komponenty ve vlastní kartě (R26-05): dokument karty a sestava, která si zapamatuje otisk – od té chvíle program
 * pozná, že se díl nebo podsestava v kartě změnily, a nabídne změnu převzít. Otisk dostanou všechny stejné kopie.
 */
export function linkForTab(asm: CadDoc, compId: string): { doc: CadDoc; asm: CadDoc } | null {
  const c = asm.components?.find((x) => x.id === compId);
  if (!c || c.source.kind === "file") return null;
  const sub = c.source.kind === "asm";
  const doc: CadDoc = { ...(JSON.parse(JSON.stringify(c.source.doc)) as CadDoc), kind: sub ? "assembly" : "part", ...(sub ? { name: c.name } : {}) };
  const k = sourceKey(c.source);
  const origin = sub ? subOrigin(doc) : copyOrigin(doc);
  const components = asm.components!.map((x): AsmComponent => (x.source.kind !== c.source.kind || sourceKey(x.source) !== k || (sub && x.name !== c.name) ? x : { ...x, origin, ...(sub ? { source: { kind: "asm" as const, doc } } : {}) }));
  return { doc, asm: { ...asm, components } };
}

/**
 * Zastaralá kopie, jejíž díl v záložce už má údaj, který kopii v sestavě chybí (číslo, označení materiálu, výkres): kusovník
 * a souhrn dokumentace pak neradí doplnit ho „v dílu“ ani „bez výkresu“, ale obnovit kopii (`sestava obnovit #N`; vlna 22,
 * bod 22g, kolo 6). Klíč = název komponenty i dílu (řádek kusovníku nese jedno z nich).
 */
export type StaleHint = { ref: string; number?: string; material?: string; drawing: boolean };
export function staleHints(asm: CadDoc, partOf: PartLookup | undefined): Map<string, StaleHint> {
  const out = new Map<string, StaleHint>();
  if (!partOf) return out;
  for (const s of staleCopies(asm, partOf)) {
    const part = partOf(s.part, s.comp.origin);
    if (!part) continue;
    const number = s.stale.includes("number") ? part.props?.number?.trim() : undefined;
    const material = s.stale.includes("material") ? part.materialName?.trim() : undefined;
    const h: StaleHint = { ref: s.comp.alias ? `"${s.comp.alias}"` : `#${s.index + 1}`, ...(number ? { number } : {}), ...(material ? { material } : {}), drawing: s.stale.includes("drawing") && !!part.drawings?.length };
    for (const k of [s.comp.name, s.part, s.comp.source.kind === "part" ? s.comp.source.doc.name : ""]) if (k && !out.has(k)) out.set(k, h);
  }
  return out;
}

/** text ⚠ jedné zastaralé kopie s příkazem, který ji obnoví */
export function staleCopyText(s: StaleCopy, gui = false): string {
  const ref = s.comp.alias ? `"${s.comp.alias}"` : `#${s.index + 1}`;
  if (s.comp.source.kind === "asm") {
    const t = gui
      ? tr("podsestava „{0}“ je v sestavě starší než otevřená sestava „{1}“ nebo její díly – převzít: tlačítko „Obnovit z dílů“", s.comp.name, s.part)
      : tr("podsestava „{0}“ je v sestavě starší než otevřená sestava „{1}“ nebo její díly – převzít: sestava obnovit {2} (všechny: sestava obnovit vše)", s.comp.name, s.part, ref);
    return s.local.length || s.legacy ? `${t} ${tr("(pozor: kopie může mít i vlastní úpravy – obnova je přepíše)")}` : t;
  }
  // B10d (U7): v GUI tlačítko místo textového příkazu
  if (gui) {
    const g = s.legacy
      ? tr("komponenta „{0}“ se liší od dílu „{1}“ v záložce ({2}) – převzít z dílu: tlačítko „Obnovit z dílů“ (nebo „Obnovit z dílu“ v panelu komponenty); kusovník a výkres ukazují údaje kopie v sestavě", s.comp.name, s.part, copyFieldsText(s.stale))
      : tr("komponenta „{0}“ je starší než díl „{1}“ v záložce ({2}) – obnovit: tlačítko „Obnovit z dílů“ (nebo „Obnovit z dílu“ v panelu komponenty); kusovník a výkres ukazují údaje z vložení", s.comp.name, s.part, copyFieldsText(s.stale));
    return s.local.length ? `${g} ${tr("(pozor: kopie byla upravena i v sestavě – {0}; obnova úpravu přepíše)", copyFieldsText(s.local))}` : g;
  }
  const base = s.legacy
    ? tr("komponenta „{0}“ se liší od dílu „{1}“ v záložce ({2}) – převzít z dílu: sestava obnovit {3}; kusovník a výkres ukazují údaje kopie v sestavě", s.comp.name, s.part, copyFieldsText(s.stale), ref)
    : tr("komponenta „{0}“ je starší než díl „{1}“ v záložce ({2}) – obnovit: sestava obnovit {3}; kusovník a výkres ukazují údaje z vložení", s.comp.name, s.part, copyFieldsText(s.stale), ref);
  return s.local.length ? `${base} ${tr("(pozor: kopie byla upravena i v sestavě – {0}; obnova úpravu přepíše)", copyFieldsText(s.local))}` : base;
}

/* ───────────────────────── obnova z dílu ───────────────────────── */

/** otisk po obnově: celá obnova = díl teď; jen údaje = údaje dílu teď, geometrie a výkresy z dřívějšího otisku (nejsou obnovené) */
function metaOrigin(c: AsmComponent, part: CadDoc, metaOnly: boolean): CopyOrigin {
  const now = copyOrigin(part);
  const turn = c.origin?.turn ? { turn: c.origin.turn } : {};
  if (!metaOnly) return { ...now, ...turn };
  const { drw: _d, ...rest } = now;
  void _d;
  const prev = c.origin ?? copyOrigin(c.source.kind === "part" ? c.source.doc : part);
  return { ...rest, sig: prev.sig, ...(prev.drw ? { drw: prev.drw } : {}), ...turn };
}

export type RefreshDone = { id: string; name: string; fields: CopyField[]; local: CopyField[]; geometry: boolean; keptNumber?: string };
export type RefreshPlan = { doc: CadDoc; done: RefreshDone[]; skipped: { name: string; why: string }[] };

/**
 * Obnova komponent z dílů záložek – JEDNA funkce pro text (`sestava obnovit`), GUI („Obnovit z dílu“) a balík D2.
 * `targets` = id komponent nejvyšší úrovně; `metaOnly` = jen vlastnosti do kusovníku (číslo, materiál, druh) bez geometrie
 * a výkresů. Poloha, natočení, přezdívka, barva, skupina, pružina a vazby zůstávají; číslo zadané na komponentě (přepis
 * v sestavě) zůstává, převzaté číslo se obnoví. Čistá funkce – přečíslování ploch vazeb dělá volající.
 */
export function refreshPlan(asm: CadDoc, targets: readonly string[], partOf: PartLookup, o: { metaOnly?: boolean; asmOf?: AsmLookup; /** podsestavy vyjmenované v příkazu – i bez záznamu původu, podle názvu */ named?: boolean } = {}): RefreshPlan {
  const done: RefreshDone[] = [];
  const skipped: RefreshPlan["skipped"] = [];
  const want = new Set(targets);
  const components = (asm.components ?? []).map((c) => {
    if (!want.has(c.id)) return c;
    if (c.source.kind === "asm" && o.asmOf && !o.metaOnly) {
      // podsestava: nejdřív její nynější stav z vlastní karty, pak změněné díly uvnitř (do libovolné hloubky)
      const tab = subTab(c, o.asmOf, partOf) ?? (o.named ? sameNameSub(c, o.asmOf) : null);
      const base = tab ? (JSON.parse(JSON.stringify(tab)) as CadDoc) : c.source.doc;
      const inner = refreshPlan(base, staleCopies(base, partOf, o.asmOf).map((x) => x.comp.id), partOf, { ...o, named: false });
      const next: AsmComponent = { ...c, source: { kind: "asm", doc: embedded(inner.doc, "assembly", jobOf(asm)?.id) }, ...(tab ? { origin: subOrigin(tab) } : c.origin ? { origin: { ...c.origin, sig: subLocal(c) ? c.origin.sig : asmKey(inner.doc) } } : {}) };
      const changed = !!tab || inner.done.length > 0;
      done.push({ id: c.id, name: c.name, fields: changed ? ["geometry"] : [], local: tab && subLocal(c) ? ["geometry"] : [], geometry: sourceKey(c.source) !== sourceKey(next.source) });
      return changed ? next : c;
    }
    if (c.source.kind !== "part") {
      skipped.push({ name: c.name, why: c.source.kind === "asm" ? tr("podsestava – obnovte její díly v její záložce") : tr("importovaný soubor – nemá díl v záložce") });
      return c;
    }
    const name = originName(c)!;
    const part = partOf(name, c.origin);
    if (!part || part.kind === "assembly" || part.kind === "draft") {
      skipped.push({ name: c.name, why: tr("díl „{0}“ není otevřený v záložce", name) });
      return c;
    }
    const st = copyState(c, part)!;
    const old = c.source.doc;
    const fresh: CadDoc = o.metaOnly
      ? { ...old, material: part.material, materialName: part.materialName, density: part.density, massEach: part.massEach, props: { ...(old.props ?? {}), number: part.props?.number }, supply: part.supply }
      : { ...turned(JSON.parse(JSON.stringify(part)) as CadDoc, c.origin?.turn), kind: "part" };
    if (!fresh.materialName) delete fresh.materialName;
    if (!fresh.density) delete fresh.density;
    if (!fresh.massEach) delete fresh.massEach;
    if (!fresh.supply) delete fresh.supply;
    if (fresh.props && !fresh.props.number) delete fresh.props.number;
    // číslo převzaté z dílu (GUI je při vložení kopíruje i na komponentu) se obnoví; jiné číslo = přepis v sestavě, zůstane
    const inherited = !c.number || c.number.trim() === (old.props?.number ?? "").trim();
    const next: AsmComponent = { ...c, source: { kind: "part", doc: embedded(fresh, "part") }, origin: metaOrigin(c, part, !!o.metaOnly) };
    if (inherited) {
      if (c.number && part.props?.number?.trim()) next.number = part.props.number.trim();
      else delete next.number;
    }
    const fields = o.metaOnly ? st.stale.filter((f) => f !== "geometry" && f !== "drawing") : st.stale;
    done.push({ id: c.id, name: c.name, fields, local: st.local, geometry: !o.metaOnly && sourceKey(c.source) !== sourceKey(next.source), ...(!inherited ? { keptNumber: c.number } : {}) });
    return next;
  });
  return { doc: { ...asm, components }, done, skipped };
}
