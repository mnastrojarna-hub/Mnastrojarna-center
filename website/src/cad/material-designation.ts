/**
 * Označení materiálu do razítka a třída hustoty – JEDNO pravidlo pro všechna místa, kde se zadává (vlna 22, kolo 6):
 * textový příkaz dílu `materiál …`, komponenta sestavy `sestava komponenta "X" materiál "…"`, pole „Označení materiálu
 * (razítko)“ v GUI (Hmotnostní vlastnosti, správce dílu, razítko výkresu).
 *
 * * text = třída hustoty (ocel, steel, Hliník, 1.2311 …) → jen třída, označení se smaže;
 * * jiný text = označení do razítka; pozná-li se z něj třída (ČSN 11 423 → ocel, 1.4301 → nerez, EN AW-6082 → hliník –
 *   `materialClass`), nastaví se i třída hustoty: ℹ `material.class`;
 * * třída se z označení nepozná (Hardox 400) → hustota zůstává podle třídy dokumentu, ale je to PŘEDPOKLAD:
 *   ⚠ `material.density-assumed` – nikdy ✓ (vlna 22: žádná falešná zelená);
 * * označení patří JINÉ třídě, než má dokument (třída změněna po označení: `materiál nerez` po `materiál ČSN 11 423`,
 *   nabídka Materiál v GUI) → ⚠ `material.class-conflict` (kolo 7); označení se samo nemaže – opraví ho člověk.
 */
import { MATERIALS } from "@/lib/mesh-metrics";
import { materialClass } from "./agent-strict";
import { codeText } from "./engine/codes";
import { tr } from "./i18n";
import { densityClass, densityInfo, gradeDensity, openMaterial, type MassSource } from "./mass-model";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss");

/** anglické a německé názvy tříd materiálu → id (hustota) */
const ALIASES: Record<string, string> = Object.fromEntries(
  (
    [
      ["ocel", "steel", "stahl", "mild steel", "baustahl"],
      ["nerez", "stainless", "stainless steel", "inox", "edelstahl", "rostfrei", "nirosta"],
      ["hlinik", "aluminium", "aluminum", "alu", "alloy"],
      ["mosaz", "brass", "messing"],
      ["med", "copper", "kupfer"],
      ["titan", "titanium"],
      ["pom", "plastic", "plast", "kunststoff", "delrin", "acetal"],
      ["litina", "cast iron", "gusseisen", "guss"],
      ["pryz", "guma", "rubber", "gummi"],
    ] as const
  ).flatMap(([id, ...names]) => names.map((n) => [fold(n), id] as const)),
);

/** id třídy hustoty, je-li text třídou (id, popisek, první slovo popisku, anglický / německý název), jinak null */
export function knownMaterialId(text: string): string | null {
  const f = fold(text.trim());
  if (!f) return null;
  const hit = MATERIALS.find((m) => fold(m.id) === f || fold(m.label) === f || fold(m.label).split(" ")[0] === f || ALIASES[f] === m.id);
  return hit?.id ?? null;
}

export type MaterialPatch = { material?: string; materialName?: string };

/**
 * Co zadání materiálu změní: `{ material }` (třída), `{ materialName, material }` (označení s rozpoznanou třídou) nebo
 * `{ materialName }` (jen označení – hustota zůstává). `known` = výsledek `knownMaterialId` (volající ho může mít).
 */
export function designationPatch(text: string, known: string | null = knownMaterialId(text)): MaterialPatch {
  const q = text.trim();
  if (known) return { material: known };
  const cls = materialClass(q);
  return cls ? { materialName: q, material: cls } : { materialName: q };
}

/**
 * Q26-14d: „?“ v poli materiálu je otevřená otázka (R23 – materiál dodá zákazník), ne označení materiálu: hustotu z něj nikdo
 * neodvozoval, proto žádné ⚠ `material.density-assumed`; hmotnost zůstává nepotvrzená a bod jde do K POTVRZENÍ.
 */
export const materialOpen = openMaterial;
/** řádek protokolu k materiálu „?“ (příkaz `materiál ?`, `výkres razítko materiál="?"`) */
export const materialOpenLine = (): string => tr("→ materiál „?“ = otevřená otázka (R23): hmotnost se neuvádí a bod zůstává K POTVRZENÍ, dokud materiál nedoplníte – materiál 1.2311 (třída z nabídky) nebo materiál \"C45\" (označení do razítka)");

export type MaterialNote = { code: "material.class" | "material.class-family" | "material.density-assumed" | "material.class-conflict"; args: (string | number)[]; /** hustota není jen předpoklad, ale neznámá – hmotnost se neuvede (vlna 27) */ unknown?: true };
/** text hlášky: u neznámé hustoty co zadat, jinak text kódu */
export const noteText = (n: MaterialNote): string => (n.unknown ? tr("materiál „{0}“: hustotu program nezná – hmotnost dílu je neznámá a součet sestavy neúplný; zadej hustota <g/cm³>, hmotnost <kg na kus>, nebo třídu (materiál ocel)", n.args[0]) : codeText(n.code, ...n.args));

/**
 * skupina třídy hustoty: podtřídy oceli v `MATERIALS` (1.2311, 1.2343, 1.1730 …) patří do skupiny „ocel“ – označení jiné
 * oceli proti nim NENÍ rozpor tříd (kolo 7b: dřív „ČSN 11 523 je třídy Ocel, hustota podle třídy 1.2311 … si odporují“)
 */
export const materialFamily = (id: string): string => (MATERIALS.some((x) => x.id === id) ? (materialClass(id) ?? id) : id);
/** rychlořezná ocel je ocel: s jinou třídou oceli rozdíl hustoty 3 %, ne odporující si označení (vlna 27) */
const steelOf = (id: string): string => (id === "hss" ? "ocel" : id);

/**
 * Hláška k označení materiálu dokumentu: třída rozpoznaná z označení = třída dokumentu → ℹ `material.class`; jinak ⚠
 * `material.density-assumed` (hustota podle třídy dokumentu je předpoklad). Bez označení null.
 */
export function designationNote(materialName: string | undefined, material: string | undefined): MaterialNote | null {
  const n = materialName?.trim();
  if (!n || materialOpen(n)) return null;
  const cls = MATERIALS.find((x) => x.id === densityClass({ material, materialName })) ?? MATERIALS[0];
  const of = materialClass(n);
  if (of === cls.id) return { code: "material.class", args: [n, `${cls.label} (${gradeDensity(cls.id, n)} g/cm³)`] };
  // označení oceli u podtřídy oceli (ČSN 11 523 × 1.2311): stejná skupina – hustota podle zvolené podtřídy, žádný rozpor (ℹ)
  if (of && steelOf(of) === steelOf(materialFamily(cls.id))) return { code: "material.class-family", args: [n, MATERIALS.find((x) => x.id === of)?.label ?? of, cls.label, cls.density] };
  // označení JINÉ rozpoznané třídy (ČSN 11 423 = ocel, třída dokumentu nerez – `materiál nerez` po označení, nabídka Materiál
  // v GUI): hustota podle třídy dokumentu odporuje označení v razítku – ⚠, nikdy tiše (vlna 22, bod 22g – kolo 7)
  const ofCls = of ? MATERIALS.find((x) => x.id === of) : undefined;
  if (ofCls) return { code: "material.class-conflict", args: [n, ofCls.label, cls.label, cls.density] };
  if (densityInfo({ material, materialName }).by === "unknown") return { code: "material.density-assumed", args: [n, "?", tr("neznámá")], unknown: true };
  return { code: "material.density-assumed", args: [n, cls.density, cls.label] };
}

/**
 * Hustota dílu je potvrzená (A10): bez označení (třída z nabídky) nebo označení rozpoznané jako tatáž třída. Volný text
 * („NEURČEN“, neznámé označení) nebo označení jiné třídy = hustota je jen předpoklad → výkres hmotnost neuvádí (pomlčka).
 */
export function densityConfirmed(doc: MassSource): boolean {
  if (doc.massEach || doc.density) return true; // zadal ji člověk (vlna 27)
  if (materialOpen(doc.materialName)) return false;
  const n = designationNote(doc.materialName, doc.material);
  return !n || n.code === "material.class";
}

/**
 * Dokument po výběru TŘÍDY (příkaz `materiál ocel`, nabídka Materiál): zruší vlastní hustotu – platí poslední zadání. Zůstane-li
 * v razítku označení, ze kterého se třída nepozná (Hardox 400), je hustota zvolené třídy výslovná → zapíše se jako vlastní.
 */
export function withClass<T extends MassSource>(doc: T, id: string): T {
  const next = { ...doc, material: id };
  delete next.density;
  const name = doc.materialName?.trim();
  if (name && !materialOpen(name) && !materialClass(name)) next.density = MATERIALS.find((x) => x.id === id)?.density;
  return next;
}

/** dokument (díl) po zadání materiálu – prázdný text nebo popisek současné třídy = bez označení (pole GUI) */
export function withDesignation<T extends MassSource & { material: string }>(doc: T, text: string): T {
  const t = text.trim();
  const cur = MATERIALS.find((x) => x.id === doc.material);
  if (!t || (cur && t === cur.label)) {
    if (doc.materialName === undefined) return doc;
    const { materialName: _n, ...rest } = doc;
    void _n;
    return rest as T;
  }
  const p = designationPatch(t);
  const next = { ...doc, ...(p.material ? { material: p.material } : {}) } as T;
  if (p.materialName) next.materialName = p.materialName;
  else delete next.materialName;
  if (p.material) delete next.density; // třída z označení je novější zadání než vlastní hustota
  return next;
}

/**
 * Díly dokumentu, jejichž označení v razítku patří jiné třídě, než podle které se počítá hustota (⚠ material.class-conflict):
 * díl sám, u sestavy díly komponent (i v podsestavách, každý díl jednou). Pro `stav`, kusovník (text i panel GUI) a export
 * výkresu / kusovníku – konflikt se dřív hlásil jen na řádku příkazu `materiál` a pod polem GUI (kolo 7b, bod 22g).
 */
export function materialConflicts(doc: { kind?: string; name: string; material?: string; materialName?: string; massEach?: number; density?: number; components?: readonly { source: { kind: string; doc?: unknown } }[] }): { part: string; note: MaterialNote }[] {
  const out: { part: string; note: MaterialNote }[] = [];
  const seen = new Set<string>();
  const visit = (d: typeof doc, depth: number) => {
    if (depth > 16) return;
    if (d.kind === "assembly") {
      for (const c of d.components ?? []) if ((c.source.kind === "part" || c.source.kind === "asm") && c.source.doc) visit(c.source.doc as typeof doc, depth + 1);
      return;
    }
    // vlastní hmotnost kusu nebo hustota (katalogový díl jako obálka): třída se nepoužije, nemá co odporovat (vlna 27)
    if (d.massEach || d.density) return;
    const note = designationNote(d.materialName, d.material);
    const key = `${d.name}|${d.materialName}|${d.material}`;
    if (note?.code !== "material.class-conflict" || seen.has(key)) return;
    seen.add(key);
    out.push({ part: d.name, note });
  }
  visit(doc, 0);
  return out;
}

/** texty ⚠ material.class-conflict dokumentu: u sestavy s názvem dílu („díl „Deska A“: …“), u dílu text kódu */
export function materialConflictLines(doc: Parameters<typeof materialConflicts>[0]): { part: string; text: string }[] {
  return materialConflicts(doc).map((x) => ({ part: x.part, text: doc.kind === "assembly" ? tr("díl „{0}“: {1}", x.part, codeText("material.class-conflict", ...x.note.args)) : codeText("material.class-conflict", ...x.note.args) }));
}
