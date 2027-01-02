/**
 * Vlna 25 kolo 6 (stopa replay, P0 ver5): třída přehrání KAŽDÉHO textového příkazu. Doklad původu (cad/provenance.ts) přehraje
 * deník zakázky v čisté relaci; přehrání musí dát stejný výsledek v jakémkoli procesu a kdykoli později. Každý druh operace
 * proto patří do jedné třídy:
 *
 *   model     – deterministický krok modelu / listu z obsahu dokumentu → přehraje se, jak je;
 *   output    – výstup, výpis, kontrola, zakázka, hlášení, předání → dokument nemění, při přehrání se vynechá;
 *   external  – výsledek závisí na stavu mimo dokument (poslední odkaz běhu, úložiště, síť, dnešní datum): při běhu se do
 *               deníku zapíše VYŘEŠENÝ tvar řádku (`JobLogEntry.rec`, např. `výkres qr odkaz "https://…/s#KÓD"`), který je
 *               už `model`; řádek bez zapsaného tvaru (starší deník) se při přehrání vynechá – nikdy se nevykoná proti stavu
 *               procesu, který přehrává;
 *   import    – do modelu vnáší soubor (otevřít "…"): přehraje se, importy se vyjmenují (S IMPORTEM).
 *
 * Tabulka `KIND` má klíč pro každý druh `AgentOp["k"]` – nový druh operace bez zařazení neprojde tsc; podpříkazy výstupů a
 * výkresu rozhoduje `opReplayClass`. Korpus w25replay/replay-corpus*.test.ts ověřuje třídy na ukázce každého řádku
 * AGENT_COMMANDS skutečným během ve dvou procesech.
 */
import type { AgentOp } from "../agent";

export type ReplayClass = "model" | "output" | "external" | "import";

type Op<K extends AgentOp["k"]> = Extract<AgentOp, { k: K }>;

/** třída podle druhu operace; funkce = rozhodne podpříkaz */
const KIND: { [K in AgentOp["k"]]: ReplayClass | ((op: Op<K>) => ReplayClass) } = {
  // tvorba a úpravy modelu, skici, sestavy, listu
  doc: "model",
  features: "model",
  feature: "model",
  new: "model",
  meta: "model",
  entities: "model",
  constraints: "model",
  dims: "model",
  sketchOn: "model",
  select: "model",
  body: "model",
  library: "model",
  insert: "model",
  drawing: "model",
  pop: "model",
  edit: "model",
  asm: "model",
  pneuPart: (op) => (op.cmd.k === "ports" ? "output" : "model"),
  surf: "model",
  draft: "model",
  functional: "model",
  // řez, styl zobrazení, barva plochy, akce rozšíření (agent-api.ts) – dosud přehrávané, mění zobrazení / dokument
  api: "model",
  drawingCmd: (op) => drawingClass(op.cmd),
  // výstupy: uložit, export, sdílet, odkaz … nemění dokument; `přepočítat vše` a `výkresy dílů` listy mění
  out: (op) => (op.cmd.kind === "recompute" || (op.cmd.kind === "partDrawings" && !op.cmd.plan) ? "model" : "output"),
  open: "import",
  // výpisy, měření, kontroly, předloha, přísný režim, hlášení, zakázka
  view: "output",
  status: "output",
  measure: "output",
  check: "output",
  compare: "output",
  clash: "output",
  reference: "output",
  strict: "output",
  info: "output",
  issue: "output",
  cloud: "output",
  job: "output",
  // předání je výstup (vlna 25 kolo 5); zadání a zdroj kóty jsou text uživatele / agenta – přehrají se, nikdy nejsou import
  /** kontrola vyrobitelnosti jen čte (vlna 26, AU26-11) */
  dfm: "output",
  strength: "output",
  calcs: "output",
  flow: "output",
  belt: "output",
  material: (op) => (op.cmd.k === "use" ? "model" : "output"),
  heat: "output",
  showError: "output",
  tunnel: "output",
  couple: "output",
  channel: "output",
  pneu: "output",
  system: "output",
  flight: "output",
  cockpit: "output",
  turbo: "output",
  print: "output",
  circuit: "output",
  airframe: "model",
  aero: "output",
  wingload: "output",
  hydro: "output",
  develop: "output",
  // vlna 27: překreslit / vymodelovat podle jen skládá příkazy předlohy (připojení, soupis, kontrolní list, protokol) – do
  // modelu nic nevnáší. Dřív se název předlohy bral jako import, a každé překreslení tak bylo S IMPORTEM = BLOKOVÁNO.
  handover: (op) => (op.cmd.op === "deliver" || op.cmd.op === "redraw" ? "output" : "model"),
};

/** podpříkaz výkresu: QR bez adresy čte poslední odkaz běhu; revize / vydání bez data čte dnešní datum */
function drawingClass(cmd: Op<"drawingCmd">["cmd"]): ReplayClass {
  if (cmd.k === "qr") return cmd.url || cmd.off ? "model" : "external";
  if (cmd.k === "rev" && cmd.op === "set" && !cmd.date) return "external";
  if (cmd.k === "issue" && cmd.op === "issue" && !cmd.date) return "external";
  return "model";
}

export function opReplayClass(op: AgentOp): ReplayClass {
  const c = KIND[op.k] as ReplayClass | ((o: AgentOp) => ReplayClass);
  return typeof c === "function" ? c(op) : c;
}

/** třída řádku (víc operací na řádku: import > external > model > output; prázdný = model) */
export function lineReplayClass(ops: readonly AgentOp[]): ReplayClass {
  const cs = ops.map(opReplayClass);
  if (!cs.length) return "model";
  if (cs.includes("import")) return "import";
  if (cs.includes("external")) return "external";
  if (cs.includes("model")) return "model";
  return "output";
}
