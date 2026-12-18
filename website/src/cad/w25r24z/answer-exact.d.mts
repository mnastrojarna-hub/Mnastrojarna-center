// Typy přesné kontroly odpovědi (answer-exact.mjs) – vlna 25 kolo 10, r24z.
export declare function exactLine(s: string): string;
export declare function exactLines(text: string): string[];
/** kolo 15 (r24x): neviditelné znaky viditelně do výpisu rozdílu */
export declare function visibleLine(s: string): string;
export type LineOp = { op: "add" | "remove"; line: string; at: number };
export declare function lineDiff(want: readonly string[], got: readonly string[]): LineOp[];
export declare function checkExact(
  message: string,
  answer: string,
): { ok: boolean; missing: string[]; extra: { text: string; why: "extra"; words: string[] }[]; allowed: never[]; diff: LineOp[] };
