/**
 * Zadání větou (cs / en / de) → strukturovaný díl (vlna 28, AG28-01). Údaje čte táž čtečka, kterou `předat` porovnává model
 * se zadáním (w25a21/brief-facts.ts), tady se jen přiřadí tvaru. Zásada R23: číslo nebo prvek zadání, který se do dílu
 * nedostal, se nikdy nezamlčí ani neodhadne – vrátí se v `missing` a díl se nestaví.
 */
import { tr } from "../i18n";
import { briefFacts, briefTokens, fold, type BriefHole } from "../w25a21/brief-facts";
import { pairPitch, symPositions } from "../w25a21/brief-layout";
import { briefNormalize } from "../w25a21d/brief-normalize";
import { briefMaterialKind, briefMaterials } from "../w25a21f/brief-material";
import { briefFits, type BriefFit } from "../w25a21f/brief-tol";
import { bendOf, briefBores } from "./brief-derived";
import { shaftEnds } from "./geom-phrases";
import { generalOfBrief } from "./no-drawing";
import { briefPhrases, briefPhrasesNoted } from "./phrases";
import { readSentence, unknownWords } from "../w28vety/frame";
import { cleanText, type HoleSpec, type PartSpec, type Vec } from "./task-spec";

export type BriefRead = { part: PartSpec | null; /** co se nepřečetlo (prázdné = díl je celý ze zadání) */ missing: string[]; /** obvyklé výklady, které zadání neříká výslovně */ assumed: string[]; /** větu přečetl w28vety celou: díl má i drsnosti, tolerance ploch a obecnou toleranci */ whole?: true };

const N = String.raw`(\d+(?:[.,]\d+)?)`;
const num = (s: string) => Number(s.replace(",", "."));
const fmt = (v: number) => String(Math.round(v * 1000) / 1000).replace(".", ",");
const eq = (a: number, b: number) => Math.abs(a - b) <= 0.011;
const OF = String.raw`\s*(?:je\s+|=\s*|of\s+|von\s+|:\s*)?`;
const grab = (t: string, re: string): number | undefined => {
  const m = new RegExp(re, "u").exec(t);
  const v = m?.slice(1).find((x) => x !== undefined);
  return v === undefined ? undefined : num(v);
};

const SHAPES: [PartSpec["shape"], RegExp][] = [
  ["shaft", /\b(?:hridel\w*|(?:valcov\w*\s+)?kolik\w*|dowels?\s+pins?|zylinderstift\w*|passstift\w*|shaft\w*|\w*welle\w*|cep\w*|pin|pins|bolzen|spindle|spindel)\b/u],
  ["tube", /\b(?:trubk\w*|pouzdr\w*|tube|sleeve|bush\w*|\w*rohr|\w*buchse|\w*hulse|krouz\w*|\w*ring|spacer\w*)\b/u],
  ["disc", /\b(?:kryt\w*\s+kruhov\w*|kruhov\w*\s+kryt\w*|round\s+cover|circular\s+cover|runder\s+deckel|circular\s+plate|round\s+plate|kruhova\s+deska|runde\s+platte|deckel|prirub\w*|kotouc\w*|podlozk\w*|vick\w*|vik[oa]|washers?|flange|\w*flansch|disc|disk|\w*scheibe|valec|cylinder|zylinder|rondel\w*)\b/u],
  ["plate", /\b(?:flat\s+bar|flachst\w*|ploch\w+\s+tyc\w*|plochac\w*|desk\w*|\w*plate|\w*platte|kvadr\w*|hranol\w*|block|blok\w*|quader|lista|listy|leiste|kostk\w*|cube|wurfel)\b/u],
];
const KIND_NAME: Record<string, string> = { hlinik: "hliník", nerez: "nerez", mosaz: "mosaz", med: "měď", titan: "titan" };
/** prvky, které strukturovaný díl neumí – bez nich by výsledek nebyl podle zadání */
const UNSUPPORTED = /\b(?:drazk\w*|slots?|grooves?|nut(?:en)?|keyways?|passfeder\w*|per[oa]|zebr\w*|ribs?|rippen?|ozuben\w*|gears?|zahnrad\w*|kuzel\w*|taper\w*|cones?|konisch\w*|kegel\w*|zapich\w*|undercut\w*|freistich\w*|osazen\w*|vyrez\w*|cutouts?|ausschnitt\w*|skorepin\w*|ovaln\w*|sestav\w*|assembly|baugruppe\w*|svar\w*|weld\w*|schweiss\w*|zavitov\w*\s+tyc\w*|sestihran\w*|hexagon\w*|sechskant\w*|rozvin\w*|vlozk\w*)\b/u;

function holeOf(h: BriefHole, p: PartSpec, i: number, out: BriefRead): HoleSpec | null {
  const name = h.thread ?? `Ø${fmt(h.d)}`;
  const spec: HoleSpec = h.thread ? { thread: h.thread } : { diameter: h.d };
  // „skrz“ u díry platí i tehdy, když je ve větě hloubka jiného prvku (kapsy)
  const depth = h.tdepth ?? (h.through ? undefined : h.depth);
  if (h.ddepth !== undefined) out.missing.push(tr("díra {0}: hloubku vrtání zvlášť zadej příkazem MCADu (pole script)", name));
  if (depth !== undefined) spec.depth = depth;
  else if (!h.through) out.assumed.push(tr("díra {0} je skrz (zadání hloubku neuvádí)", name));
  if (h.cb) {
    if (h.cb.d === undefined || h.cb.depth === undefined) out.missing.push(tr("díra {0}: zahloubení potřebuje průměr i hloubku", name));
    else spec.counterbore = { diameter: h.cb.d, depth: h.cb.depth };
  }
  const round = p.shape === "disc" || p.shape === "tube";
  const [L, W] = [p.length ?? 0, p.width ?? 0];
  if (h.pcr !== undefined) {
    if (!h.n) out.missing.push(tr("díra {0}: chybí počet děr na roztečné kružnici", name));
    else if (!round) out.missing.push(tr("díra {0}: střed roztečné kružnice na desce zadání neuvádí – zadej positions", name));
    else return { ...spec, pitch_circle: { diameter: 2 * h.pcr, count: h.n, ...(h.ang !== undefined ? { start_angle: h.ang } : {}) } };
    return null;
  }
  const pitch = pairPitch(fold(h.text));
  // plech: díra na svislém rameni má polohy (y; z)
  if (p.shape === "sheet_angle" && h.pos.length) spec.leg = /\bsvisl\w*/u.test(fold(h.text)) ? "height" : "length";
  let at: Vec[] = h.pos;
  if (!at.length && (h.sym || pitch)) {
    if (!h.sym) out.assumed.push(tr("díry {0} s roztečí {1} × {2} leží souměrně ke středu desky (zadání polohu neuvádí)", name, fmt(pitch![0]), fmt(pitch![1])));
    at = symPositions(h.sym ?? { pitch: pitch! }, round ? 0 : L / 2, round ? 0 : W / 2)[0];
  } else if (!at.length && h.edge && !round) {
    const ex = h.edge.x[0];
    const ey = h.edge.y[0];
    if (ex && ey && ex.side === "any" && ey.side === "any" && h.n === 4) at = [[ex.v, ey.v], [L - ex.v, ey.v], [ex.v, W - ey.v], [L - ex.v, W - ey.v]];
    else if (ex && ey && ex.side !== "any" && ey.side !== "any" && (h.n ?? 1) === 1) at = [[ex.side === "lo" ? ex.v : L - ex.v, ey.side === "lo" ? ey.v : W - ey.v]];
  } else if (!at.length && (h.center || (round && i === 0)) && (h.n ?? 1) === 1) at = [round ? [0, 0] : [L / 2, W / 2]];
  if (!at.length) out.missing.push(tr("díra {0}: zadání neurčuje polohu („{1}“)", name, h.text));
  else if (h.n !== null && h.n !== at.length) out.missing.push(tr("díra {0}: {1} poloh, ale {2} kusů", name, at.length, h.n));
  else return { ...spec, positions: at };
  return null;
}

/** stejné díry na obou ramenech čtečka slévá do jedné skupiny – úseky „na … rameni 2× díra …“ se zase rozdělí */
function byLeg(h: BriefHole): BriefHole[] {
  const parts = h.text.split(/;\s*(?=na\s+(?:svislém|vodorovném)\s+rameni\s)/u);
  const counts = parts.map((t) => Number(/rameni (\d+)×/u.exec(t)?.[1]));
  if (parts.length < 2 || counts.reduce((x, v) => x + v, 0) !== h.pos.length) return [h];
  let k = 0;
  return parts.map((text, i) => ({ ...h, text, n: counts[i], pos: h.pos.slice(k, (k += counts[i])) }));
}

/** čísla použitá v díle (i počty a polohy) – proti nim se kontroluje, že zadání nezůstalo nepřečtené */
function usedNumbers(v: unknown, out: number[] = []): number[] {
  if (typeof v === "number") out.push(v);
  else if (typeof v === "string") for (const m of v.matchAll(/\d+(?:[.,]\d+)?/g)) out.push(num(m[0]));
  else if (Array.isArray(v)) v.forEach((x) => usedNumbers(x, out));
  else if (v && typeof v === "object") Object.values(v).forEach((x) => usedNumbers(x, out));
  return out;
}

export function readBrief(brief: string): BriefRead {
  const whole = readSentence(brief);
  if (whole) {
    // jen druh („mosaz“) dostane model kvůli hmotnosti, jakost doplní člověk
    const kind = whole.part.material ? undefined : KIND_NAME[briefMaterialKind([brief]) ?? ""];
    if (kind) whole.part.material = kind;
  }
  if (whole) return { part: whole.part, missing: whole.missing, assumed: whole.assumed, whole: true };
  const out: BriefRead = { part: null, missing: [], assumed: [] };
  const norm = briefNormalize(brief).text;
  const ft = fold(norm).replace(/ø/g, "Ø");
  const facts = briefFacts([brief]);
  const used: number[] = [];
  for (const x of facts.ambiguous ?? []) out.missing.push(tr("nejednoznačné zadání: {0}", x.options.join(" / ")));
  for (const x of facts.unitQ ?? []) out.missing.push(tr("jednotka čísel {0} není jasná", x.nums.join(", ")));

  out.assumed.push(...briefPhrasesNoted(brief).notes);

  const bend = bendOf([brief]);
  // ne facts.tuples: tam se stejné rozměry slévají a hřídel Ø30 × 50, Ø45 × 20, Ø30 × 50 by přišel o třetí úsek
  const tuples = briefTokens(norm).tuples;
  const triples = tuples.filter((t) => t.vals.length === 3 && t.vals.every((v) => !v.dia));
  const steps = tuples.filter((t) => t.vals.length === 2 && t.vals[0].dia && !t.vals[1].dia).map((t) => ({ diameter: t.vals[0].v, length: t.vals[1].v }));
  // „osazený hřídel“ s vypsanými úseky je obyčejný hřídel
  const un = UNSUPPORTED.exec(steps.length > 2 ? ft.replace(/\bosazen\w*/gu, " ") : steps.length > 1 ? ft.replace(/\bosazen(?:y|a|e|eho|ou)\s+(?=hrid|cep)|(?<=\b(?:hridel\w*|cep\w*)\s+)osazen(?:y|a|e)\b/gu, " ") : ft);
  if (un) out.missing.push(tr("„{0}“ – tento prvek ze zadání větou nepostavím", un[0]));
  const words = [...ft.matchAll(new RegExp(String.raw`Ø\s*${N}\s*(?:mm\s*)?(?:,?\s*)(?:delk\w*|dl\.?|length|long|lange|lang)${OF}${N}`, "gu"))].map((m) => ({ diameter: num(m[1]), length: num(m[2]) }));
  const first = SHAPES.map(([s, re]) => ({ s, at: re.exec(ft)?.index ?? Infinity })).sort((a, b) => a.at - b.at)[0];
  // „spacer block 45 × 45 × 30“: tři rozměry bez Ø jsou kvádr, i když první slovo znamená kroužek nebo kotouč; stejně podložka s dírami v polohách x; y
  const boxed = triples.length === 1 && (first.s === "tube" || first.s === "disc") && !steps.length && (SHAPES[3][1].test(ft) || facts.holes.some((h) => h.pos.length > 0));
  const shape: PartSpec["shape"] | null = bend ? "sheet_angle" : boxed ? "plate" : first.at < Infinity ? first.s : triples.length === 1 ? "plate" : null;
  if (!shape) {
    out.missing.push(tr("tvar dílu ze zadání nepoznám – pošli ho v poli part (shape) nebo script"));
    return out;
  }
  const lenW = grab(ft, String.raw`(?<!zavit\w{0,3}\s+m\d{1,3}\s+)(?<!celkova\s)\b(?:delk\w*|dl\.?|length|lange)${OF}${N}`) ?? grab(ft, String.raw`${N}\s*(?:mm\s+)?(?:long|lang)\b`);
  const thickW = grab(ft, String.raw`\b(?:tloustk\w*|tl\.?|thick(?:ness)?|dicke|vysk\w*|height|hohe)${OF}${N}`) ?? grab(ft, String.raw`${N}\s*(?:mm\s+)?(?:thick|dick)\b`);
  const part: PartSpec = { shape };
  if (shape === "sheet_angle") {
    // „úhelník 70 × 50 × 40“ = ramena a šířka
    const pair = tuples.find((t) => t.vals.length === 2 && t.vals.every((v) => !v.dia)) ?? triples[0];
    const w = pair?.vals[2]?.v ?? grab(ft, String.raw`\b(?:sirk\w*|width|breite)${OF}${N}`) ?? grab(ft, String.raw`${N}\s*(?:mm\s+)?(?:wide|breit)\b`) ?? lenW;
    Object.assign(part, { thickness: bend!.t, bend_radius: bend!.r, ...(pair ? { length: pair.vals[0].v, height: pair.vals[1].v } : {}), ...(w !== undefined ? { width: w } : {}) });
    if (!pair) out.missing.push(tr("úhelník: chybí délky ramen (60 × 40)"));
    if (w === undefined) out.missing.push(tr("úhelník: chybí šířka plechu"));
  } else if (shape === "plate") {
    const t = triples[0];
    const pair = tuples.find((x) => x.vals.length === 2 && x.vals.every((v) => !v.dia));
    const cube = grab(ft, String.raw`\b(?:kostk\w*|cube|wurfel)\s*${N}`);
    if (triples.length > 1) out.missing.push(tr("zadání má víc těles ({0}) – pošli díly v poli parts", triples.map((x) => x.text).join(", ")));
    if (t) Object.assign(part, { length: t.vals[0].v, width: t.vals[1].v, thickness: t.vals[2].v });
    else if (pair && thickW !== undefined) Object.assign(part, { length: pair.vals[0].v, width: pair.vals[1].v, thickness: thickW });
    else if (cube !== undefined) Object.assign(part, { length: cube, width: cube, thickness: cube });
    else out.missing.push(tr("deska: chybí rozměry délka × šířka × tloušťka"));
  } else if (shape === "shaft") {
    if (shaftEnds(briefPhrases(brief)).open) out.missing.push(tr("hřídel: u osazení na konci není jasné, zda je délka hřídele celková – napiš celkovou délku nebo všechny úseky (Ø × délka) zleva doprava"));
    const seg = steps.length ? steps : words;
    if (seg.length) part.segments = seg;
    else {
      const d = facts.toks.find((x) => x.role === "dia")?.v;
      if (d !== undefined && lenW !== undefined) part.segments = [{ diameter: d, length: lenW }];
      else out.missing.push(tr("hřídel: chybí úseky (průměr × délka)"));
    }
    const total = grab(ft, String.raw`\b(?:celkov\w*\s+delk\w*|total\s+length|overall\s+length|gesamtlange)${OF}${N}`);
    if (total !== undefined && part.segments) {
      const sum = part.segments.reduce((a, s) => a + s.length, 0);
      if (!eq(sum, total)) out.missing.push(tr("celková délka {0} nesedí se součtem úseků {1}", fmt(total), fmt(sum)));
      used.push(total);
    }
  } else {
    const dias = facts.toks.filter((x) => x.role === "dia").map((x) => x.v);
    if (shape === "tube") {
      const pair = [...new Set(dias)].sort((a, b) => b - a);
      const len = lenW ?? steps[0]?.length ?? thickW;
      if (pair.length !== 2 || len === undefined) out.missing.push(tr("trubka / pouzdro: potřebuji vnější Ø, vnitřní Ø a délku"));
      else Object.assign(part, { diameter: pair[0], inner_diameter: pair[1], length: len });
    } else {
      const d = steps[0]?.diameter ?? dias[0];
      const t = steps[0]?.length ?? thickW ?? lenW;
      if (d === undefined || t === undefined) out.missing.push(tr("kotouč / příruba: chybí průměr nebo tloušťka"));
      else Object.assign(part, { diameter: d, thickness: t });
      const inner = briefBores(ft);
      if (inner.length === 1 && d !== undefined && inner[0] < d) part.holes = [{ diameter: inner[0], positions: [[0, 0]] }];
      const hub = new RegExp(String.raw`\b(?:naboj\w*|hub|nabe)\s*(?:o\s+|s\s+)?Ø\s*${N}\s*(?:mm\s*)?(?:[×x*]|,?\s*(?:vysk\w*|height|hohe|h)${OF})\s*${N}`, "u").exec(ft);
      if (hub) part.hub = { diameter: num(hub[1]), height: num(hub[2]) };
      else if (/\b(?:naboj\w*|hub|nabe)\b/u.test(ft)) out.missing.push(tr("náboj: chybí průměr nebo výška nad kotoučem"));
      if (steps.length > (hub ? 2 : 1)) out.missing.push(tr("zadání má víc válců ({0}) – pošli je v poli part nebo script", steps.map((s) => `Ø${fmt(s.diameter)} × ${fmt(s.length)}`).join(", ")));
      if (facts.totalHeight !== undefined && part.thickness !== undefined) {
        if (!eq(part.thickness + (part.hub?.height ?? 0), facts.totalHeight)) out.missing.push(tr("celková výška {0} nesedí s tloušťkou a nábojem", fmt(facts.totalHeight)));
        used.push(facts.totalHeight);
      }
    }
  }

  // sražení a zaoblené rohy
  const chamfer = grab(ft, String.raw`\b(?:sraz\w*|hrany(?=\s+\d+(?:[.,]\d+)?\s*[×x*]\s*45)|chamfer\w*|fasen?|break\s+(?:all\s+)?edges?|kanten\s+(?:gebrochen|brechen|fasen))(?:\s+(?:vsech\s+|vnejsich\s+|all\s+|outer\s+|edges?|hran\w*|cel\w*|koncu|alle\s+|kanten|on\s+both\s+ends|ends))*${OF}(?:by\s+|to\s+|o\s+|mit\s+)?${N}`) ?? grab(ft, String.raw`${N}\s*(?:mm\s*)?(?:[×x*]\s*45\s*°?\s*)?(?:chamfer|fase)`);
  if (chamfer !== undefined && chamfer > 0) {
    part.chamfer = chamfer;
    used.push(45);
    if (/(?<![\p{L}])(?:horni\w*|top|obere\w*|spodni\w*|bottom|untere\w*)\s+(?:hran\w*|edges?|kanten?)/u.test(ft)) out.missing.push(tr("sražení jen na některých hranách ze zadání větou nepostavím – zadej ho příkazem v poli script"));
  } else if (facts.kinds.has("chamfer")) out.missing.push(tr("sražení: chybí velikost"));
  const corner = grab(ft, String.raw`\b(?:roh\w*|corners?|ecken?)\s*(?:zaobl\w*\s*|rounded\s*|radius\s*|polomer\w*\s*|s\s+|with\s+|mit\s+)*r?\s*${N}`) ?? grab(ft, String.raw`\br\s*${N}\s*(?:mm\s*)?(?:v\s+|na\s+|in\s+|at\s+)?(?:the\s+)?(?:roh\w*|corners?|ecken?)`);
  if (corner !== undefined && shape === "plate") part.corner_radius = corner;
  else if ((facts.kinds.has("fillet") && !bend) || corner !== undefined) out.missing.push(tr("zaoblení: ze zadání nejde určit hrana – zadej corner_radius nebo pole script"));

  // díry; závit hřídele bez polohy je vnější
  // „čep Ø18 h6“ je průměr hřídele s uložením, ne díra
  const own = (h: BriefHole) => shape === "shaft" && !h.thread && !!part.segments?.some((x) => eq(x.diameter, h.d)) && !/\b(?:dir|otvor|vrt|hole|bore|bohrung)/u.test(fold(h.text));
  const holes = facts.holes.flatMap(shape === "sheet_angle" ? byLeg : (h) => [h]).filter((h) => !own(h) && !(shape === "tube" && !h.thread && !h.pos.length && h.pcr === undefined));
  holes.forEach((h, i) => {
    if (shape === "shaft") {
      const len = grab(fold(h.text), String.raw`(?:delk\w*|length|lange|long)${OF}${N}`) ?? grab(ft, String.raw`${fold(h.thread ?? "-")}\s*,?\s*(?:delk\w*|length|lange)${OF}${N}`) ?? h.tdepth ?? h.depth;
      const seg = part.segments ?? [];
      const ends = ([["left", seg[0]], ["right", seg[seg.length - 1]]] as const).filter(([, s]) => s && eq(s.diameter, h.d));
      if (!h.thread) out.missing.push(tr("díra {0} v hřídeli: pošli ji v poli script", `Ø${fmt(h.d)}`));
      else if (len === undefined) out.missing.push(tr("závit {0}: chybí délka", h.thread));
      else if (!ends.length) out.missing.push(tr("závit {0}: žádný konec hřídele nemá Ø{1}", h.thread, fmt(h.d)));
      else if (ends.length > 1 && seg.length > 1 && h.n !== 2) out.missing.push(tr("závit {0}: zadání neříká, na kterém konci", h.thread));
      else {
        if (ends.length > 1 && h.n !== 2) out.assumed.push(tr("závit {0} je na pravém konci (zadání konec neuvádí)", h.thread));
        const pick = h.n === 2 ? ends : ends.slice(-1);
        part.threads = [...(part.threads ?? []), ...pick.map(([end]) => ({ designation: h.thread!, length: len, end }))];
      }
      return;
    }
    const s = holeOf(h, part, i, out);
    if (s) part.holes = [...(part.holes ?? []), s];
    if (h.edge) used.push(...h.edge.x.map((x) => x.v), ...h.edge.y.map((y) => y.v));
    if (h.sym) used.push(...h.sym.pitch);
    used.push(...(pairPitch(fold(h.text)) ?? []), ...(h.n ? [h.n] : []));
  });
  if (shape === "sheet_angle" && !part.holes && /\b(?:dir[ayu]?|der|otvor\w*|holes?|\w*bohrung\w*)\b/u.test(ft)) out.missing.push(tr("díry v úhelníku: napiš, ve kterém rameni jsou, jak daleko od jeho konce a jak daleko od bočních hran"));
  for (const k of facts.pockets ?? []) {
    if (shape !== "plate" || k.depth === undefined) out.missing.push(tr("kapsa {0} × {1}: chybí hloubka nebo deska", fmt(k.a), fmt(k.b)));
    else {
      const mid = k.center || /\b(?:uprostred|ve\s+stredu|stredov\w*|central|centred|centered|in\s+the\s+(?:middle|centre|center)|mittig|in\s+der\s+mitte)\b/u.test(ft);
      if (!mid) out.missing.push(tr("kapsa {0} × {1}: zadání neurčuje polohu", fmt(k.a), fmt(k.b)));
      else part.pockets = [...(part.pockets ?? []), { length: k.a, width: k.b, depth: k.depth, center: [(part.length ?? 0) / 2, (part.width ?? 0) / 2] }];
    }
  }
  if (facts.kinds.has("pocket") && !facts.pockets?.length && !UNSUPPORTED.test(ft)) out.missing.push(tr("kapsa: chybí rozměry"));
  if (facts.kinds.has("shell")) out.missing.push(tr("„{0}“ – tento prvek ze zadání větou nepostavím", tr("skořepina")));

  const mats = briefMaterials([briefPhrases(brief)]);
  const word = MAT_W.exec(ft)?.[0].trim();
  if (mats.length === 1) part.material = mats[0].replace(/^(?=[1-8]\d{3}(?:-T\d+)?$)/, "EN AW-");
  else if (mats.length > 1) out.missing.push(tr("zadání má víc materiálů: {0}", mats.join(", ")));
  else if (word && /\d/.test(word)) {
    // označení, které MCAD nemá v tabulce (CuSn8), se vezme doslova ze zadání
    const last = word.split(/\s+/).at(-1)!;
    part.material = new RegExp(last.replace(/[^a-z0-9-]/gu, "."), "iu").exec(brief)?.[0] ?? last;
    used.push(...usedNumbers(part.material));
  }
  else if (word) {
    // jen druh („mosaz“): model dostane druh kvůli hmotnosti, jakost musí doplnit člověk
    const kind = KIND_NAME[briefMaterialKind([brief]) ?? ""];
    if (kind) part.material = kind;
    out.assumed.push(tr("materiál „{0}“ je bez označení jakosti", word));
  }
  else out.assumed.push(tr("materiál zadání neuvádí – razítko zůstane bez něj"));
  const { fits, lost } = fitsOfBrief(brief);
  for (const l of lost) out.missing.push(tr("uložení {0}: ze zadání nejde určit průměr", l));
  // dva stejné průměry s jiným uložením („Ø20 k6 × 30, Ø28 × 10, Ø20 h6 × 40“) – uložení patří úseku, ne průměru
  const twice = shape === "shaft" && part.segments ? fits.filter((f) => fits.some((x) => x !== f && eq(x.d, f.d))) : [];
  if (twice.length) {
    const own = [...briefPhrases(brief).matchAll(/[Ø⌀]\s*(\d+(?:[.,]\d+)?)\s*(?:mm\s*)?([a-z]{1,2}\d{1,2})?\s*[×x*]\s*\d/gu)];
    if (own.length === part.segments!.length && own.every((m, i) => eq(num(m[1]), part.segments![i].diameter)))
      part.segments = part.segments!.map((s, i) => (own[i][2] && twice.some((f) => f.fit === own[i][2]) ? { ...s, fit: own[i][2] } : s));
    else out.missing.push(tr("uložení {0}: ze zadání nejde určit úsek hřídele", twice.map((f) => `Ø${fmt(f.d)} ${f.fit}`).join(", ")));
  }
  const byDia = fits.filter((f) => !twice.includes(f));
  if (byDia.length) part.tolerances = byDia.map((f) => ({ diameter: f.d, fit: f.fit }));

  // nepřečtené číslo zadání (bez norem a materiálu) = díl by nebyl podle zadání
  used.push(...usedNumbers(part), ...usedNumbers(generalOfBrief(brief, part).faces));
  const left = [...new Set(briefTokens(norm).toks.map((x) => x.v))].filter((v) => v > 0 && !used.some((u) => eq(Math.abs(u), v)));
  // neznámé slovo se přizná; číslo u něj, které sedí jen na dopočtenou polohu, není přečtené
  const un0 = unknownWords(brief);
  // formát souboru a „na tisk“ díl nemění – člověk by hledal chybu, která není
  un0.words = un0.words.filter((w) => !PRINT_WORD.test(w));
  for (const x of un0.screws) if (part.holes?.some((h) => h.thread && x.replace(/\s/g, "").startsWith(h.thread))) out.missing.push(tr("„{0}“: má to být díra pro šroub, nebo závit? Napiš průměr díry, nebo „závit {0}“", x));
  if (un0.words.length && shape !== "sheet_angle") out.assumed.push(tr("slova zadání, která čtení věty nezná: {0} – zkontroluj, že díl odpovídá", un0.words.join(", ")));
  if (shape !== "sheet_angle") {
    const sure = usedNumbers({ ...part, holes: part.holes?.map((h) => ({ ...h, positions: undefined })) });
    const more = usedNumbers(generalOfBrief(brief, part).faces);
    for (const v of un0.near) if (v > 0 && !left.some((x) => eq(x, v)) && ![...sure, ...more].some((u) => eq(Math.abs(u), v))) left.push(v);
  }
  if (left.length) out.missing.push(tr("nepřečtená čísla zadání: {0}", left.map(fmt).join(", ")));
  out.part = part;
  return out;
}

/** materiál slovem („bronze CuSn8“, „nerez“) – když ho čtečka označení nezná, nesmí se tvrdit, že v zadání není */
const MAT_W = /\b(?:bronz\w*|mosaz\w*|brass|messing|hlinik\w*|alumini?um|dural\w*|nerez\w*|stainless(?:\s+steel)?|edelstahl|med|copper|kupfer|ocel\w*|steel|stahl|litin\w*|cast\s+iron|gusseisen|plast\w*|kunststoff|silon\w*|teflon\w*|polyamid\w*|material|werkstoff)(?:\s+(?=[a-z]{0,4}-?\d)[a-z0-9-]+)?|\b(?:cu(?:sn|zn|al)[a-z0-9]*|pa\s?6\w*|pom\w*|ptfe|peek)\b/u;
/** uložení ze zadání („Ø40 H7“ i „bore 40 H7“, „průměr 18 h6“); `lost` = značka u čísla, které průměr nedostalo */
export function fitsOfBrief(brief: string): { fits: BriefFit[]; lost: string[] } {
  const t = briefPhrases(brief).replace(/(?<!\p{L})(?:průměr\p{L}*|diameter|(?:au(?:ß|ss)en|innen)?durchmesser|dia\.?)\s+(?=\d)/giu, "Ø");
  const fits = briefFits([t]).filter((f) => !f.fit.includes("/"));
  const lost = [...t.matchAll(/(?<![\p{L}\d.,])(\d+(?:[.,]\d+)?)\s*(?:mm\s*)?((?:[E-HJKNPRS]|JS|[d-hjknprs]|js)(?:[5-9]|1[0-3]))(?![\p{L}\d.,-])/gu)].filter((m) => !fits.some((f) => eq(f.d, num(m[1])))).map((m) => `${m[1]} ${m[2]}`);
  return { fits, lost };
}
const PRINT_WORD = /^(?:stl|3mf|step|(?:3d-?)?print(?:ed|ing)?|(?:vy)?ti(?:sk|št)\p{L}*|(?:3d-?)?(?:ge)?druck\p{L}*)$/iu;
const NAME_STOP = /^(?:stl|3mf|step|sestav\p{L}*|assembly|baugruppe|vytvoř|vytvořte|außen|innen|s|z|a|an|i|the|with|mit|aus|made|of|on|ein|eine|einen|mi|me|mir|for|pro|für|need|want|please|prosím|bitte|potřebuji|potřebuju|chci|chceme|brauche|ich|wir|we|udělej|udělejte|vyrob|vyrobte|navrhni|nakresli|vymodeluj|připrav|create|make|design|model|draw|erstelle|konstruiere|zeichne|vnější|vnitřní|průměr|průměru|délka|délky|tloušťka|outer|inner|outside|inside|diameter|length|thickness|od|id|außendurchmesser|durchmesser|länge|dicke|lang)$/iu;
/** název dílu, když ho agent nedal: první slova zadání do prvního čísla */
export function nameFromBrief(brief: string): string {
  const m = /^[^\d,.:;Ø⌀()]+/u.exec(brief.trim());
  const w = cleanText(m?.[0] ?? "").split(" ").filter((x) => !NAME_STOP.test(x)).slice(0, 3).join(" ");
  return w ? w[0].toUpperCase() + w.slice(1) : "";
}
