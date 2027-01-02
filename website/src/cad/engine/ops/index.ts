/**
 * Registrace všech obsluh operací enginu (jeden soubor na druh operace). Od balíku B2 platí: nový textový příkaz =
 * soubor v `engine/ops/` + řádka zde, ne větev v `cad-app.tsx`. Vlastník „engine/ops“ smí obsluhu nahradit (nové
 * vyhodnocení modulu ve vývojovém serveru); jiný vlastník téhož druhu operace je chyba (registry.ts).
 */
import { apiOp } from "./api";
import { asmOp } from "./asm";
import { bodyOp } from "./body";
import { checkOp } from "../check";
import { compareOp } from "../compare-text";
import { clashOp } from "./clash";
import { calcsOp } from "./calcs";
import { dfmOp } from "./dfm";
import { strengthOp } from "./strength";
import { beltOp } from "./belt";
import { flowOp } from "./flow";
import { materialOp } from "./material";
import { heatOp } from "./heat";
import { showErrorOp } from "./show-error";
import { channelOp } from "./channel";
import { hydroOp, pneuOp } from "./pneu";
import { pneuPartOp } from "./pneu-parts";
import { systemOp } from "./system";
import { cockpitOp, flightOp } from "./flight";
import { aeroOp } from "./aero";
import { wingLoadOp } from "./wingload";
import { airframeOp } from "./airframe";
import { printOp } from "./print";
import { turboOp } from "./turbo";
import { circuitOp } from "./circuit";
import { tunnelOp } from "./tunnel";
import { coupleOp } from "./couple";
import { developOp } from "./develop";
import { docOp } from "./doc";
import { draftOp } from "./draft";
import { drawingOp } from "./drawing";
import { drawingCmdOp } from "./drawing-cmd";
import { editOp } from "./edit";
import { featureOp } from "./feature";
import { featuresOp } from "./features";
import { functionalOp } from "./functional";
import { infoOp } from "./info";
import { jobOp } from "./job";
import { handoverOp } from "./handover";
import { insertOp } from "./insert";
import { cloudOp } from "./cloud";
import { issueOp } from "./issue";
import { libraryOp } from "./library";
import { measureOp } from "./measure";
import { metaOp } from "./meta";
import { newOp } from "./new";
import { openOp } from "./open";
import { outOp } from "./out";
import { popOp } from "./pop";
import { referenceOp } from "./reference";
import { registerOp, type OpHandler, type OpKind } from "./registry";
import { selectOp } from "./select";
import { constraintsOp, dimsOp, entitiesOp } from "./sketch";
import { sketchOnOp } from "./sketch-on";
import { statusOp } from "./status";
import { strictOp } from "./strict";
import { surfOp } from "./surf";
import { viewOp } from "./view";

const OWNER = "engine/ops";

/** všechny druhy operací textového skriptu a jejich obsluhy (úplnost hlídá překladač: chybějící druh = chyba typu) */
export const ENGINE_OPS: { [K in OpKind]: OpHandler<K> } = {
  doc: docOp,
  features: featuresOp,
  api: apiOp,
  out: outOp,
  open: openOp,
  new: newOp,
  meta: metaOp,
  feature: featureOp,
  entities: entitiesOp,
  constraints: constraintsOp,
  dims: dimsOp,
  sketchOn: sketchOnOp,
  select: selectOp,
  body: bodyOp,
  library: libraryOp,
  insert: insertOp,
  drawing: drawingOp,
  drawingCmd: drawingCmdOp,
  pop: popOp,
  view: viewOp,
  status: statusOp,
  measure: measureOp,
  clash: clashOp,
  check: checkOp,
  compare: compareOp,
  edit: editOp,
  asm: asmOp,
  surf: surfOp,
  draft: draftOp,
  info: infoOp,
  strict: strictOp,
  issue: issueOp,
  cloud: cloudOp,
  reference: referenceOp,
  functional: functionalOp,
  job: jobOp,
  handover: handoverOp,
  dfm: dfmOp,
  strength: strengthOp,
  calcs: calcsOp,
  flow: flowOp,
  belt: beltOp,
  material: materialOp,
  heat: heatOp,
  showError: showErrorOp,
  tunnel: tunnelOp,
  couple: coupleOp,
  channel: channelOp,
  pneu: pneuOp,
  pneuPart: pneuPartOp,
  system: systemOp,
  flight: flightOp,
  cockpit: cockpitOp,
  print: printOp,
  turbo: turboOp,
  circuit: circuitOp,
  aero: aeroOp,
  wingload: wingLoadOp,
  airframe: airframeOp,
  hydro: hydroOp,
  develop: developOp,
};

/** zaregistruje obsluhy všech druhů operací (opakované volání je bez účinku) */
export function registerEngineOps(): void {
  for (const k of Object.keys(ENGINE_OPS) as OpKind[]) registerOp(k, ENGINE_OPS[k] as OpHandler<OpKind>, OWNER);
}

registerEngineOps();
