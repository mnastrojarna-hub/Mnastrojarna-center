/**
 * Stavba sestavy do jednoho tvaru pro prvky dílu, které ji potřebují (odvozený díl ze sestavy – ext/derived.ts, GUI-B09).
 * `asm-kernel.ts` se tu zaregistruje při načtení (worker, CLI, testy s jádrem) – bez cyklu importů build.ts ↔ asm-kernel.ts.
 */
import type * as r from "replicad";
import type { CadDoc } from "./types";

type Fn = (doc: CadDoc) => Promise<r.Shape3D | null>;
let fn: Fn | null = null;
export const setAsmShapeBuilder = (f: Fn): void => {
  fn = f;
};
export const asmShapeBuilder = (): Fn | null => fn;
