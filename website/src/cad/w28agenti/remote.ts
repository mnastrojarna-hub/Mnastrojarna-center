/**
 * Nástroje podle výsledku ve vzdáleném MCP pluginu (vlna 28, AG28-03). Stejné názvy jako `mcad mcp` a CLI, ale server model
 * nepočítá: složí skript (týmž `plan` jako místní běh), ověří zápis a vrátí odkaz, na kterém ho MCAD v prohlížeči přepočítá.
 * Proto nikdy „hotovo“ – skutečný výsledek dá nástroj `stav`. Co potřebuje soubor z počítače, tu není (tools.ts LOCAL_ONLY).
 */
import { tr } from "../i18n";
import { OUTCOME_TEXT, outcomeSchema, type OutcomeTool } from "./names";
import { plan, slugOf, taskName, type TaskGoal, type TaskInput } from "./plan";
import { fixTypos } from "./repair";
import { SpecError, type PartSpec, type PlacedPart } from "./task-spec";

type Json = Record<string, unknown>;
type L = "cs" | "en" | "de";
export const REMOTE_OUTCOME = ["export_manufacturing_package", "create_3d_cad_model", "create_manufacturing_drawing", "create_assembly", "check_interferences", "simulate_mechanism", "repair_drawing"] as const satisfies readonly OutcomeTool[];
export type RemoteOutcome = (typeof REMOTE_OUTCOME)[number];
export const isRemoteOutcome = (n: string): n is RemoteOutcome => (REMOTE_OUTCOME as readonly string[]).includes(n);

/** co se s odkazem stane, musí vědět i ten, kdo nástroj jen vybírá (uložení, platnost, kdo obsah vidí) */
export const LINK_HOW = "Stores an encrypted copy and returns a link (valid 10 days, anyone with it can see the content); opening it builds the result in the user's browser, then read it with stav.";
const DO: Record<"check_interferences" | "simulate_mechanism" | "repair_drawing", Record<L, string>> = {
  check_interferences: {
    en: "interferences between parts, e.g. “check for collisions”, “do these two parts overlap”. Give parts (dimensions in mm and placement at), or code = the link of an assembly made earlier, or script.",
    cs: "Průniky mezi díly, např. „zkontroluj kolize“: parts (rozměry v mm a poloha at), nebo code = odkaz dřívější sestavy, nebo script.",
    de: "Durchdringungen zwischen Teilen, z. B. „prüfe Kollisionen“: parts (Maße in mm und Lage at) oder code = Link einer früheren Baugruppe oder script.",
  },
  simulate_mechanism: {
    en: "a motion study of an assembly, e.g. “animate the crank”, “does it hit anything when it turns”. code = the link of an assembly made earlier, or script = the assembly with mates; commands = motor and motion criterion (find both with hledat “motion study”).",
    cs: "Pohybová studie sestavy, např. „rozpohybuj kliku“: code = odkaz dřívější sestavy, nebo script = sestava s vazbami; commands = motor a kritérium pohybu (zápis najde hledat „pohyb“).",
    de: "Bewegungsstudie einer Baugruppe, z. B. „bewege die Kurbel“: code = Link einer früheren Baugruppe oder script = Baugruppe mit Verknüpfungen; commands = Antrieb und Bewegungskriterium.",
  },
  repair_drawing: {
    en: "a correction of an MCAD drawing, e.g. “the hole dimensions are missing”. code = the link of the drawing, or script; adds the missing dimensions and commands, fixes typos and issues a new link. Never changes a dimension, shape or tolerance by itself.",
    cs: "Oprava výkresu z MCADu, např. „chybí kóty“: code = odkaz výkresu, nebo script; doplní chybějící kóty a commands, opraví překlepy a vydá nový odkaz. Rozměr, tvar ani toleranci sám nemění.",
    de: "Korrektur einer MCAD-Zeichnung, z. B. „es fehlen Maße“: code = Link der Zeichnung oder script; ergänzt fehlende Maße und commands, korrigiert Tippfehler, neuer Link. Maß, Form oder Toleranz ändert es nie selbst.",
  },
};

const str = (description: string, maxLength: number) => ({ type: "string", description, maxLength });
export function remoteOutcomeSchema(n: RemoteOutcome, lang: Json): Json {
  const s = outcomeSchema(n);
  const p = { ...(s.properties as Json) };
  for (const k of ["file", "dir", "out"]) delete p[k]; // soubory a složky jsou jen na počítači uživatele
  const own = n in DO;
  if (own) {
    p.code = str("odkaz nebo kód, který dřív vrátil některý nástroj / link or code returned earlier by any of these tools", 8_000);
    p.script = str("místo code: textové příkazy MCADu, jeden na řádek / instead of code: MCAD text commands, one per line", 40_000);
  }
  // úplný popis dílu je v `part` a v create_assembly; tady stačí odkaz na něj – seznam nástrojů musí zůstat malý
  if (n === "check_interferences" || n === "export_manufacturing_package")
    p.parts = { type: "array", minItems: 2, description: "two or more parts; each item = the fields of part in create_3d_cad_model (name, shape, length, width, thickness, diameter, holes… in mm) plus at = [[x, y, z, rx, ry, rz]]", items: { type: "object", properties: { name: { type: "string" }, shape: { type: "string" }, at: { type: "array" } }, required: ["name", "shape"] } };
  return { ...s, properties: { ...p, lang } };
}

/** popis ve všech třech jazycích – vzdálený server jazyk klienta při výpisu nástrojů nezná */
export function remoteOutcomeText(n: RemoteOutcome): { title: string; description: string } {
  const t = OUTCOME_TEXT[n];
  const text = (l: L) => (n in DO ? DO[n as keyof typeof DO][l] : { cs: SHORT.cs[n as keyof typeof SHORT.cs], en: SHORT.en[n as keyof typeof SHORT.en], de: SHORT.de[n as keyof typeof SHORT.de] }[l]);
  return { title: `${t.title.cs} / ${t.title.en}`, description: `Use this when the user asks for: ${text("en")} ${LINK_HOW} | ${text("cs")} | ${text("de")}` };
}
const SHORT = {
  en: {
    export_manufacturing_package: "a part to be manufactured: model AND drawing, e.g. “make this part and its drawing” → STEP, PDF, DXF and a report. brief = the user's words verbatim, part (mm) or parts = the shape; brief alone is enough for a plate, flange, stepped shaft, tube and sheet-metal angle. “Without a drawing” in brief = tolerances and colours on the model plus a legend PDF.",
    create_3d_cad_model: "a 3D model only, e.g. “model this bracket”, “STEP of a tube”, “I want to 3D print it” (say STL or 3MF in brief). brief + part (mm); any other shape as MCAD commands in script (syntax: hledat).",
    create_manufacturing_drawing: "only a dimensioned drawing sheet (PDF, DXF) of a described part, e.g. “make a drawing of this flange”. The DXF holds the whole sheet with views and dimensions. A STEP file of the user cannot be read here.",
    create_assembly: "an assembly with a bill of materials, e.g. “assembly with BOM”, “two plates bolted together”. parts = at least two named parts with dimensions in mm and a placement at.",
  },
  cs: {
    export_manufacturing_package: "Díl do výroby, model I výkres, např. „udělej díl a výkres“ → STEP, PDF, DXF a protokol. brief = slova uživatele doslova, part (mm) nebo parts = tvar.",
    create_3d_cad_model: "Jen 3D model, např. „vymodeluj držák“, „STEP trubky“, „chci to vytisknout“ (STL nebo 3MF napiš do brief). brief + part (mm); jiný tvar příkazy ve script.",
    create_manufacturing_drawing: "Jen okótovaný výkres (PDF, DXF) popsaného dílu, např. „udělej výkres příruby“. DXF nese celý list s pohledy a kótami. STEP uživatele se tu přečíst nedá.",
    create_assembly: "Sestava s kusovníkem. parts = aspoň dva pojmenované díly s rozměry v mm a polohou at.",
  },
  de: {
    export_manufacturing_package: "Ein Teil für die Fertigung, Modell UND Zeichnung → STEP, PDF, DXF und Protokoll. brief = Wortlaut des Nutzers, part (mm) oder parts = Form.",
    create_3d_cad_model: "Nur ein 3D-Modell, z. B. „modelliere diesen Halter“, „ich will es drucken“ (STL oder 3MF in brief nennen). brief + part (mm); andere Formen als Befehle in script.",
    create_manufacturing_drawing: "Nur ein bemaßtes Zeichnungsblatt (PDF, DXF) eines beschriebenen Teils. Das DXF enthält das ganze Blatt. Die STEP-Datei des Nutzers ist hier nicht lesbar.",
    create_assembly: "Eine Baugruppe mit Stückliste. parts = mindestens zwei benannte Teile mit Maßen in mm und Lage at.",
  },
} as const;

export type RemotePlan = { script: string; title: string; assumed: string[]; repairs: string[] } | { missing: string[]; part?: PartSpec | null };
/** hláška „materiál bez jakosti“ už v předpokladech je – druhá nesmí tvrdit, že materiál chybí */
const noGrade = (assumed: string[]) => {
  const head = tr("materiál „{0}“ je bez označení jakosti", "\0").split("\0");
  return assumed.some((x) => x.startsWith(head[0]) && x.endsWith(head[1]));
};
const GOAL: Partial<Record<RemoteOutcome, TaskGoal>> = { create_3d_cad_model: "model", create_manufacturing_drawing: "drawing", create_assembly: "assembly" };
const q = (s: string) => `"${s.replace(/["„“”]/g, "'").replace(/\s+/g, " ").trim()}"`;

/** sestava bez názvu se jmenuje po dílech – první slova zadání („Vytvoř sestavu desky…“) název nejsou */
const partNames = (parts: unknown): string | undefined => {
  const l = Array.isArray(parts) ? parts.map((p) => (p as Json).name).filter((x): x is string => typeof x === "string" && !!x.trim()) : [];
  return l.length > 1 ? `${l.slice(0, 2).join(" + ")}${l.length > 2 ? " + …" : ""}`.slice(0, 60) : undefined;
};

/** vstup nástroje → celý skript od začátku zakázky po předání, nebo co chybí */
export function remotePlan(n: RemoteOutcome, raw: Json): RemotePlan {
  const a = Object.fromEntries(Object.entries(raw).filter(([k, v]) => v !== null && v !== "" && k !== "lang")) as Json;
  const known = Object.keys(remoteOutcomeSchema(n, {}).properties as Json);
  const odd = Object.keys(a).find((k) => !known.includes(k));
  // místní MCAD soubor otevře, vzdálené připojení na disk agenta nevidí – bez tohoto vysvětlení zkoušel agent pole `file` znovu
  if (odd === "file" || odd === "dir") return { missing: [tr("soubor ani složku přes vzdálené připojení číst nejde – pošli script (příkazy MCADu, které model postaví), nebo ať uživatel soubor otevře na webu MCADu")] };
  if (odd) return { missing: [tr("neznámé pole „{0}“ – {1} zná: {2}", odd.slice(0, 40), n, known.join(", "))] };
  for (const [k, v] of Object.entries(a)) {
    const want = k === "part" ? "object" : k === "parts" ? "array" : "string";
    if ((Array.isArray(v) ? "array" : typeof v) !== want) return { missing: [tr("parametr „{0}“ musí být {1}", k, want)] };
  }
  if (Array.isArray(a.parts) && a.parts.some((p) => !p || typeof p !== "object")) return { missing: [tr("parametr „{0}“ musí být {1}", "parts", "array")] };
  const s = (k: string) => (typeof a[k] === "string" && (a[k] as string).trim() ? (a[k] as string).trim() : undefined);
  const repairs: string[] = [];
  let script = s("script");
  if (script !== undefined) {
    const t = fixTypos(script);
    if (t.open.length) return { missing: t.open.map((o) => `${o.where}: ${o.what}`) };
    repairs.push(...t.repairs.map((r) => r.why));
    script = t.script;
  }
  if (n === "check_interferences" && a.parts && script === undefined) {
    // díly s rozměry → stejná sestava jako create_assembly, jen bez výkresu a exportu
    const p = remotePlan("create_assembly", { parts: a.parts });
    if ("missing" in p) return p;
    const keep = p.script.split("\n").filter((l) => !/^\s*(?:výkres|export|předat|kolize)(?=\s|$)/u.test(l));
    return { ...p, script: [...keep, "kolize", "kolize seznam"].join("\n") };
  }
  if (n in DO) {
    if (!script) return { missing: [tr("chybí pole „{0}“", n === "check_interferences" ? "parts | code | script" : "code | script")] };
    const cmds = s("commands")?.split(/\r?\n/) ?? [];
    // jediný díl nemá s čím kolidovat: odkaz by uživatel otevíral zbytečně
    if (n === "check_interferences" && !/^\s*(?:nov[áa]|new|neue)\s+(?:sestava|assembly|baugruppe)|^\s*(?:vložit|vlozit|insert|einfügen|einfugen|import\w*|otevřít|open)(?=\s|$)|^\s*(?:zakázka|zakazka|job|auftrag)\s+\S+\s+(?:sestava|assembly|baugruppe)/imu.test(script)) return { missing: [tr("v odkazu je jen jeden díl, není s čím kolidovat – pošli aspoň dva díly v parts nebo odkaz na sestavu")] };
    const tail = n === "check_interferences" ? ["kolize", "kolize seznam"] : n === "simulate_mechanism" ? [...cmds, "pohyb spustit", "pohyb ověřit"] : [...cmds, "výkres přepočítat", "výkres dokótovat", "výkres stav", "předat"];
    const body = script.split(/\r?\n/).filter((l) => !/^\s*(?:předat|predat|deliver|übergeben)(?=\s|$)/iu.test(l));
    return { script: [...body, ...tail].join("\n"), title: s("name") ?? "", assumed: [], repairs };
  }
  if ([a.part, a.parts, script].filter((x) => x !== undefined).length > 1) return { missing: [tr("pošli jen jedno z polí part, parts, script")] };
  if (n === "create_assembly" && !a.parts && !script) return { missing: [tr("sestava potřebuje aspoň dva díly (parts)"), tr("u každého dílu: název, tvar, rozměry v mm a poloha at [x, y, z] – co uživatel neřekl, na to se zeptej")] };
  if (!s("brief") && !a.part && !a.parts && !script) return { missing: [tr("chybí zadání: vyplň brief (věta uživatele), nebo part / parts / script")] };
  const goal = GOAL[n] ?? "package";
  const i: TaskInput = { goal, brief: s("brief"), name: s("name") ?? partNames(a.parts), part: a.part as PartSpec | undefined, parts: a.parts as PlacedPart[] | undefined, script, author: s("author"), drawing_number: s("drawing_number") };
  try {
    const p = plan(i, slugOf(taskName(i)));
    if ("missing" in p) return { missing: p.missing, part: p.part };
    const start = /^\s*(?:zakázka|zakazka|job|auftrag)\s/imu.test(p.model) ? [] : [`zakázka začít ${p.kind} ${q(p.name)}`];
    const brief = i.brief && !/^\s*(?:zadání|zadani|brief|aufgabe)\s/imu.test(p.model) ? [`zadání ${q(i.brief)}`] : [];
    // bez názvu by díl v prohlížeči zůstal „Nový díl“ (sestava a skript s vlastním dokumentem název mají)
    const named = start.length && !i.parts && !script && p.name ? [`název ${q(p.name)}`] : [];
    // tisk chce síť: formát jmenovaný v zadání jde ven vedle STEP
    const mesh = goal === "drawing" ? [] : (["stl", "3mf"] as const).filter((f) => new RegExp(`(?<![\\p{L}\\d])${f}(?![\\p{L}\\d])`, "iu").test(i.brief ?? "") && !new RegExp(`^\\s*export\\s+${f}`, "imu").test(p.model)).map((f) => `export ${f}`);
    // bez materiálu se hmotnost počítá s ocelí – uživatel to má vědět dřív, než jí uvěří
    const bare = !script && !/^\s*materiál(?=\s)/mu.test(p.model) ? [noGrade(p.assumed) ? tr("hmotnost počítá s ocelí 7,85 g/cm³; jakost materiálu zadej v material") : tr("materiál není určený – hmotnost počítá s ocelí 7,85 g/cm³; zadej ho v material")] : [];
    return { script: [...start, ...named, ...brief, p.model, ...(p.noDrawing ? p.drawing : goal === "model" ? [] : [...p.drawing, "výkres export pdf", "výkres export dxf"]), ...(goal === "drawing" || p.noDrawing ? [] : ["export step"]), ...mesh, "předat"].join("\n"), title: p.name, assumed: [...p.assumed, ...bare], repairs };
  } catch (e) {
    if (!(e instanceof SpecError)) throw e;
    return { missing: [`${e.field}: ${e.message}`], part: i.part ?? null };
  }
}
