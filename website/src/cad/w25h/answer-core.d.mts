// Typy čistého jádra kontroly odpovědi (answer-core.mjs) – vlna 25 kolo 8, R24 pevná struktura.
export declare const fold: (s: string) => string;
export declare const words: (s: string) => string[];
export declare function normLine(s: string): string;
export type ParsedMessage = { lines: string[]; vocab: Set<string>; lineVocabs: Set<string>[]; qLines: string[]; anns: Set<string>; values: Set<string>; verified: boolean; none: boolean };
export declare function parseMessage(message: string): ParsedMessage;
export type SentenceClass = { kind: "frame" | "question" | "restate" } | { kind: "extra"; why: "ungrounded" | "party" | "question"; words: string[] };
export declare function classifySentence(sent: string, msg: ParsedMessage, ctx?: { afterClosing?: boolean }): SentenceClass;
export type AnswerCheck = {
  ok: boolean;
  missing: string[];
  extra: { text: string; why: "ungrounded" | "party" | "question" | "extra"; words: string[] }[];
  allowed: { text: string; kind: "frame" | "question" | "restate" }[];
  /** vlna 25 kolo 10 (r24z): přesný rozdíl – remove = řádek odpovědi odstranit, add = řádek zprávy doplnit */
  diff?: { op: "add" | "remove"; line: string; at: number }[];
};
/** přesná shoda s podepsanou zprávou (kolo 10, r24z) */
export declare function checkAnswer(message: string, answer: string): AnswerCheck;
/** dřívější volná kontrola (jen pro srovnání) */
export declare function checkAnswerLoose(message: string, answer: string): AnswerCheck;
