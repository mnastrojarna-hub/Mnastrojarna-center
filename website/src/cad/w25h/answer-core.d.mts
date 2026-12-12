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
  extra: { text: string; why: "ungrounded" | "party" | "question"; words: string[] }[];
  allowed: { text: string; kind: "frame" | "question" | "restate" }[];
};
export declare function checkAnswer(message: string, answer: string): AnswerCheck;
