/**
 * Zkušební předloha pro protokol 1 : 1 (vlna 24, R12 – vlastní, vygenerovaná, žádná data zákazníka): výkres desky
 * z plate-ref.ts (kóty, tolerance ±0,1 a H7, 4× Ø8, drsnost, razítko, kusovník) bez rozporu textu kóty a s dalšími
 * poznámkami – tepelná úprava, odkaz, druhá drsnost, hmotnost a pokyn – celkem ~20 položek soupisu.
 */
import type { DraftEntity, DraftModel } from "../../draft/model";
import { plateReference } from "./plate-ref";

export function protocolReference(): DraftModel {
  const m = plateReference();
  let n = m.seq ?? m.entities.length;
  const T = (p: [number, number], s: string) => ({ id: `p${++n}`, type: "text", layer: "POZN", p, h: 3.5, s }) as unknown as DraftEntity;
  // tloušťka v nárysu bez přepsaného textu (19.8): předloha je bez rozporu
  const ents = m.entities.map((e) => {
    const x = e as unknown as { type: string; text?: string };
    if (x.type === "dimension" && x.text === "19.8") {
      const { text: _t, ...rest } = x;
      void _t;
      return rest as unknown as DraftEntity;
    }
    return e;
  });
  ents.push(T([30, 42], "KALIT 45 HRC"), T([30, 36], "Viz detail B"), T([30, 30], "Ra 1,6"), T([30, 24], "Hmotnost 1,43 kg"), T([30, 18], "Odjehlit"));
  return { ...m, entities: ents, seq: n };
}
