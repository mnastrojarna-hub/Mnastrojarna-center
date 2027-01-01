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

const HOW: Record<L, string> = {
  cs: "Tento vzdálený server nic nepočítá: vrátí skript a odkaz; model, výkres a soubory udělá MCAD v prohlížeči po otevření odkazu a výsledek přečte nástroj stav.",
  en: "This remote server computes nothing: it returns a script and a link; MCAD builds the model, drawing and files in the browser when the link is opened, and the tool stav reads the result.",
  de: "Dieser entfernte Server berechnet nichts: er liefert ein Skript und einen Link; Modell, Zeichnung und Dateien erstellt MCAD im Browser nach dem Öffnen des Links, das Ergebnis liest das Werkzeug stav.",
};
const DO: Record<"check_interferences" | "simulate_mechanism" | "repair_drawing", Record<L, string>> = {
  check_interferences: { cs: "Průniky mezi díly sestavy, např. „zkontroluj kolize“. script = příkazy MCADu, které sestavu postaví.", en: "Interferences between the parts of an assembly, e.g. “check for collisions”. script = MCAD commands that build the assembly.", de: "Durchdringungen zwischen Teilen einer Baugruppe, z. B. „prüfe Kollisionen“. script = MCAD-Befehle, die die Baugruppe bauen." },
  simulate_mechanism: { cs: "Pohybová studie sestavy, např. „rozpohybuj kliku“. script = sestava s vazbami, commands = motor a kritérium pohybu.", en: "Motion study of an assembly, e.g. “animate the crank”. script = the assembly with mates, commands = motor and motion criterion.", de: "Bewegungsstudie einer Baugruppe, z. B. „bewege die Kurbel“. script = Baugruppe mit Verknüpfungen, commands = Antrieb und Bewegungskriterium." },
  repair_drawing: { cs: "Oprava výkresu, např. „chybí kóty“: opraví překlepy skriptu, přidá commands a dokótování a vydá nový odkaz. Rozměr, tvar ani toleranci sám nemění.", en: "Drawing repair, e.g. “dimensions are missing”: fixes typos in the script, adds commands and the missing dimensions and issues a new link. It never changes a dimension, shape or tolerance by itself.", de: "Zeichnung reparieren, z. B. „es fehlen Maße“: korrigiert Tippfehler im Skript, ergänzt commands und fehlende Maße und gibt einen neuen Link aus. Maß, Form oder Toleranz ändert es nie selbst." },
};

const str = (description: string, maxLength: number) => ({ type: "string", description, maxLength });
export function remoteOutcomeSchema(n: RemoteOutcome, lang: Json): Json {
  const s = outcomeSchema(n);
  const p = { ...(s.properties as Json) };
  for (const k of ["file", "dir", "out"]) delete p[k]; // soubory a složky jsou jen na počítači uživatele
  const own = n in DO;
  if (own) p.script = str("textové příkazy MCADu, jeden na řádek / MCAD text commands, one per line", 40_000);
  return { ...s, properties: { ...p, lang }, ...(own ? { required: ["script"] } : {}) };
}

/** popis ve všech třech jazycích – vzdálený server jazyk klienta při výpisu nástrojů nezná */
export function remoteOutcomeText(n: RemoteOutcome): { title: string; description: string } {
  const t = OUTCOME_TEXT[n];
  const text = (l: L) => (n in DO ? DO[n as keyof typeof DO][l] : { cs: SHORT.cs[n as keyof typeof SHORT.cs], en: SHORT.en[n as keyof typeof SHORT.en], de: SHORT.de[n as keyof typeof SHORT.de] }[l]);
  return { title: `${t.title.cs} / ${t.title.en}`, description: `Use this when the user asks for: ${text("en")} ${HOW.en} | ${text("cs")} ${HOW.cs} | ${text("de")} ${HOW.de}` };
}
const SHORT = {
  en: {
    export_manufacturing_package: "a part with its manufacturing drawing for production, e.g. “make this part and its drawing” → STEP, PDF, DXF and a report. Put the user's wording into brief verbatim and the shape into part (mm) or parts; brief alone is enough for a plate, flange, stepped shaft, tube and sheet-metal angle. “Without a drawing” in brief = tolerances and colours on the faces of the model plus a legend PDF.",
    create_3d_cad_model: "a 3D model or STEP of a part without a drawing, e.g. “model this bracket”. brief + part (mm); a more complex shape as MCAD commands in script.",
    create_manufacturing_drawing: "a dimensioned manufacturing drawing (PDF, DXF) of a described part, e.g. “make a drawing of this flange”. The STEP file of the user cannot be read here.",
    create_assembly: "an assembly with a bill of materials, e.g. “assembly with BOM”. parts = at least two named parts with dimensions in mm and a placement at.",
  },
  cs: {
    export_manufacturing_package: "Díl i s výrobním výkresem, např. „udělej díl a výkres pro výrobu“ → STEP, PDF, DXF a protokol. Slova uživatele patří doslova do brief, tvar do part (mm) nebo parts; samotné brief stačí u desky, příruby, hřídele, trubky a plechového úhelníku. „Bez výkresu“ v brief = tolerance a barvy na plochách modelu a legenda PDF.",
    create_3d_cad_model: "3D model nebo STEP bez výkresu, např. „vymodeluj držák“. brief + part (mm); složitější tvar příkazy MCADu ve script.",
    create_manufacturing_drawing: "Okótovaný výrobní výkres (PDF, DXF) popsaného dílu, např. „udělej výkres příruby“. STEP uživatele se tu přečíst nedá.",
    create_assembly: "Sestava s kusovníkem, např. „sestava s kusovníkem“. parts = aspoň dva pojmenované díly s rozměry v mm a polohou at.",
  },
  de: {
    export_manufacturing_package: "Ein Teil samt Fertigungszeichnung, z. B. „mach das Teil und die Zeichnung“ → STEP, PDF, DXF und Protokoll. Den Wortlaut des Nutzers in brief, die Form in part (mm) oder parts; brief allein reicht für Platte, Flansch, Welle, Rohr und Blechwinkel. „Ohne Zeichnung“ in brief = Toleranzen und Farben auf den Flächen des Modells und eine Legende als PDF.",
    create_3d_cad_model: "Ein 3D-Modell oder STEP ohne Zeichnung, z. B. „modelliere diesen Halter“. brief + part (mm); komplexere Formen als MCAD-Befehle in script.",
    create_manufacturing_drawing: "Eine bemaßte Fertigungszeichnung (PDF, DXF) eines beschriebenen Teils, z. B. „mach eine Zeichnung vom Flansch“. Die STEP-Datei des Nutzers ist hier nicht lesbar.",
    create_assembly: "Eine Baugruppe mit Stückliste, z. B. „Baugruppe mit Stückliste“. parts = mindestens zwei benannte Teile mit Maßen in mm und Lage at.",
  },
} as const;

export type RemotePlan = { script: string; title: string; assumed: string[]; repairs: string[] } | { missing: string[]; part?: PartSpec | null };
const GOAL: Partial<Record<RemoteOutcome, TaskGoal>> = { create_3d_cad_model: "model", create_manufacturing_drawing: "drawing", create_assembly: "assembly" };
const q = (s: string) => `"${s.replace(/["„“”]/g, "'").replace(/\s+/g, " ").trim()}"`;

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
  if (n in DO) {
    if (!script) return { missing: [tr("chybí pole „{0}“", "script")] };
    const cmds = s("commands")?.split(/\r?\n/) ?? [];
    const tail = n === "check_interferences" ? ["kolize", "kolize seznam"] : n === "simulate_mechanism" ? [...cmds, "pohyb spustit", "pohyb ověřit"] : [...cmds, "výkres přepočítat", "výkres dokótovat", "výkres stav", "předat"];
    const body = script.split(/\r?\n/).filter((l) => !/^\s*(?:předat|predat|deliver|übergeben)(?=\s|$)/iu.test(l));
    return { script: [...body, ...tail].join("\n"), title: s("name") ?? "", assumed: [], repairs };
  }
  if ([a.part, a.parts, script].filter((x) => x !== undefined).length > 1) return { missing: [tr("pošli jen jedno z polí part, parts, script")] };
  if (n === "create_assembly" && !a.parts && !script) return { missing: [tr("sestava potřebuje aspoň dva díly (parts)")] };
  if (!s("brief") && !a.part && !a.parts && !script) return { missing: [tr("chybí zadání: vyplň brief (věta uživatele), nebo part / parts / script")] };
  const goal = GOAL[n] ?? "package";
  const i: TaskInput = { goal, brief: s("brief"), name: s("name"), part: a.part as PartSpec | undefined, parts: a.parts as PlacedPart[] | undefined, script, author: s("author"), drawing_number: s("drawing_number") };
  try {
    const p = plan(i, slugOf(taskName(i)));
    if ("missing" in p) return { missing: p.missing, part: p.part };
    const start = /^\s*(?:zakázka|zakazka|job|auftrag)\s/imu.test(p.model) ? [] : [`zakázka začít ${p.kind} ${q(p.name)}`];
    const brief = i.brief && !/^\s*(?:zadání|zadani|brief|aufgabe)\s/imu.test(p.model) ? [`zadání ${q(i.brief)}`] : [];
    // bez názvu by díl v prohlížeči zůstal „Nový díl“ (sestava a skript s vlastním dokumentem název mají)
    const named = start.length && !i.parts && !script && p.name ? [`název ${q(p.name)}`] : [];
    return { script: [...start, ...named, ...brief, p.model, ...(p.noDrawing ? p.drawing : goal === "model" ? [] : [...p.drawing, "výkres export pdf", "výkres export dxf"]), ...(goal === "drawing" || p.noDrawing ? [] : ["export step"]), "předat"].join("\n"), title: p.name, assumed: p.assumed, repairs };
  } catch (e) {
    if (!(e instanceof SpecError)) throw e;
    return { missing: [`${e.field}: ${e.message}`], part: i.part ?? null };
  }
}
