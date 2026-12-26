/** Vlna 26, AU26-11 – texty kontroly vyrobitelnosti (panel, konzole, CLI, MCP): co, kde, proč a návrh opravy. */
import { cadLocale, tr } from "../i18n";
import { fmtNum, quote } from "../engine/protocol";
import type { Vec3 } from "../types";
import { DFM_LIMITS, type DfmCheckId, type DfmCheckResult, type DfmFinding, type DfmLimitKey, type DfmReport, type DfmTech, type DfmWhy } from "./dfm-types";

const n = (v: number | string | undefined, d = 2): string => (typeof v === "number" ? (Math.round(v * 10 ** d) / 10 ** d + 0).toLocaleString(cadLocale(), { maximumFractionDigits: d, useGrouping: false }) : (v ?? "–"));

export const techLabel = (t: DfmTech | "auto"): string =>
  ({ auto: tr("Podle dílu"), machining: tr("Obrábění"), wire: tr("Řezání drátem"), laser: tr("Laser"), sheet: tr("Ohýbaný plech"), print: tr("3D tisk") })[t];

export const checkLabel = (c: DfmCheckId): string =>
  ({
    "hole.deep": tr("Hluboké díry"),
    "hole.small": tr("Malé díry"),
    "hole.edge": tr("Díry blízko hrany nebo sebe"),
    "corner.sharp": tr("Vnitřní rohy bez rádiusu"),
    "corner.deep": tr("Hluboké kapsy s malým rádiusem"),
    "wall.thin": tr("Tenké stěny"),
    "thread.runout": tr("Výběh závitů"),
    "thread.deep": tr("Dlouhé závity"),
    "face.hidden": tr("Nedostupné plochy"),
    "wire.shape": tr("Tvar pro řezání drátem"),
    "wire.corner": tr("Vnitřní rohy pro drát"),
    "wire.start": tr("Otvory pro navlečení drátu"),
    "laser.shape": tr("Tvar pro laser"),
    "laser.thick": tr("Tloušťka pro laser"),
    "laser.hole": tr("Malé díry pro laser"),
    "laser.edge": tr("Můstky u děr"),
    "bend.radius": tr("Poloměry ohybů"),
    "bend.hole": tr("Díry u ohybů"),
    "bend.flange": tr("Délky lemů"),
    "print.wall": tr("Tenké stěny pro tisk"),
    "print.hole": tr("Malé díry pro tisk"),
    "print.overhang": tr("Převisy bez podpory"),
    tolerance: tr("Tolerance a technologie"),
  })[c];

export const limitLabel = (k: DfmLimitKey): string =>
  ({
    holeDepth: tr("Hloubka díry nejvýš (× průměr)"),
    holeMin: tr("Nejmenší díra"),
    holeEdge: tr("Materiál u díry nejméně (× průměr)"),
    wallMin: tr("Nejtenčí stěna"),
    cornerDepth: tr("Hloubka kapsy nejvýš (× průměr frézy)"),
    threadRunout: tr("Výběh závitu nejméně (× stoupání)"),
    threadDepth: tr("Délka závitu nejvýš (× průměr)"),
    wireRadius: tr("Vnitřní roh pro drát nejméně R"),
    wireStart: tr("Otvor pro navlečení nejméně Ø"),
    laserThick: tr("Tloušťka pro laser nejvýš"),
    laserHole: tr("Díra laserem nejméně (× tloušťka)"),
    laserEdge: tr("Můstek u díry nejméně (× tloušťka)"),
    bendRadius: tr("Vnitřní poloměr ohybu nejméně (× tloušťka)"),
    bendHole: tr("Díra od ohybu nejméně (× tloušťka)"),
    bendFlange: tr("Lem nejméně (× tloušťka + poloměr)"),
    printWall: tr("Nejtenčí tištěná stěna"),
    printHole: tr("Nejmenší tištěná díra"),
    printAngle: tr("Převis bez podpory nejméně (úhel od vodorovné)"),
    itMachining: tr("Nejpřesnější stupeň IT obráběním"),
    itWire: tr("Nejpřesnější stupeň IT drátem"),
    itLaser: tr("Nejpřesnější stupeň IT laserem"),
    itSheet: tr("Nejpřesnější stupeň IT ohýbáním"),
    itPrint: tr("Nejpřesnější stupeň IT tiskem"),
  })[k];

export const limitUnit = (k: DfmLimitKey): string => ({ x: "×", mm: "mm", deg: "°", it: "" })[DFM_LIMITS[k].unit];

export type DfmTextParts = { what: string; why: string; fix: string };

/** nález slovy: co je špatně, proč to vadí a jak to opravit */
export function findingText(f: DfmFinding, r: Pick<DfmReport, "limits" | "tech">): DfmTextParts {
  const v = f.v;
  const L = r.limits;
  switch (f.check) {
    case "hole.deep":
      return { what: tr("Díra Ø{0} hluboká {1} mm ({2}× průměr)", n(v.d), n(v.l), n(v.x, 1)), why: tr("běžný vrták drží směr a vynáší třísky asi do {0}× průměru; hlubší díra ubíhá a vrták se láme", n(L.holeDepth)), fix: v.through ? tr("zvětšit průměr, odlehčit díru zahloubením, vrtat z obou stran, nebo počítat s hlubokým vrtáním") : tr("zkrátit nebo zvětšit díru, případně počítat s hlubokým vrtáním") };
    case "hole.small":
      return { what: tr("Díra jen Ø{0}", n(v.d)), why: tr("pod Ø{0} se vrták snadno láme a díra je drahá", n(L.holeMin)), fix: tr("zvětšit díru, nebo ji nechat vyjiskřit") };
    case "print.hole":
      return { what: tr("Díra jen Ø{0}", n(v.d)), why: tr("tištěná díra pod Ø{0} se zalévá", n(L.printHole)), fix: tr("zvětšit díru, nebo ji po tisku vyvrtat") };
    case "hole.edge":
      return v.other === "hole"
        ? { what: tr("Mezi dírami zbývá jen {0} mm (menší díra Ø{1})", n(v.t), n(v.d)), why: tr("stěna pod {0} mm se při vrtání protrhne nebo vyboulí", n(v.need)), fix: tr("díry posunout od sebe nebo zmenšit") }
        : { what: tr("Díra Ø{0} má do okraje jen {1} mm", n(v.d), n(v.t)), why: tr("stěna pod {0} mm se při vrtání protrhne nebo vyboulí", n(v.need)), fix: tr("díru posunout dál od okraje nebo zmenšit") };
    case "laser.edge":
      return { what: tr("Můstek u díry Ø{0} jen {1} mm", n(v.d), n(v.t)), why: tr("můstek užší než {0} mm se při řezání přehřeje a zkroutí", n(v.need)), fix: tr("díru posunout nebo zmenšit") };
    case "corner.sharp":
      return v.kind === "vertex"
        ? { what: tr("Vnitřní kout tří ploch bez rádiusu"), why: tr("fréza je kulatá, ostrý kout nevyrobí z žádné strany"), fix: tr("zaoblit aspoň hranu ve směru osy frézy, nebo počítat s hloubicím jiskřením") }
        : { what: tr("Vnitřní roh bez rádiusu, délka {0} mm", n(v.l)), why: tr("fréza je kulatá a v rohu vždy nechá svůj poloměr"), fix: tr("zaoblit roh, doporučený rádius od R{0}; když musí být ostrý, vyrobit ho drátem nebo jiskřením", n(v.need)) };
    case "corner.deep":
      return { what: tr("Rádius R{0} v kapse hluboké {1} mm ({2}× průměr frézy)", n(v.r), n(v.l), n(v.x, 1)), why: tr("fréza vyložená víc než {0}× průměr se chvěje a láme", n(L.cornerDepth)), fix: tr("zvětšit rádius aspoň na R{0}, nebo zmenšit hloubku", n(v.need)) };
    case "wall.thin":
      return { what: tr("Stěna tenká {0} mm", n(v.t)), why: tr("stěna pod {0} mm se při obrábění ohýbá a chvěje", n(L.wallMin)), fix: tr("zesílit stěnu nebo ji podepřít žebrem") };
    case "print.wall":
      return { what: tr("Stěna tenká {0} mm", n(v.t)), why: tr("stěnu pod {0} mm tiskárna neudrží celistvou", n(L.printWall)), fix: tr("zesílit stěnu") };
    case "thread.runout":
      return v.kind === "shaft"
        ? { what: tr("Závit {0} končí {1} mm od osazení", n(v.thread), n(v.rest)), why: tr("závitové očko nebo nůž potřebuje výběh aspoň {0} mm", n(v.need)), fix: tr("přidat zápich nebo závit zkrátit") }
        : { what: tr("Pod závitem {0} zbývá {1} mm díry", n(v.thread), n(v.rest)), why: tr("závitník potřebuje na náběh a třísky aspoň {0} mm", n(v.need)), fix: tr("prohloubit předvrtanou díru nebo zkrátit závit") };
    case "thread.deep":
      return { what: tr("Závit {0} dlouhý {1} mm ({2}× průměr)", n(v.thread), n(v.l), n(v.x, 1)), why: tr("spoj už od 2–3× průměru nesílí a dlouhý závitník se láme"), fix: tr("závit zkrátit, zbytek díry odlehčit na větší průměr") };
    case "face.hidden":
      return v.kind === "cavity"
        ? { what: tr("Uzavřená dutina ({0} ploch)", n(v.faces)), why: tr("dovnitř se nástroj nedostane a u tisku v ní zůstane prášek nebo podpory"), fix: tr("dutinu otevřít, nebo díl rozdělit") }
        : v.kind === "undercut"
          ? { what: tr("Zapuštěné plochy ({0})", n(v.faces)), why: tr("rovný nástroj na ně z žádné strany přímo nedosáhne"), fix: tr("počítat s T-frézou, zápichovým nožem nebo jiskřením, případně tvar otevřít") }
          : { what: tr("Nedostupné plochy ({0})", n(v.faces)), why: tr("z žádného zkoušeného směru na ně není vidět"), fix: tr("tvar otevřít, díl rozdělit, nebo počítat s jiskřením") };
    case "wire.shape":
      return { what: tr("{0} ploch nejde vyříznout drátem v jednom směru", n(v.faces)), why: tr("drát prochází celým dílem, neudělá slepou kapsu ani osazení"), fix: tr("tyto plochy obrobit jinak, nebo díl rozdělit") };
    case "laser.shape":
      return { what: tr("{0} ploch nejde vyříznout laserem", n(v.faces)), why: tr("laser řeže jen kolmo skrz desku stejné tloušťky"), fix: tr("tyto plochy obrobit po řezání, nebo díl rozdělit") };
    case "wire.corner":
      return { what: tr("Vnitřní roh R{0}", n(v.r)), why: tr("drát s jiskrovou mezerou nechá nejméně R{0}", n(v.need)), fix: tr("zaoblit roh aspoň na R{0}, nebo ho odlehčit dírkou", n(v.need)) };
    case "wire.start":
      return { what: tr("Otvor pro navlečení jen Ø{0}", n(v.d)), why: tr("do otvoru pod Ø{0} se drát těžko navléká", n(L.wireStart)), fix: tr("otvor zvětšit, nebo ho předem vyjiskřit") };
    case "laser.thick":
      return { what: tr("Tloušťka {0} mm", n(v.t)), why: tr("běžný laser řeže ocel asi do {0} mm", n(L.laserThick)), fix: tr("řezat drátem, vodou nebo plazmou, případně zmenšit tloušťku") };
    case "laser.hole":
      return { what: tr("Díra Ø{0} v tloušťce {1} mm", n(v.d), n(v.t)), why: tr("díru menší než Ø{0} laser propálí nepřesně", n(v.need)), fix: tr("díru zvětšit, nebo ji po řezání vyvrtat") };
    case "bend.radius":
      return { what: tr("Vnitřní poloměr ohybu R{0} na tloušťce {1} mm", n(v.r), n(v.t)), why: tr("při menším poloměru než R{0} může plech na vnější straně prasknout", n(v.need)), fix: tr("zvětšit poloměr aspoň na R{0}", n(v.need)) };
    case "bend.hole":
      return { what: tr("Díra Ø{0} začíná jen {1} mm od ohybu", n(v.d), n(v.gap)), why: tr("díra blíž než {0} mm od začátku ohybu se protáhne", n(v.need)), fix: tr("díru posunout, vrtat ji až po ohnutí, nebo přidat odlehčovací výřez") };
    case "bend.flange":
      return { what: tr("Lem dlouhý jen {0} mm", n(v.l)), why: tr("lem kratší než {0} mm neleží na obou hranách ohýbací matrice", n(v.need)), fix: tr("lem prodloužit, nebo ho po ohnutí odříznout") };
    case "print.overhang":
      return { what: tr("Převis {0}° od vodorovné", n(v.a, 0)), why: tr("pod {0}° se vrstva bez podpory propadá (díl se tiskne tak, jak stojí, směrem +Z)", n(L.printAngle, 0)), fix: tr("díl otočit, plochu zkosit, nebo počítat s podporami") };
    case "tolerance":
      return { what: v.size ? tr("Tolerance {0} na rozměru {1} mm je stupeň IT{2}", n(v.text), n(v.size, 3), n(v.it)) : tr("Tolerance {0} je stupeň IT{1}", n(v.text), n(v.it)), why: tr("technologie „{0}“ běžně dosáhne nejlépe IT{1}", techLabel(r.tech), n(v.limit)), fix: tr("toleranci uvolnit, nebo počítat s dokončením (broušení, vystružení, obrobení)") };
  }
}

export const whyText = (w: DfmWhy): string =>
  ({
    freeform: tr("{0} volných ploch kontrola neposoudila", n(w.v)),
    faces: tr("díl má příliš mnoho ploch ({0}), kontrola tvaru se neprovedla", n(w.v)),
    mesh: tr("tvar dílu nejde celý změřit"),
    weld: tr("díl má svary, posuďte jednotlivé části před svařením"),
    "thread-depth": tr("{0}: není zadaná hloubka závitu", n(w.v)),
    "thread-pos": w.v === undefined ? tr("závit nejde spojit s dírou v modelu") : tr("{0}: závit nejde spojit s plochou v modelu", n(w.v)),
    "thread-model": tr("{0}: vymodelovaný závit kontrola neposuzuje", n(w.v)),
    "tol-size": tr("tolerance {0}: chybí rozměr nebo má neznámý zápis", n(w.v)),
    "sheet-t": tr("nejde určit tloušťku plechu"),
    bends: tr("díl má ohyby, laser řeže až rozvinutý plech"),
    "none-tol": "",
  })[w.code];

/** kde: čísla ploch a místo */
export function whereText(f: Pick<DfmFinding, "faces" | "at">): string {
  const fs = f.faces.slice(0, 6).map((i) => `F${i + 1}`).join(", ") + (f.faces.length > 6 ? ` +${f.faces.length - 6}` : "");
  const at = f.at ? tr("u {0}", (f.at as Vec3).map((x) => n(x, 1)).join("; ")) : "";
  return [fs, at].filter(Boolean).join(" · ");
}

/** krátký verdikt – nikdy „vyrobitelné“ */
export function verdictText(r: DfmReport): string {
  const und = r.checks.filter((c) => c.why?.length).length;
  const tail = und ? ` · ${tr("neurčeno u kontrol: {0}", und)}` : "";
  return (r.findings.length ? tr("Nálezů: {0}", r.findings.length) : tr("Kontrola nic nenašla")) + tail;
}

export const stateText = (c: DfmCheckResult): string => {
  const why = c.why?.map(whyText).filter(Boolean).join("; ");
  const s = c.state === "found" ? tr("nálezů {0}", c.n) : c.state === "none" ? tr("v dílu není co kontrolovat") : c.state === "undetermined" ? tr("neurčeno") : tr("nic nenalezeno");
  return why ? `${s} – ${why}` : s;
};

export const limitText = (k: DfmLimitKey, v: number): string => `${k} = ${n(v, 3)}${DFM_LIMITS[k].unit === "deg" || !limitUnit(k) ? "" : " "}${limitUnit(k)}${v !== DFM_LIMITS[k].def ? ` (${tr("výchozí {0}", n(DFM_LIMITS[k].def, 3))})` : ""}  ${limitLabel(k)}`;

/** výpis do konzole; první znak řádku nikdy není ⚠ ani ✗ – nález nic neblokuje a nehlásí se jako chyba */
export function reportLines(r: DfmReport, name: string): string[] {
  const out = [tr("Kontrola vyrobitelnosti „{0}“ – {1}: {2}", name, techLabel(r.tech), verdictText(r))];
  for (const f of r.findings) {
    const t = findingText(f, r);
    out.push(`  N${f.n} ${f.count > 1 ? `${f.count}× ` : ""}${t.what} · ${whereText(f)}`, `     ${tr("proč: {0}", t.why)}`, `     ${tr("návrh: {0}", t.fix)}`);
  }
  out.push(tr("Kontrolovalo se:"));
  for (const c of r.checks) out.push(`  ${checkLabel(c.id)}: ${stateText(c)}`);
  out.push(tr("Kontrola neposuzuje upnutí, tuhost, materiál ani cenu. Meze ukáže příkaz „vyrobitelnost meze“."));
  return out;
}

/** strojová část výpisu: stejná v cs/en/de */
export function reportKv(r: DfmReport): string {
  const cnt = (s: string) => r.checks.filter((c) => c.state === s).length;
  const val = (v: number | string) => (typeof v === "number" ? fmtNum(v, 3) : /^[\w.+-]+$/.test(v) ? v : quote(v));
  return [
    `tech=${r.tech}${r.auto ? " auto=1" : ""} checks=${r.checks.length} findings=${r.findings.length} clean=${cnt("clean")} none=${cnt("none")} undetermined=${r.checks.filter((c) => c.why?.length).length}`,
    ...r.findings.map((f) => `N${f.n} ${f.check}${f.count > 1 ? ` n=${f.count}` : ""}${f.faces.length ? ` faces=${f.faces.map((i) => `F${i + 1}`).join(",")}` : ""}${f.at ? ` at=${f.at.map((x) => fmtNum(x, 2)).join(",")}` : ""} ${Object.entries(f.v).map(([k, v]) => `${k}=${val(v)}`).join(" ")}`.trimEnd()),
    ...r.checks.filter((c) => c.why?.length).map((c) => `? ${c.id} ${c.why!.map((w) => w.code + (w.v !== undefined ? `:${String(w.v).replace(/\s+/g, "_")}` : "")).join(" ")}`),
    `checked=${r.checks.map((c) => c.id).join(",")}`,
  ].join("\n");
}
