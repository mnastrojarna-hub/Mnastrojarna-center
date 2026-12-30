export type CoreUrls = { one: string; two: string };

/** části vznikají při sestavení webu (scripts/zabal-wasm.mjs); `NEXT_PUBLIC_WASM_DILY` = jejich otisk, prázdný = web je nemá */
export const partUrls = (stamp: string | undefined): CoreUrls | null => (stamp ? { one: `/vendor/jadro/${stamp}-1.wasm.br`, two: `/vendor/jadro/${stamp}-2.wasm.br` } : null);
