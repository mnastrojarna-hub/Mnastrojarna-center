/**
 * Textové příkazy stylu kót (stejný účinek jako panel Vzhled kót ve výkresu):
 *  - `výkres styl kót` – styl listu a uložené styly
 *  - `výkres styl kót písmo 5 šipka plná|otevřená|čárka|tečka velikost 4 mezera 1 přesah 2 čára 0,35 místa 2 nuly ano|ne oddělovač tečka|čárka|auto [všechny listy]`
 *  - `výkres styl kót norma [všechny listy]` – zpět na výchozí vzhled
 *  - `výkres styl kót uložit "Firma" [výchozí]` · `použít "Firma" [všechny listy]` · `výchozí "Firma"|žádný` · `smazat "Firma"`
 *  - `výkres styl kót export ["Firma"]` · `import "soubor.json" [výchozí]`
 * EN `drawing dimension style …`, DE `zeichnung maßstil …`. Rozbor je čistý, provedení dostává list a Nastavení zvenku.
 */
import type { RawTok } from "../agent-drawing";
import type { DrawingOptions } from "../drawing";
import { tr } from "../i18n";
import { loadSettings, saveSettings, type Settings } from "../settings";
import type { CadDoc, DrawingDoc } from "../types";
import { cleanDimLook, DIM_LOOK_DEFAULT, dimLookFile, dimLookText, lookKey, readDimLookFile, sameLook, upsertLook, type DimArrow, type DimLook } from "./dim-look";

export type LookCmd = { op: "look" } & (
  | { act: "list" }
  | { act: "set"; look: { [K in keyof DimLook]?: DimLook[K] | null }; all?: boolean }
  | { act: "reset"; all?: boolean }
  | { act: "save"; name: string; def?: boolean }
  | { act: "use"; name: string; all?: boolean }
  | { act: "default"; name: string | null }
  | { act: "delete"; name: string }
  | { act: "export"; name?: string }
  | { act: "import"; file: string; def?: boolean }
);

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss");
const W = (s: string) => new Set(s.split(" "));
const STYLE_W = W("styl vzhled style look stil");
const DIMS_W = W("kot koty kota kotovani dimension dimensions dim dims bemassung masse mass");
const ONE_W = W("dimstyle stylkot vzhledkot massstil bemassungsstil dimensionstyle");
const ACT = {
  save: W("ulozit uloz save store speichern"),
  use: W("pouzit pouzij use apply verwenden anwenden"),
  delete: W("smazat smaz odstranit delete remove loschen loeschen entfernen"),
  default: W("vychozi default standard"),
  reset: W("norma normalni iso norm reset zurucksetzen zuruecksetzen"),
  export: W("export exportovat exportieren"),
  import: W("import importovat nacist load importieren laden"),
};
const NONE_W = W("zadny zadna none keiner keine kein");
const ALL_W = W("vsechny vsude all alle allen");
const SHEETS_W = W("listy listech sheets blatter blaetter blattern");
const KEY: Record<"text" | "size" | "gap" | "over" | "width" | "dec" | "arrow" | "zeros" | "sep", Set<string>> = {
  text: W("pismo text vyska font height schrift schrifthohe schrifthoehe texthohe"),
  arrow: W("sipka sipky zakonceni arrow arrows ends pfeil pfeile ende"),
  size: W("velikost size arrowsize grosse groesse pfeilgrosse"),
  gap: W("mezera gap abstand lucke luecke"),
  over: W("presah overshoot extension uberstand ueberstand"),
  width: W("cara tloustka line width linie linienbreite"),
  dec: W("mista desetinna decimals places precision stellen nachkommastellen"),
  zeros: W("nuly zeros nullen trailing"),
  sep: W("oddelovac separator trennzeichen"),
};
const ARROW: Record<DimArrow, Set<string>> = { filled: W("plna filled solid closed voll gefullt gefuellt"), open: W("otevrena open offen"), slash: W("carka sikma lomitko slash tick oblique strich schragstrich"), dot: W("tecka dot point punkt") };
const YES = W("ano yes ja on zap");
const NO = W("ne no nein off vyp");
const COMMA = W("carka comma komma ,");
const DOT = W("tecka dot point punkt .");
const AUTO = W("auto automaticky automatisch jazyk");

export const LOOK_USAGE = () => tr("výkres styl kót písmo 5 šipka plná|otevřená|čárka|tečka velikost 4 mezera 1 přesah 2 čára 0,35 místa 2 nuly ano|ne oddělovač tečka|čárka|auto [všechny listy] · norma · uložit \"Firma\" [výchozí] · použít \"Firma\" · výchozí \"Firma\"|žádný · smazat \"Firma\" · export [\"Firma\"] · import \"soubor.json\"");

/** tokeny za slovem výkres → povel; null = jiný podpříkaz */
export function parseLook(rt: RawTok[]): LookCmd | null {
  const w = (t: RawTok | undefined) => (t && !t.q && !t.key ? fold(t.s) : "");
  const n = ONE_W.has(w(rt[0])) ? 1 : (STYLE_W.has(w(rt[0])) && DIMS_W.has(w(rt[1]))) || (DIMS_W.has(w(rt[0])) && STYLE_W.has(w(rt[1]))) ? 2 : 0;
  if (!n) return null;
  let r = rt.slice(n);
  if (!r.length) return { op: "look", act: "list" };
  const bad = (t: RawTok | undefined) => new Error(tr("výkres styl kót: neznámé „{0}“ – {1}", t ? (t.key ? `${t.key}=${t.s}` : t.s) : "…", LOOK_USAGE()));
  // „všechny listy“ na konci platí pro všechny listy dokumentu
  let all = false;
  if (SHEETS_W.has(w(r[r.length - 1])) && ALL_W.has(w(r[r.length - 2]))) {
    all = true;
    r = r.slice(0, -2);
  }
  const act = (Object.keys(ACT) as (keyof typeof ACT)[]).find((k) => ACT[k].has(w(r[0])));
  if (act) {
    const rest = r.slice(1);
    if (act === "reset") {
      if (rest.length) throw bad(rest[0]);
      return { op: "look", act, ...(all ? { all } : {}) };
    }
    const def = (act === "save" || act === "import") && ACT.default.has(w(rest[rest.length - 1])) && rest.length > 1;
    const names = def ? rest.slice(0, -1) : rest;
    if (names.length > 1) throw bad(names[1]);
    const name = names[0]?.key ? `${names[0].key}=${names[0].s}` : names[0]?.s.trim();
    if (act === "export") return { op: "look", act, ...(name ? { name } : {}) };
    if (!name) throw new Error(tr("výkres styl kót {0}: chybí název v uvozovkách – {1}", r[0].s, LOOK_USAGE()));
    if (act === "import") return { op: "look", act, file: name, ...(def ? { def } : {}) };
    if (act === "default") return { op: "look", act, name: !names[0].q && NONE_W.has(fold(name)) ? null : name };
    if (act === "save") return { op: "look", act, name, ...(def ? { def } : {}) };
    if (act === "use") return { op: "look", act, name, ...(all ? { all } : {}) };
    return { op: "look", act, name };
  }
  const look: { [K in keyof DimLook]?: DimLook[K] | null } = {};
  for (let i = 0; i < r.length; ) {
    const t = r[i];
    const head = t.key ? fold(t.key) : w(t);
    const k = (Object.keys(KEY) as (keyof typeof KEY)[]).find((x) => KEY[x].has(head));
    const v = t.key ? t : r[i + 1];
    if (!k || !v || v.q) throw bad(t);
    i += t.key ? 1 : 2;
    const s = fold(v.s);
    if (k === "arrow") {
      const a = (Object.keys(ARROW) as DimArrow[]).find((x) => ARROW[x].has(s));
      if (!a) throw bad(v);
      look.arrow = a;
    } else if (k === "zeros") {
      if (!YES.has(s) && !NO.has(s)) throw bad(v);
      look.zeros = YES.has(s);
    } else if (k === "sep") look.sep = COMMA.has(s) ? "," : DOT.has(s) ? "." : AUTO.has(s) ? null : (() => { throw bad(v); })();
    else {
      if (!/^\d+([.,]\d+)?$/.test(v.s)) throw bad(v);
      look[k] = Number(v.s.replace(",", "."));
    }
  }
  cleanDimLook(Object.fromEntries(Object.entries(look).filter(([, x]) => x != null)) as DimLook); // meze hned při čtení
  return { op: "look", act: "set", look, ...(all ? { all } : {}) };
}

/** sloučí změnu stylu; null = zpět na výchozí. Změněný styl už nenese název uloženého stylu, pokud se od něj liší. */
export function withLook(cur: DimLook | undefined | null, patch: { [K in keyof DimLook]?: DimLook[K] | null }, saved: Settings["dimLooks"] = loadSettings().dimLooks): DimLook | undefined {
  const n: Record<string, unknown> = { ...(cur ?? {}) };
  for (const [k, v] of Object.entries(patch)) {
    if (v == null) delete n[k];
    else n[k] = v;
  }
  if (n.zeros && n.dec == null) n.dec = 2;
  const out = cleanDimLook(n as DimLook);
  if (!out?.name) return out;
  const rec = saved?.find((x) => sameLook(x.name, out.name!));
  if (rec && lookKey(rec.look) === lookKey(out)) return out;
  delete out.name;
  return Object.keys(out).length ? out : undefined;
}

export type LookEnv = { doc: CadDoc; sheet: () => DrawingDoc; put: (s: DrawingDoc) => void; readFile?: (name: string) => Promise<string> };
/** provede povel: změní list(y) a Nastavení, vrátí výpis a případně soubor k uložení */
export async function applyLook(c: LookCmd, x: LookEnv): Promise<{ log: string[]; changed: boolean; open: boolean; file?: { name: string; text: string } }> {
  const lookOf = (s: DrawingDoc) => (s.options as Partial<DrawingOptions>).dimLook ?? undefined;
  const set = (s: DrawingDoc, l: DimLook | undefined): DrawingDoc => {
    const { dimLook: _l, ...o } = s.options as Partial<DrawingOptions>;
    void _l;
    return { ...s, options: { ...o, ...(l ? { dimLook: l } : {}) } as unknown as Record<string, unknown> };
  };
  const put = (f: (l: DimLook | undefined) => DimLook | undefined, all?: boolean): number => {
    const id = x.sheet().id;
    const list = all ? (x.doc.drawings ?? []) : [x.sheet()];
    x.doc.drawings = (x.doc.drawings ?? []).map((s) => (list.some((q) => q.id === s.id) && s.id !== id ? set(s, f(lookOf(s))) : s));
    x.put(set(x.sheet(), f(lookOf(x.sheet()))));
    return list.length;
  };
  const st = loadSettings();
  const find = (name: string) => {
    const r = st.dimLooks?.find((l) => sameLook(l.name, name));
    if (!r) throw new Error(tr("styl kót „{0}“ není uložený – uložené: {1}", name, st.dimLooks?.map((l) => `„${l.name}“`).join(", ") || "—"));
    return r;
  };
  const isDef = (n: string) => !!st.dimLookDefault && sameLook(st.dimLookDefault, n);
  switch (c.act) {
    case "list":
      return {
        log: [tr("= styl kót listu: {0}", dimLookText(lookOf(x.sheet()))), ...(st.dimLooks ?? []).map((l) => `  „${l.name}“${isDef(l.name) ? tr(" [výchozí]") : ""}: ${dimLookText(l.look)}`), ...(st.dimLooks?.length ? [] : [tr("  žádný uložený styl – uložit: výkres styl kót uložit \"Firma\" výchozí")])],
        changed: false,
        open: false,
      };
    case "set": {
      const n = put((l) => withLook(l, c.look, st.dimLooks), c.all);
      return { log: [tr("✓ styl kót ({0} listů): {1}", n, dimLookText(lookOf(x.sheet())))], changed: true, open: true };
    }
    case "reset": {
      const n = put(() => undefined, c.all);
      return { log: [tr("✓ styl kót ({0} listů): {1}", n, dimLookText(undefined))], changed: true, open: true };
    }
    case "use": {
      const r = find(c.name);
      const n = put(() => cleanDimLook({ ...r.look, name: r.name }), c.all);
      return { log: [tr("✓ styl kót ({0} listů): {1}", n, dimLookText({ ...r.look, name: r.name }))], changed: true, open: true };
    }
    case "save": {
      const { name: _n, ...look } = lookOf(x.sheet()) ?? {};
      void _n;
      saveSettings({ ...st, dimLooks: upsertLook(st.dimLooks, { name: c.name, look }), ...(c.def ? { dimLookDefault: c.name } : {}) });
      put((l) => cleanDimLook({ ...l, name: c.name }));
      return { log: [tr("✓ styl kót „{0}“ uložen{1}: {2}", c.name, c.def ? tr(" jako výchozí pro nové listy") : "", dimLookText(look)), ...persistNote()], changed: true, open: false };
    }
    case "default": {
      if (c.name) find(c.name);
      saveSettings({ ...st, dimLookDefault: c.name ?? undefined });
      return { log: [c.name ? tr("✓ nové listy mají styl kót „{0}“", c.name) : tr("✓ nové listy mají výchozí styl kót podle norem"), ...persistNote()], changed: false, open: false };
    }
    case "delete": {
      const r = find(c.name);
      saveSettings({ ...st, dimLooks: st.dimLooks!.filter((l) => l !== r), ...(isDef(r.name) ? { dimLookDefault: undefined } : {}) });
      return { log: [tr("✓ styl kót „{0}“ smazán z uložených (listy, které ho mají, se nemění)", r.name)], changed: false, open: false };
    }
    case "export": {
      const { name, ...look } = lookOf(x.sheet()) ?? {};
      const file = dimLookFile(c.name ? find(c.name) : { name: name ?? tr("Styl kót"), look });
      return { log: [tr("✓ styl kót uložen do souboru {0}", file.name)], changed: false, open: false, file };
    }
    case "import": {
      if (!x.readFile) throw new Error(tr("styl kót: soubor „{0}“ tady nejde přečíst", c.file));
      const rec = readDimLookFile(await x.readFile(c.file), c.file);
      saveSettings({ ...st, dimLooks: upsertLook(st.dimLooks, rec), ...(c.def ? { dimLookDefault: rec.name } : {}) });
      put(() => cleanDimLook({ ...rec.look, name: rec.name }));
      return { log: [tr("✓ styl kót „{0}“ načten, uložen a použit na listu{1}: {2}", rec.name, c.def ? tr(" · výchozí pro nové listy") : "", dimLookText(rec.look)), ...persistNote()], changed: true, open: true };
    }
  }
}
const persistNote = () => (typeof localStorage === "undefined" ? [tr("ℹ v příkazové řádce platí uložené styly do konce běhu – natrvalo je drží soubor (výkres styl kót export)")] : []);

/** styl nových listů z Nastavení */
export function defaultDimLook(): DimLook | undefined {
  const s = loadSettings();
  const r = s.dimLookDefault ? s.dimLooks?.find((l) => sameLook(l.name, s.dimLookDefault!)) : undefined;
  return r ? cleanDimLook({ ...r.look, name: r.name }) : undefined;
}

/** řádek skriptu se stylem listu (`výkres styl kót …`), null = výchozí styl; název uloženého stylu se nepřenáší (hodnoty ano) */
export function lookLine(l: DimLook | null | undefined, li: 0 | 1 | 2, n: (x: number) => string): string | null {
  const c = cleanDimLook(l ?? {});
  const p: string[] = [];
  if (!c) return null;
  const word = (a: [string, string, string]) => a[li];
  if (c.text != null) p.push(`${word(["písmo", "text", "schrift"])} ${n(c.text)}`);
  if (c.arrow) p.push(`${word(["šipka", "arrow", "pfeil"])} ${word({ filled: ["plná", "filled", "voll"], open: ["otevřená", "open", "offen"], slash: ["čárka", "slash", "strich"], dot: ["tečka", "dot", "punkt"] }[c.arrow] as [string, string, string])}`);
  if (c.size != null) p.push(`${word(["velikost", "size", "größe"])} ${n(c.size)}`);
  if (c.gap != null) p.push(`${word(["mezera", "gap", "abstand"])} ${n(c.gap)}`);
  if (c.over != null) p.push(`${word(["přesah", "extension", "überstand"])} ${n(c.over)}`);
  if (c.width != null) p.push(`${word(["čára", "line", "linie"])} ${n(c.width)}`);
  if (c.dec != null) p.push(`${word(["místa", "decimals", "stellen"])} ${n(c.dec)}`);
  if (c.zeros) p.push(`${word(["nuly ano", "zeros yes", "nullen ja"])}`);
  if (c.sep) p.push(`${word(["oddělovač", "separator", "trennzeichen"])} ${c.sep === "," ? word(["čárka", "comma", "komma"]) : word(["tečka", "dot", "punkt"])}`);
  if (!p.length) return null;
  return `${word(["styl kót", "dimension style", "maßstil"])} ${p.join(" ")}`;
}
export { DIM_LOOK_DEFAULT };
