/**
 * Vlna 24 kolo 8 (xa) – synteticky poškozený soubor STEP pro testy brány exportu (✗ out.reload-invalid). Implementace je
 * jediná, v e2e/lib/step-damage.cjs (sdílí ji e2e v prohlížeči i vitest); tady typovaný přístup a „vadný zapisovač“ pro jádro.
 * Proč záměrně poškozený soubor a ne skutečný díl: viz e2e/lib/step-damage.cjs.
 */
import { createRequire } from "node:module";
import type { KernelApi } from "../engine/kernel";

const lib = createRequire(import.meta.url)("../../../e2e/lib/step-damage.cjs") as { damageStepEdge(text: string, amp?: number): string | null };

/**
 * Soubor STEP s jednou rovnou hranou mezi dvěma rovinami nahrazenou „cik-cak“ lomenou čarou (sudé póly na přímce, liché
 * o `amp` mm mimo obě roviny); null = v souboru taková hrana není.
 */
export const damageStepEdge = (text: string, amp = 0.01): string | null => lib.damageStepEdge(text, amp);

/**
 * Jádro pro testy, jehož zápis STEP (`exportFile(…, "step")`) vrátí soubor poškozený `damageStepEdge` – „vadný zapisovač“:
 * model je přesně platný, soubor po načtení ne → brána exportu musí dát ✗ out.reload-invalid (text, CLI, kontrola přesně
 * step). Ostatní operace beze změny. Soubor bez vhodné hrany = chyba testu (ne tichý průchod).
 */
export function damagedStepKernel<K extends Pick<KernelApi, "exportFile">>(k: K, amp = 0.01): K {
  const exportFile: KernelApi["exportFile"] = async (doc, format) => {
    const out = await k.exportFile(doc, format);
    if (format !== "step") return out;
    const dm = damageStepEdge(new TextDecoder().decode(new Uint8Array(out)), amp);
    if (!dm) throw new Error("damagedStepKernel: v souboru STEP není rovná hrana mezi rovinami");
    const enc = new TextEncoder().encode(dm);
    return enc.buffer.slice(enc.byteOffset, enc.byteOffset + enc.byteLength) as ArrayBuffer;
  };
  return { ...k, exportFile };
}
