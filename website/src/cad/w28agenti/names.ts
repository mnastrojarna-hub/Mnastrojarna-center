/**
 * Nástroje pojmenované podle výsledku (vlna 28, AG28-03): jeden zdroj názvů, popisů ve třech jazycích a vstupů pro místní
 * MCP (`mcad mcp`), vzdálený MCP pluginu a CLI (`mcad <název>`). Dosavadní názvy (start, run, výkres…) fungují dál.
 *
 * Popisy říkají jen co nástroj dělá, co potřebuje a kde má meze – žádné porovnání s jinými nástroji, žádné pobídky.
 */
import { partSchema, placedPartSchema } from "./task-spec";

type Json = Record<string, unknown>;
export type NameLang = "cs" | "en" | "de";
export const OUTCOME_TOOLS = ["export_manufacturing_package", "create_3d_cad_model", "create_manufacturing_drawing", "create_assembly", "inspect_step_file", "check_interferences", "simulate_mechanism", "repair_drawing"] as const;
export type OutcomeTool = (typeof OUTCOME_TOOLS)[number];
export const isOutcomeTool = (s: string): s is OutcomeTool => (OUTCOME_TOOLS as readonly string[]).includes(s);
/** název z příkazové řádky: i s pomlčkami a krátce `balik` / `package` */
export function outcomeName(s: string): OutcomeTool | null {
  const k = s.toLowerCase().replace(/-/g, "_");
  if (k === "balik" || k === "balík" || k === "package" || k === "paket") return "export_manufacturing_package";
  return isOutcomeTool(k) ? k : null;
}

type T3 = { cs: string; en: string; de: string };
export const OUTCOME_TEXT: Record<OutcomeTool, { title: T3; text: T3 }> = {
  export_manufacturing_package: {
    title: { cs: "výrobní balík ze zadání", en: "manufacturing package from a brief", de: "Fertigungspaket aus der Aufgabe" },
    text: {
      cs: "Celý úkol jedním voláním: ze zadání postaví 3D model, výrobní výkres, zkontroluje je proti zadání, opraví výkres a vrátí STEP, PDF, DXF, .mcad a protokol. Např. „udělej díl a výkres pro výrobu“, „desku 120 × 80 × 15 se čtyřmi dírami i s výkresem“. Zadání napiš do brief doslova; tvar popiš v part (rozměry v mm), u sestavy v parts. Stačí i samotné brief u desky, příruby, hřídele, trubky a plechového úhelníku. Slova „bez výkresu“ v brief = místo výkresu model s tolerancemi a barvami na plochách, STEP a legenda PDF. Stav: done = prošlo kontrolou; needs_confirmation, blocked a needs_input vypíší, co chybí a kde.",
      en: "The whole job in one call: builds the 3D model from the brief, makes the manufacturing drawing, checks both against the brief, repairs the drawing and returns STEP, PDF, DXF, .mcad and a report. E.g. “make this part and its drawing”, “a 120 × 80 × 15 plate with four holes, with a drawing”. Put the user's wording into brief verbatim; describe the shape in part (mm), an assembly in parts. brief alone is enough for a plate, flange, stepped shaft, tube and sheet-metal angle. “Without a drawing” / “MBD” in brief = instead of a drawing a model with tolerances and colours on its faces, STEP and a legend PDF. Status: done = passed the check; needs_confirmation, blocked and needs_input list what is missing and where.",
      de: "Die ganze Aufgabe in einem Aufruf: baut aus der Aufgabe das 3D-Modell und die Fertigungszeichnung, prüft beide gegen die Aufgabe, repariert die Zeichnung und liefert STEP, PDF, DXF, .mcad und ein Protokoll. Z. B. „mach das Teil und die Zeichnung“, „eine Platte 120 × 80 × 15 mit vier Bohrungen samt Zeichnung“. Den Wortlaut des Nutzers in brief, die Form in part (mm), eine Baugruppe in parts. brief allein reicht für Platte, Flansch, Welle, Rohr und Blechwinkel. „Ohne Zeichnung“ in brief = statt der Zeichnung ein Modell mit Toleranzen und Farben auf den Flächen, STEP und eine Legende als PDF. Status: done = Prüfung bestanden; needs_confirmation, blocked und needs_input nennen, was wo fehlt.",
    },
  },
  create_3d_cad_model: {
    title: { cs: "3D model ze zadání", en: "3D CAD model from a brief", de: "3D-CAD-Modell aus der Aufgabe" },
    text: {
      cs: "Postaví přesný 3D model dílu a vrátí STEP a .mcad, bez výkresu. Např. „vymodeluj držák“, „udělej STEP téhle součásti“. Vstup jako export_manufacturing_package; složitější tvar pošli textovými příkazy MCADu ve script.",
      en: "Builds an exact 3D model of a part and returns STEP and .mcad, without a drawing. E.g. “model this bracket”, “make a STEP of this part”. Same input as export_manufacturing_package; send a more complex shape as MCAD text commands in script.",
      de: "Baut ein exaktes 3D-Modell eines Teils und liefert STEP und .mcad, ohne Zeichnung. Z. B. „modelliere diesen Halter“, „mach ein STEP von diesem Teil“. Eingabe wie export_manufacturing_package; komplexere Formen als MCAD-Textbefehle in script.",
    },
  },
  create_manufacturing_drawing: {
    title: { cs: "výrobní výkres", en: "manufacturing drawing", de: "Fertigungszeichnung" },
    text: {
      cs: "Udělá výrobní výkres (pohledy, řez, kóty, tolerance, razítko) a vrátí PDF a DXF. Např. „okótuj STEP“, „udělej výkres z tohoto modelu“. file = STEP nebo .mcad; bez něj zadání jako u export_manufacturing_package. U cizího STEPu MCAD nezná tolerance ani materiál – neodhadne je a stav je nejvýš needs_confirmation.",
      en: "Makes a manufacturing drawing (views, section, dimensions, tolerances, title block) and returns PDF and DXF. E.g. “dimension this STEP”, “make a drawing of this model”. file = STEP or .mcad; without it, a brief as in export_manufacturing_package. For an imported STEP, tolerances and material are unknown – they are not guessed and the status is needs_confirmation at best.",
      de: "Erstellt eine Fertigungszeichnung (Ansichten, Schnitt, Maße, Toleranzen, Schriftfeld) und liefert PDF und DXF. Z. B. „bemaße dieses STEP“, „mach eine Zeichnung von diesem Modell“. file = STEP oder .mcad; ohne Datei eine Aufgabe wie bei export_manufacturing_package. Bei fremdem STEP sind Toleranzen und Werkstoff unbekannt – sie werden nicht geschätzt, der Status ist höchstens needs_confirmation.",
    },
  },
  create_assembly: {
    title: { cs: "sestava s kusovníkem", en: "assembly with bill of materials", de: "Baugruppe mit Stückliste" },
    text: {
      cs: "Postaví díly, složí je do sestavy, zkontroluje průniky a vrátí STEP, výkresy dílů a list sestavy s kusovníkem. Např. „sestava s kusovníkem“, „slož desku a čep“. parts = aspoň dva díly s názvem, rozměry v mm a polohou at; díly stojí pevně v zadaných polohách.",
      en: "Builds the parts, puts them into an assembly, checks interferences and returns STEP, part drawings and an assembly sheet with a bill of materials. E.g. “assembly with BOM”, “put the plate and the pin together”. parts = at least two named parts with dimensions in mm and a placement at; parts are fixed at the given positions.",
      de: "Baut die Teile, fügt sie zur Baugruppe, prüft Durchdringungen und liefert STEP, Teilezeichnungen und ein Baugruppenblatt mit Stückliste. Z. B. „Baugruppe mit Stückliste“, „Platte und Bolzen zusammenbauen“. parts = mindestens zwei benannte Teile mit Maßen in mm und Lage at; die Teile stehen fest an den angegebenen Lagen.",
    },
  },
  inspect_step_file: {
    title: { cs: "co je ve STEPu", en: "inspect a STEP file", de: "STEP-Datei prüfen" },
    text: {
      cs: "Přečte STEP (i .mcad): rozměry, objem, hmotnost při známém materiálu, díly, díry a přesná kontrola tělesa. Nic nemění a nic nezapisuje. Např. „co je v tomhle STEPu“, „jaké má díl rozměry“, „je model v pořádku“.",
      en: "Reads a STEP (or .mcad) file: size, volume, mass if the material is known, parts, holes and an exact solid check. Changes and writes nothing. E.g. “what is in this STEP”, “how big is the part”, “is the model valid”.",
      de: "Liest eine STEP- (oder .mcad-) Datei: Maße, Volumen, Masse bei bekanntem Werkstoff, Teile, Bohrungen und exakte Körperprüfung. Ändert und schreibt nichts. Z. B. „was ist in diesem STEP“, „wie groß ist das Teil“, „ist das Modell gültig“.",
    },
  },
  check_interferences: {
    title: { cs: "kontrola průniků sestavy", en: "check interferences", de: "Durchdringungen prüfen" },
    text: {
      cs: "Najde průniky mezi díly sestavy: které dvojice, kde a jak velký objem. Např. „zkontroluj kolize“, „nenarážejí do sebe díly“. file = STEP sestavy nebo .mcad; bez něj rozdělaná sestava.",
      en: "Finds interferences between the parts of an assembly: which pairs, where and how much volume. E.g. “check for collisions”, “do these parts clash”. file = assembly STEP or .mcad; without it, the current assembly.",
      de: "Findet Durchdringungen zwischen Teilen einer Baugruppe: welche Paare, wo und wie viel Volumen. Z. B. „prüfe Kollisionen“, „stoßen die Teile zusammen“. file = Baugruppen-STEP oder .mcad; ohne Datei die aktuelle Baugruppe.",
    },
  },
  simulate_mechanism: {
    title: { cs: "pohyb mechanismu", en: "simulate a mechanism", de: "Mechanismus simulieren" },
    text: {
      cs: "Spustí pohybovou studii sestavy a ověří ji: polohy, zdvih, kolize za pohybu. Např. „rozpohybuj kliku“, „jaký má píst zdvih“. Sestava musí mít vazby; motor a kritérium zadej v commands (pohyb motor …, pohyb kritérium …). Bez kritéria zůstává pohyb neověřený.",
      en: "Runs a motion study of an assembly and verifies it: positions, stroke, collisions during motion. E.g. “animate the crank”, “what is the piston stroke”. The assembly needs mates; give the motor and the criterion in commands (motion motor …, motion criterion …). Without a criterion the motion stays unverified.",
      de: "Führt eine Bewegungsstudie einer Baugruppe aus und prüft sie: Lagen, Hub, Kollisionen in Bewegung. Z. B. „bewege die Kurbel“, „welchen Hub hat der Kolben“. Die Baugruppe braucht Verknüpfungen; Antrieb und Kriterium in commands (bewegung antrieb …, bewegung kriterium …). Ohne Kriterium bleibt die Bewegung ungeprüft.",
    },
  },
  repair_drawing: {
    title: { cs: "oprava výkresu", en: "repair a drawing", de: "Zeichnung reparieren" },
    text: {
      cs: "Opraví výkres rozdělaného balíku: přepočítá ho z modelu, doplní chybějící kóty, uspořádá překryvy a znovu ho předá. Např. „oprav výkres“, „chybí kóty“. dir = složka balíku (bez ní aktuální); vlastní změny přidej v commands. Rozměr, tvar ani toleranci sám nemění – vrátí místo a příkaz.",
      en: "Repairs the drawing of an existing package: updates it from the model, adds missing dimensions, resolves overlaps and hands it over again. E.g. “fix the drawing”, “dimensions are missing”. dir = package folder (without it, the current one); add your own changes in commands. It never changes a dimension, shape or tolerance by itself – it returns the place and the command.",
      de: "Repariert die Zeichnung eines vorhandenen Pakets: aktualisiert sie aus dem Modell, ergänzt fehlende Maße, löst Überdeckungen und übergibt sie erneut. Z. B. „repariere die Zeichnung“, „es fehlen Maße“. dir = Paketordner (ohne Angabe der aktuelle); eigene Änderungen in commands. Maß, Form oder Toleranz ändert es nie selbst – es nennt Stelle und Befehl.",
    },
  },
};

const s = (description: string) => ({ type: "string", description });
const COMMON = () => ({ name: s("part name for the title block and file names, without customer data"), author: s("name for “drawn by” in the title block"), drawing_number: s("drawing number; without it MCAD assigns one and says so"), out: s("output folder; default mcad-out/<name>") });
const SCRIPT = s("MCAD text commands, one per line, instead of part – for shapes part cannot describe. The drawing and the hand-over are added automatically.");
const BRIEF = s("the user's wording, verbatim (cs / en / de); the result is checked against it");
const COMMANDS = s("MCAD text commands, one per line");

export function outcomeSchema(n: OutcomeTool): Json {
  const obj = (properties: Json, required?: string[]) => ({ type: "object", properties, ...(required ? { required } : {}), additionalProperties: false });
  switch (n) {
    case "export_manufacturing_package":
      return obj({ brief: BRIEF, part: partSchema(), parts: { type: "array", minItems: 2, items: placedPartSchema(), description: "assembly: two or more parts instead of part" }, script: SCRIPT, ...COMMON() });
    case "create_3d_cad_model":
      return obj({ brief: BRIEF, part: partSchema(), script: SCRIPT, ...COMMON() });
    case "create_manufacturing_drawing":
      return obj({ file: s("STEP or .mcad file"), brief: BRIEF, part: partSchema(), script: SCRIPT, ...COMMON() });
    case "create_assembly":
      return obj({ brief: BRIEF, parts: { type: "array", minItems: 2, items: placedPartSchema() }, script: SCRIPT, ...COMMON() });
    case "inspect_step_file":
      return obj({ file: s("STEP or .mcad file") }, ["file"]);
    case "check_interferences":
      return obj({ file: s("assembly STEP or .mcad file; without it the current assembly") });
    case "simulate_mechanism":
      return obj({ file: s("assembly .mcad file; without it the current assembly"), commands: COMMANDS });
    case "repair_drawing":
      return obj({ dir: s("package folder"), commands: COMMANDS });
  }
}

/** běžné věty všech tří jazyků najde model v popisu jen jednou – popis je v jazyce serveru */
export function outcomeToolDefs(lang: NameLang): Json[] {
  return OUTCOME_TOOLS.map((name) => ({
    name,
    title: OUTCOME_TEXT[name].title[lang],
    description: OUTCOME_TEXT[name].text[lang],
    inputSchema: outcomeSchema(name),
    annotations: name === "inspect_step_file" || name === "check_interferences" ? { readOnlyHint: true } : { readOnlyHint: false, destructiveHint: false },
  }));
}
