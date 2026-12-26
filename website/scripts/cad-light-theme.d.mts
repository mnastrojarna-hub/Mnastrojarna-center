/** Typy pro test src/cad/w26vzhled/look.test.ts */
export type Rgb = number[];
export type Colour = { c: Rgb; a: number };
export const OUT: string;
export const LIGHT: Record<"text" | "text2" | "muted" | "line" | "lineSoft" | "lineStrong" | "tint" | "well" | "well2" | "hover" | "press", string>;
export const WORST: string;
export const AA: number;
export function rgb(hex: string): Rgb;
export function lum(c: Rgb): number;
export function contrast(a: Rgb, b: Rgb): number;
export function over(c: Rgb, bg: Rgb, a: number): Rgb;
export function parse(token: string): Colour | null;
export function lightDecl(prop: string, col: Colour): string | null;
export function lightRule(cls: string): string | null;
export function usedClasses(): string[];
export function lightCss(): string;
