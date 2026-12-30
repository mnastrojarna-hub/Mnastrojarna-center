/**
 * Vlna 28 (VE28-09): přesné těleso dílu v souboru. Obraz ze souboru se ukázal hned, ale kolize, měření a export si díly stejně
 * stavěly znovu z postupu (lopatka 25 s). Těleso bez zobrazovací sítě má po sbalení desítky kB a načte se za pár milisekund.
 *
 * Platí jen pro díl se stejným postupem (klíč) a ze stejné verze výpočtu tvarů; po načtení musí souhlasit počet ploch a platnost.
 * Cokoli jiného = díl se postaví z postupu jako dřív.
 */
import * as r from "replicad";
import { packShapes } from "../w28motor/carry-shapes";
import { deflate, inflate } from "../w26vykon/lite-codec";
import type { ReadyBody } from "./ready-body";

type Shape = r.Shape3D;
/** díl, který se staví kratší dobu, si těleso neukládá (ms) */
export const EXACT_MS = 500;
/** větší těleso (sbalené) se neukládá */
const MAX_BYTES = 4 * 1048576;

/** sbalí těleso bez sítě; null = nejde o tělesa nebo je moc velké. `step` = konec stavby samostatného dílu (ready-step.ts, bez konců řádků) */
export async function packBody(body: Shape, step?: string | null): Promise<Uint8Array | null> {
  // síť patří zobrazenému tělesu – maže se jen z kopie
  const copy = packShapes([body])?.()[0] as Shape | undefined;
  if (!copy) return null;
  try {
    (r.getOC() as unknown as { BRepTools: { Clean(s: unknown, force: boolean): void } }).BRepTools.Clean(copy.wrapped, true);
    const b = await deflate(new TextEncoder().encode(`${step ? `P${step}\n` : ""}${(body as unknown) instanceof r.Solid ? "S" : "C"}${copy.serialize()}`));
    return b.length > MAX_BYTES ? null : b;
  } finally {
    copy.delete();
  }
}

/** rozbalí těleso; nesouhlasí-li počet ploch nebo platnost, vyhodí chybu */
export const unpackBody = async (x: Pick<ReadyBody, "exact" | "faces">): Promise<Shape> => (await unpackPart(x)).body;
export async function unpackPart(x: Pick<ReadyBody, "exact" | "faces">): Promise<{ body: Shape; step?: string }> {
  let text = new TextDecoder().decode(await inflate(x.exact));
  let step: string | undefined;
  if (text[0] === "P") {
    const end = text.indexOf("\n");
    [step, text] = [text.slice(1, end), text.slice(end + 1)];
  }
  const whole = r.deserializeShape(text.slice(1)) as Shape;
  const body = text[0] === "S" && !((whole as unknown) instanceof r.Solid) ? null : whole;
  if (!body || body.faces.length !== x.faces) {
    whole.delete();
    throw new Error("exact-body");
  }
  return { body, step };
}
