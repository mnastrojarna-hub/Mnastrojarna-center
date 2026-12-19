// Typy k scripts/cad-a18-lib.mjs (vlna 25, stopa a18) – pro vitest v TypeScriptu.
export type Variant = { kind: string; line: string; lang?: "cs" | "en" | "de" };
export type Scenario = { id: string; title: string; heads: string[]; setup: string; cmd: { cs: string; en: string; de: string }; human: Variant[]; typo: Variant[]; gui: string; noGui?: string; newTab?: boolean };
export type Metrics = { V: number; bbox: number[] | null; faces: number; edges: number; solids: number; tree: string[]; errors: string[]; datum?: string };
export const SCENARIOS: Scenario[];
export function scriptFor(s: Scenario, line: string): string;
export function setupScript(s: Scenario, line?: string): string;
export function parseMetrics(text: string): Metrics;
export function sameMetrics(a: Metrics | null | undefined, b: Metrics | null | undefined): { ok: boolean; diff: string[] };
export function fmtMetrics(m: Metrics | null | undefined): string;
export function hasAdvice(line: string): boolean;
export const PATHS: string[];
export function datumOf(text: string): string;
export interface KvMetrics { V: number; Vtol: number; bbox: number[] | null; faces: number; edges: number; solids: number; feat: number; errors: string[]; datum?: string }
export function parseKv(text: string): KvMetrics;
export function sameKv(a: KvMetrics, b: Metrics | null): { ok: boolean; diff: string[] };
